package org.icare4africa.atm.service;

import org.apache.jena.query.*;
import org.apache.jena.rdf.model.Model;
import org.apache.jena.rdf.model.ModelFactory;
import org.apache.jena.rdf.model.RDFNode;
import org.apache.jena.shared.PrefixMapping;
import org.icare4africa.atm.config.OntologyProperties;
import org.icare4africa.atm.dto.Dtos.SparqlResult;
import org.icare4africa.atm.dto.Dtos.SparqlValue;
import org.springframework.stereotype.Service;

import java.io.ByteArrayInputStream;
import java.util.*;
import java.util.concurrent.TimeUnit;

/**
 * Exécute des requêtes SPARQL (SELECT / ASK, lecture seule) avec Apache Jena sur une copie RDF
 * de l'ontologie, reconstruite automatiquement après chaque modification.
 */
@Service
public class SparqlService {

    public static final int MAX_ROWS = 5000;

    private final OntologyService ontology;
    private final OntologyProperties props;
    private Model model;
    private long modelRevision = -1;

    public SparqlService(OntologyService ontology, OntologyProperties props) {
        this.ontology = ontology;
        this.props = props;
    }

    private synchronized Model model() {
        long rev = ontology.revision();
        if (model == null || rev != modelRevision) {
            Model m = ModelFactory.createDefaultModel();
            m.read(new ByteArrayInputStream(ontology.toRdfXml()), null, "RDF/XML");
            m.setNsPrefixes(PrefixMapping.Standard);
            m.setNsPrefix("", ontology.namespace());
            model = m;
            modelRevision = rev;
        }
        return model;
    }

    /** Préfixes ajoutés automatiquement s'ils ne sont pas déclarés dans la requête. */
    public String defaultPrefixes() {
        return "PREFIX : <" + ontology.namespace() + ">\n"
                + "PREFIX rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#>\n"
                + "PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>\n"
                + "PREFIX owl: <http://www.w3.org/2002/07/owl#>\n"
                + "PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>\n";
    }

    public SparqlResult execute(String queryString) {
        Query query;
        try {
            query = QueryFactory.create(queryString);
        } catch (QueryParseException e) {
            // On retente avec les préfixes par défaut
            query = QueryFactory.create(defaultPrefixes() + queryString);
        }
        long start = System.currentTimeMillis();
        Model m = model();
        try (QueryExecution qe = QueryExecution.model(m).query(query)
                .timeout(props.sparqlTimeoutMs(), TimeUnit.MILLISECONDS).build()) {
            if (query.isAskType()) {
                boolean b = qe.execAsk();
                return new SparqlResult("ASK", List.of(), List.of(), b, System.currentTimeMillis() - start, false);
            }
            if (!query.isSelectType()) {
                throw new IllegalArgumentException("Seules les requêtes SELECT et ASK sont acceptées (lecture seule). "
                        + "Utilisez l'API /api/individuals pour modifier les données.");
            }
            ResultSet rs = qe.execSelect();
            List<String> vars = rs.getResultVars();
            List<Map<String, SparqlValue>> rows = new ArrayList<>();
            boolean truncated = false;
            while (rs.hasNext()) {
                if (rows.size() >= MAX_ROWS) { truncated = true; break; }
                QuerySolution sol = rs.next();
                Map<String, SparqlValue> row = new LinkedHashMap<>();
                for (String v : vars) {
                    RDFNode n = sol.get(v);
                    if (n != null) row.put(v, toValue(n));
                }
                rows.add(row);
            }
            return new SparqlResult("SELECT", vars, rows, null, System.currentTimeMillis() - start, truncated);
        }
    }

    private SparqlValue toValue(RDFNode n) {
        if (n.isLiteral()) {
            var l = n.asLiteral();
            return new SparqlValue("literal", l.getLexicalForm(), null, l.getDatatypeURI(),
                    l.getLanguage().isEmpty() ? null : l.getLanguage());
        }
        if (n.isURIResource()) {
            String uri = n.asResource().getURI();
            String ns = ontology.namespace();
            return new SparqlValue("uri", uri, uri.startsWith(ns) ? uri.substring(ns.length()) : null, null, null);
        }
        return new SparqlValue("bnode", n.toString(), null, null, null);
    }
}
