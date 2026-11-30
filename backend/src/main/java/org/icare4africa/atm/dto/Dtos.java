package org.icare4africa.atm.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;

import java.util.List;
import java.util.Map;

/** Objets échangés par l'API REST. */
public final class Dtos {
    private Dtos() {}

    public record OntologySummary(String ontologyIri, String file, long classCount, long objectPropertyCount,
                                  long dataPropertyCount, long individualCount, long axiomCount,
                                  String lastSaved, List<ClassInfo> classes) {}

    public record ClassInfo(String name, String iri, long instanceCount, List<String> superClasses,
                            List<String> subClasses) {}

    public record PropertyInfo(String name, String iri, String kind, List<String> domains, List<String> ranges,
                               List<String> superProperties, List<String> inverses) {}

    public record ClassSchema(String name, List<PropertyInfo> dataProperties, List<PropertyInfo> objectProperties) {}

    public record IndividualRef(String name, String label, List<String> classes) {}

    public record IncomingRef(String property, IndividualRef source) {}

    public record IndividualDetail(String name, String iri, String label, List<String> classes,
                                   Map<String, List<String>> dataProperties,
                                   Map<String, List<IndividualRef>> objectProperties,
                                   List<IncomingRef> incoming) {}

    public record IndividualInput(@NotBlank String name,
                                  @NotEmpty List<String> classes,
                                  Map<String, List<String>> dataProperties,
                                  Map<String, List<String>> objectProperties) {}

    public record PageResult<T>(List<T> content, int page, int size, long totalElements, int totalPages) {}

    public record SparqlRequest(@NotBlank String query) {}

    public record SparqlResult(String type, List<String> variables, List<Map<String, SparqlValue>> rows,
                               Boolean booleanResult, long elapsedMs, boolean truncated) {}

    public record SparqlValue(String type, String value, String shortName, String datatype, String lang) {}

    public record ApiError(int status, String error, String message) {}
}
