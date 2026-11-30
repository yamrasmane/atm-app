package org.icare4africa.atm.service;

import jakarta.annotation.PostConstruct;
import org.icare4africa.atm.config.OntologyProperties;
import org.icare4africa.atm.dto.Dtos.*;
import org.semanticweb.owlapi.apibinding.OWLManager;
import org.semanticweb.owlapi.formats.OWLXMLDocumentFormat;
import org.semanticweb.owlapi.formats.RDFXMLDocumentFormat;
import org.semanticweb.owlapi.model.*;
import org.semanticweb.owlapi.model.parameters.Imports;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.locks.ReentrantReadWriteLock;
import java.util.function.Supplier;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Couche "base de données" : l'ontologie OWL est chargée en mémoire avec l'OWL API,
 * toutes les lectures se font sur ce modèle et chaque modification est réécrite
 * dans le fichier OWL (format OWL/XML d'origine conservé).
 */
@Service
public class OntologyService {

    private static final Logger log = LoggerFactory.getLogger(OntologyService.class);

    /** Nom d'individu accepté à la création (les noms existants avec accents/apostrophes restent lisibles). */
    private static final Pattern NEW_NAME = Pattern.compile("[\\p{L}0-9_.\\-]+");
    /** Propriétés dont la valeur sert de libellé lisible, par ordre de priorité de suffixe. */
    private static final List<String> LABEL_SUFFIXES = List.of("botanicalname", "name", "title", "code", "appellation");

    private final OntologyProperties props;
    private final ReentrantReadWriteLock lock = new ReentrantReadWriteLock();

    private OWLOntologyManager manager;
    private OWLDataFactory df;
    private OWLOntology ontology;
    private OWLDocumentFormat format;
    private String ns;
    private Path file;
    private boolean backupDone;
    private Instant lastSaved;
    /** Incrémenté à chaque modification : sert à invalider les caches (ex. modèle SPARQL). */
    private volatile long revision;

    public OntologyService(OntologyProperties props) {
        this.props = props;
    }

    // ------------------------------------------------------------------ chargement / sauvegarde

    @PostConstruct
    public void load() throws IOException, OWLOntologyCreationException {
        file = Path.of(props.file()).toAbsolutePath().normalize();
        if (!Files.exists(file)) {
            Files.createDirectories(file.getParent());
            try (InputStream in = new ClassPathResource(props.seedResource()).getInputStream()) {
                Files.copy(in, file);
            }
            log.info("Fichier OWL initialisé à partir de classpath:{} -> {}", props.seedResource(), file);
        }
        manager = OWLManager.createOWLOntologyManager();
        df = manager.getOWLDataFactory();
        ontology = manager.loadOntologyFromOntologyDocument(file.toFile());
        format = manager.getOntologyFormat(ontology);
        if (format == null) format = new OWLXMLDocumentFormat();
        String base = ontology.getOntologyID().getOntologyIRI().map(IRI::toString)
                .orElse("http://www.icare4africa.org/tm-model");
        ns = base.endsWith("#") || base.endsWith("/") ? base : base + "#";
        lastSaved = Instant.ofEpochMilli(Files.getLastModifiedTime(file).toMillis());
        log.info("Ontologie chargée depuis {} ({} axiomes, {} individus, format {})", file,
                ontology.getAxiomCount(), ontology.getIndividualsInSignature().size(), format.getKey());
    }

    private void save() {
        try {
            if (props.backup() && !backupDone) {
                Path bak = file.resolveSibling(file.getFileName() + ".bak");
                Files.copy(file, bak, StandardCopyOption.REPLACE_EXISTING);
                backupDone = true;
            }
            Path tmp = file.resolveSibling(file.getFileName() + ".tmp");
            try (OutputStream out = Files.newOutputStream(tmp)) {
                manager.saveOntology(ontology, format, out);
            }
            Files.move(tmp, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            lastSaved = Instant.now();
            revision++;
        } catch (IOException | OWLOntologyStorageException e) {
            throw new IllegalStateException("Impossible d'enregistrer le fichier OWL : " + e.getMessage(), e);
        }
    }

    public long revision() { return revision; }

    public Path file() { return file; }

    public String namespace() { return ns; }

    /** Sérialise l'ontologie en RDF/XML (utilisé pour alimenter le moteur SPARQL). */
    public byte[] toRdfXml() {
        return read(() -> {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            try {
                manager.saveOntology(ontology, new RDFXMLDocumentFormat(), out);
            } catch (OWLOntologyStorageException e) {
                throw new IllegalStateException(e);
            }
            return out.toByteArray();
        });
    }

    /** Contenu brut du fichier OWL tel qu'enregistré. */
    public byte[] exportFile() throws IOException {
        lock.readLock().lock();
        try {
            return Files.readAllBytes(file);
        } finally {
            lock.readLock().unlock();
        }
    }

    // ------------------------------------------------------------------ verrous

    private <T> T read(Supplier<T> s) {
        lock.readLock().lock();
        try { return s.get(); } finally { lock.readLock().unlock(); }
    }

    private <T> T write(Supplier<T> s) {
        lock.writeLock().lock();
        try { return s.get(); } finally { lock.writeLock().unlock(); }
    }

    // ------------------------------------------------------------------ outils

    private String shortName(IRI iri) {
        String s = iri.toString();
        if (s.startsWith(ns)) return s.substring(ns.length());
        return iri.getRemainder().orElse(s);
    }

    private String shortName(OWLEntity e) { return shortName(e.getIRI()); }

    private IRI iri(String name) {
        if (name.startsWith("http://") || name.startsWith("https://") || name.startsWith("urn:")) return IRI.create(name);
        return IRI.create(ns + name);
    }

    private OWLClass requireClass(String name) {
        OWLClass c = df.getOWLClass(iri(name));
        if (!ontology.containsClassInSignature(c.getIRI())) throw new NotFoundException("Classe inconnue : " + name);
        return c;
    }

    private OWLNamedIndividual requireIndividual(String name) {
        OWLNamedIndividual i = df.getOWLNamedIndividual(iri(name));
        if (!ontology.containsIndividualInSignature(i.getIRI())) throw new NotFoundException("Individu inconnu : " + name);
        return i;
    }

    private OWLDataProperty requireDataProperty(String name) {
        OWLDataProperty p = df.getOWLDataProperty(iri(name));
        if (!ontology.containsDataPropertyInSignature(p.getIRI())) throw new NotFoundException("Propriété de données inconnue : " + name);
        return p;
    }

    private OWLObjectProperty requireObjectProperty(String name) {
        OWLObjectProperty p = df.getOWLObjectProperty(iri(name));
        if (!ontology.containsObjectPropertyInSignature(p.getIRI())) throw new NotFoundException("Propriété d'objet inconnue : " + name);
        return p;
    }

    private static List<String> sorted(Collection<String> c) {
        List<String> l = new ArrayList<>(c);
        l.sort(String.CASE_INSENSITIVE_ORDER);
        return l;
    }

    private List<String> classesOf(OWLNamedIndividual ind) {
        return sorted(ontology.classAssertionAxioms(ind)
                .map(OWLClassAssertionAxiom::getClassExpression)
                .filter(ce -> !ce.isAnonymous())
                .map(ce -> shortName(ce.asOWLClass()))
                .collect(Collectors.toSet()));
    }

    /** Libellé lisible : valeur d'une propriété "...Name/Title/Code", sinon le nom de l'individu. */
    private String labelOf(OWLNamedIndividual ind) {
        List<OWLDataPropertyAssertionAxiom> axioms = ontology.dataPropertyAssertionAxioms(ind).toList();
        for (String suffix : LABEL_SUFFIXES) {
            for (OWLDataPropertyAssertionAxiom ax : axioms) {
                if (ax.getProperty().isAnonymous()) continue;
                String p = shortName(ax.getProperty().asOWLDataProperty()).toLowerCase(Locale.ROOT);
                String v = ax.getObject().getLiteral().strip();
                if (p.endsWith(suffix) && !v.isEmpty() && v.length() <= 200) return v;
            }
        }
        return shortName(ind).replace('_', ' ');
    }

    private IndividualRef ref(OWLNamedIndividual ind) {
        return new IndividualRef(shortName(ind), labelOf(ind), classesOf(ind));
    }

    // ------------------------------------------------------------------ lecture : schéma

    public OntologySummary summary() {
        return read(() -> new OntologySummary(
                ontology.getOntologyID().getOntologyIRI().map(IRI::toString).orElse(""),
                file.toString(),
                ontology.classesInSignature().count(),
                ontology.objectPropertiesInSignature().count(),
                ontology.dataPropertiesInSignature().count(),
                ontology.individualsInSignature().count(),
                ontology.getAxiomCount(),
                lastSaved.toString(),
                classesUnlocked()));
    }

    public List<ClassInfo> classes() { return read(this::classesUnlocked); }

    private List<ClassInfo> classesUnlocked() {
        return ontology.classesInSignature()
                .filter(c -> !c.isOWLThing() && !c.isOWLNothing())
                .map(c -> new ClassInfo(shortName(c), c.getIRI().toString(),
                        ontology.classAssertionAxioms(c).count(),
                        sorted(ontology.subClassAxiomsForSubClass(c).map(OWLSubClassOfAxiom::getSuperClass)
                                .filter(ce -> !ce.isAnonymous()).map(ce -> shortName(ce.asOWLClass())).toList()),
                        sorted(ontology.subClassAxiomsForSuperClass(c).map(OWLSubClassOfAxiom::getSubClass)
                                .filter(ce -> !ce.isAnonymous()).map(ce -> shortName(ce.asOWLClass())).toList())))
                .sorted(Comparator.comparing(ClassInfo::name, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    public List<PropertyInfo> properties() {
        return read(() -> {
            List<PropertyInfo> all = new ArrayList<>();
            ontology.objectPropertiesInSignature().map(this::objectPropertyInfo).forEach(all::add);
            ontology.dataPropertiesInSignature().map(this::dataPropertyInfo).forEach(all::add);
            all.sort(Comparator.comparing(PropertyInfo::kind).thenComparing(PropertyInfo::name, String.CASE_INSENSITIVE_ORDER));
            return all;
        });
    }

    private PropertyInfo objectPropertyInfo(OWLObjectProperty p) {
        List<String> domains = sorted(ontology.objectPropertyDomainAxioms(p).map(OWLObjectPropertyDomainAxiom::getDomain)
                .filter(ce -> !ce.isAnonymous()).map(ce -> shortName(ce.asOWLClass())).collect(Collectors.toSet()));
        List<String> ranges = sorted(ontology.objectPropertyRangeAxioms(p).map(OWLObjectPropertyRangeAxiom::getRange)
                .filter(ce -> !ce.isAnonymous()).map(ce -> shortName(ce.asOWLClass())).collect(Collectors.toSet()));
        List<String> supers = sorted(ontology.objectSubPropertyAxiomsForSubProperty(p).map(OWLSubObjectPropertyOfAxiom::getSuperProperty)
                .filter(x -> !x.isAnonymous()).map(x -> shortName(x.asOWLObjectProperty())).collect(Collectors.toSet()));
        List<String> inverses = sorted(ontology.inverseObjectPropertyAxioms(p)
                .flatMap(ax -> ax.properties())
                .filter(x -> !x.isAnonymous() && !x.equals(p)).map(x -> shortName(x.asOWLObjectProperty()))
                .collect(Collectors.toSet()));
        return new PropertyInfo(shortName(p), p.getIRI().toString(), "object", domains, ranges, supers, inverses);
    }

    private PropertyInfo dataPropertyInfo(OWLDataProperty p) {
        List<String> domains = sorted(ontology.dataPropertyDomainAxioms(p).map(OWLDataPropertyDomainAxiom::getDomain)
                .filter(ce -> !ce.isAnonymous()).map(ce -> shortName(ce.asOWLClass())).collect(Collectors.toSet()));
        List<String> ranges = sorted(ontology.dataPropertyRangeAxioms(p).map(OWLDataPropertyRangeAxiom::getRange)
                .filter(OWLDataRange::isOWLDatatype).map(r -> r.asOWLDatatype().getIRI().getShortForm())
                .collect(Collectors.toSet()));
        List<String> supers = sorted(ontology.dataSubPropertyAxiomsForSubProperty(p).map(OWLSubDataPropertyOfAxiom::getSuperProperty)
                .filter(x -> !x.isAnonymous()).map(x -> shortName(x.asOWLDataProperty())).collect(Collectors.toSet()));
        return new PropertyInfo(shortName(p), p.getIRI().toString(), "data", domains, ranges, supers, List.of());
    }

    /**
     * Schéma d'une classe : propriétés déclarées avec cette classe comme domaine,
     * complétées par les propriétés effectivement utilisées par ses individus.
     */
    public ClassSchema classSchema(String className) {
        return read(() -> {
            OWLClass c = requireClass(className);
            Set<OWLDataProperty> dps = new LinkedHashSet<>();
            Set<OWLObjectProperty> ops = new LinkedHashSet<>();
            ontology.axioms(AxiomType.DATA_PROPERTY_DOMAIN).filter(ax -> ax.getDomain().equals(c))
                    .forEach(ax -> dps.add(ax.getProperty().asOWLDataProperty()));
            ontology.axioms(AxiomType.OBJECT_PROPERTY_DOMAIN).filter(ax -> ax.getDomain().equals(c))
                    .filter(ax -> !ax.getProperty().isAnonymous())
                    .forEach(ax -> ops.add(ax.getProperty().asOWLObjectProperty()));
            ontology.classAssertionAxioms(c).map(OWLClassAssertionAxiom::getIndividual)
                    .filter(OWLIndividual::isNamed).map(OWLIndividual::asOWLNamedIndividual)
                    .forEach(ind -> {
                        ontology.dataPropertyAssertionAxioms(ind).map(ax -> ax.getProperty())
                                .filter(p -> !p.isAnonymous()).forEach(p -> dps.add(p.asOWLDataProperty()));
                        ontology.objectPropertyAssertionAxioms(ind).map(ax -> ax.getProperty())
                                .filter(p -> !p.isAnonymous()).forEach(p -> ops.add(p.asOWLObjectProperty()));
                    });
            return new ClassSchema(shortName(c),
                    dps.stream().map(this::dataPropertyInfo).sorted(Comparator.comparing(PropertyInfo::name, String.CASE_INSENSITIVE_ORDER)).toList(),
                    ops.stream().map(this::objectPropertyInfo).sorted(Comparator.comparing(PropertyInfo::name, String.CASE_INSENSITIVE_ORDER)).toList());
        });
    }

    // ------------------------------------------------------------------ lecture : individus

    public PageResult<IndividualRef> searchIndividuals(String className, String q, int page, int size) {
        return read(() -> {
            var stream = className == null || className.isBlank()
                    ? ontology.individualsInSignature()
                    : ontology.classAssertionAxioms(requireClass(className)).map(OWLClassAssertionAxiom::getIndividual)
                        .filter(OWLIndividual::isNamed).map(OWLIndividual::asOWLNamedIndividual).distinct();
            String needle = q == null ? "" : q.strip().toLowerCase(Locale.ROOT);
            List<IndividualRef> all = stream.map(this::ref)
                    .filter(r -> needle.isEmpty()
                            || r.name().toLowerCase(Locale.ROOT).contains(needle)
                            || r.label().toLowerCase(Locale.ROOT).contains(needle))
                    .sorted(Comparator.comparing(IndividualRef::label, String.CASE_INSENSITIVE_ORDER))
                    .toList();
            int s = Math.max(1, Math.min(size, 500));
            int p = Math.max(0, page);
            int from = Math.min(p * s, all.size());
            int to = Math.min(from + s, all.size());
            return new PageResult<>(all.subList(from, to), p, s, all.size(), (int) Math.ceil(all.size() / (double) s));
        });
    }

    public IndividualDetail individual(String name) {
        return read(() -> {
            OWLNamedIndividual ind = requireIndividual(name);
            Map<String, List<String>> data = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
            ontology.dataPropertyAssertionAxioms(ind).filter(ax -> !ax.getProperty().isAnonymous())
                    .forEach(ax -> data.computeIfAbsent(shortName(ax.getProperty().asOWLDataProperty()), k -> new ArrayList<>())
                            .add(ax.getObject().getLiteral()));
            Map<String, List<IndividualRef>> objects = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
            ontology.objectPropertyAssertionAxioms(ind)
                    .filter(ax -> !ax.getProperty().isAnonymous() && ax.getObject().isNamed())
                    .forEach(ax -> objects.computeIfAbsent(shortName(ax.getProperty().asOWLObjectProperty()), k -> new ArrayList<>())
                            .add(ref(ax.getObject().asOWLNamedIndividual())));
            objects.values().forEach(l -> l.sort(Comparator.comparing(IndividualRef::label, String.CASE_INSENSITIVE_ORDER)));
            List<IncomingRef> incoming = ontology.referencingAxioms(ind)
                    .filter(ax -> ax instanceof OWLObjectPropertyAssertionAxiom)
                    .map(ax -> (OWLObjectPropertyAssertionAxiom) ax)
                    .filter(ax -> ax.getObject().equals(ind) && ax.getSubject().isNamed() && !ax.getProperty().isAnonymous())
                    .map(ax -> new IncomingRef(shortName(ax.getProperty().asOWLObjectProperty()),
                            ref(ax.getSubject().asOWLNamedIndividual())))
                    .sorted(Comparator.comparing(IncomingRef::property).thenComparing(r -> r.source().label(), String.CASE_INSENSITIVE_ORDER))
                    .toList();
            return new IndividualDetail(shortName(ind), ind.getIRI().toString(), labelOf(ind), classesOf(ind), data, objects, incoming);
        });
    }

    // ------------------------------------------------------------------ écriture

    public IndividualDetail create(IndividualInput input) {
        write(() -> {
            String name = input.name().strip();
            if (!NEW_NAME.matcher(name).matches()) {
                throw new IllegalArgumentException("Nom invalide : lettres, chiffres, '_', '-' et '.' uniquement");
            }
            OWLNamedIndividual ind = df.getOWLNamedIndividual(iri(name));
            if (ontology.containsIndividualInSignature(ind.getIRI())) {
                throw new ConflictException("Un individu nommé '" + name + "' existe déjà");
            }
            List<OWLAxiom> axioms = new ArrayList<>();
            axioms.add(df.getOWLDeclarationAxiom(ind));
            axioms.addAll(assertionsFor(ind, input));
            ontology.addAxioms(axioms);
            save();
            return null;
        });
        return individual(input.name().strip());
    }

    public IndividualDetail update(String name, IndividualInput input) {
        write(() -> {
            OWLNamedIndividual ind = requireIndividual(name);
            List<OWLAxiom> newAxioms = assertionsFor(ind, input); // valide avant toute suppression
            List<OWLAxiom> old = new ArrayList<>();
            ontology.classAssertionAxioms(ind).forEach(old::add);
            ontology.dataPropertyAssertionAxioms(ind).forEach(old::add);
            ontology.objectPropertyAssertionAxioms(ind).forEach(old::add);
            ontology.removeAxioms(old);
            ontology.addAxioms(newAxioms);
            save();
            return null;
        });
        return individual(name);
    }

    /** Supprime l'individu et tous les axiomes qui le mentionnent (y compris les liens entrants). */
    public int delete(String name) {
        return write(() -> {
            OWLNamedIndividual ind = requireIndividual(name);
            List<OWLAxiom> refs = ontology.referencingAxioms(ind, Imports.EXCLUDED).toList();
            ontology.removeAxioms(refs);
            save();
            return refs.size();
        });
    }

    private List<OWLAxiom> assertionsFor(OWLNamedIndividual ind, IndividualInput input) {
        List<OWLAxiom> axioms = new ArrayList<>();
        if (input.classes() == null || input.classes().isEmpty()) {
            throw new IllegalArgumentException("Au moins une classe est requise");
        }
        for (String c : input.classes()) {
            axioms.add(df.getOWLClassAssertionAxiom(requireClass(c), ind));
        }
        if (input.dataProperties() != null) {
            input.dataProperties().forEach((p, values) -> {
                OWLDataProperty dp = requireDataProperty(p);
                OWLDatatype dt = ontology.dataPropertyRangeAxioms(dp).map(OWLDataPropertyRangeAxiom::getRange)
                        .filter(OWLDataRange::isOWLDatatype).map(OWLDataRange::asOWLDatatype).findFirst()
                        .orElse(df.getStringOWLDatatype());
                if (values != null) values.stream().filter(v -> v != null && !v.isBlank())
                        .forEach(v -> axioms.add(df.getOWLDataPropertyAssertionAxiom(dp, ind, df.getOWLLiteral(v.strip(), dt))));
            });
        }
        if (input.objectProperties() != null) {
            input.objectProperties().forEach((p, targets) -> {
                OWLObjectProperty op = requireObjectProperty(p);
                if (targets != null) targets.stream().filter(t -> t != null && !t.isBlank())
                        .forEach(t -> axioms.add(df.getOWLObjectPropertyAssertionAxiom(op, ind, requireIndividual(t))));
            });
        }
        return axioms;
    }
}
