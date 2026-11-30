package org.icare4africa.atm.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Configuration de la "base de données" OWL.
 *
 * @param file          chemin du fichier OWL utilisé comme base (lu au démarrage, réécrit à chaque modification)
 * @param seedResource  ressource du classpath copiée dans {@code file} si ce dernier n'existe pas encore
 * @param backup        crée une copie .bak du fichier avant la première écriture de la session
 * @param sparqlTimeoutMs délai maximal d'exécution d'une requête SPARQL
 */
@ConfigurationProperties(prefix = "ontology")
public record OntologyProperties(String file, String seedResource, boolean backup, long sparqlTimeoutMs) {
    public OntologyProperties {
        if (file == null || file.isBlank()) file = "./data/atm1.0.owl";
        if (seedResource == null || seedResource.isBlank()) seedResource = "ontology/atm1.0.owl";
        if (sparqlTimeoutMs <= 0) sparqlTimeoutMs = 30_000;
    }
}
