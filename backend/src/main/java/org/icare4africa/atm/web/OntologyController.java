package org.icare4africa.atm.web;

import jakarta.validation.Valid;
import org.icare4africa.atm.dto.Dtos.*;
import org.icare4africa.atm.service.OntologyService;
import org.icare4africa.atm.service.SparqlService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class OntologyController {

    private final OntologyService ontology;
    private final SparqlService sparql;

    public OntologyController(OntologyService ontology, SparqlService sparql) {
        this.ontology = ontology;
        this.sparql = sparql;
    }

    @GetMapping("/ontology")
    public OntologySummary summary() {
        return ontology.summary();
    }

    /** Télécharge le fichier OWL courant (avec toutes les modifications). */
    @GetMapping("/ontology/export")
    public ResponseEntity<byte[]> export() throws IOException {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + ontology.file().getFileName() + "\"")
                .contentType(MediaType.APPLICATION_XML)
                .body(ontology.exportFile());
    }

    @GetMapping("/classes")
    public List<ClassInfo> classes() {
        return ontology.classes();
    }

    @GetMapping("/classes/{name}/schema")
    public ClassSchema schema(@PathVariable String name) {
        return ontology.classSchema(name);
    }

    @GetMapping("/properties")
    public List<PropertyInfo> properties() {
        return ontology.properties();
    }

    @GetMapping("/individuals")
    public PageResult<IndividualRef> individuals(@RequestParam(name = "class", required = false) String className,
                                                 @RequestParam(required = false) String q,
                                                 @RequestParam(defaultValue = "0") int page,
                                                 @RequestParam(defaultValue = "25") int size) {
        return ontology.searchIndividuals(className, q, page, size);
    }

    @GetMapping("/individuals/{name}")
    public IndividualDetail individual(@PathVariable String name) {
        return ontology.individual(name);
    }

    @PostMapping("/individuals")
    @ResponseStatus(HttpStatus.CREATED)
    public IndividualDetail create(@Valid @RequestBody IndividualInput input) {
        return ontology.create(input);
    }

    @PutMapping("/individuals/{name}")
    public IndividualDetail update(@PathVariable String name, @Valid @RequestBody IndividualInput input) {
        return ontology.update(name, input);
    }

    @DeleteMapping("/individuals/{name}")
    public Map<String, Object> delete(@PathVariable String name) {
        int removed = ontology.delete(name);
        return Map.of("deleted", name, "removedAxioms", removed);
    }

    @PostMapping("/sparql")
    public SparqlResult sparql(@Valid @RequestBody SparqlRequest request) {
        return sparql.execute(request.query());
    }
}
