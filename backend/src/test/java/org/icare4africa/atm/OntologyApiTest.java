package org.icare4africa.atm;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.nio.file.Files;
import java.nio.file.Path;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class OntologyApiTest {

    static Path dataFile;

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry r) throws Exception {
        dataFile = Files.createTempDirectory("atm-test").resolve("atm1.0.owl");
        r.add("ontology.file", dataFile::toString);
    }

    @Autowired
    MockMvc mvc;

    @Test
    void readsSchemaAndIndividuals() throws Exception {
        mvc.perform(get("/api/ontology"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.classCount").value(21))
                .andExpect(jsonPath("$.individualCount").value(greaterThan(3000)));

        mvc.perform(get("/api/classes/Plant/schema"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dataProperties[*].name", hasItem("plantBotanicalName")))
                .andExpect(jsonPath("$.objectProperties[*].name", hasItem("hasSpecies")));

        mvc.perform(get("/api/individuals").param("class", "Plant").param("q", "esculentus"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].name", hasItem("Abelmoschus_esculentus")));

        mvc.perform(get("/api/individuals/Abelmoschus_esculentus"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.label").value("Abelmoschus esculentus"))
                .andExpect(jsonPath("$.objectProperties.hasPlantTherapeuticIndication").isArray());

        // nom avec accent et apostrophe
        mvc.perform(get("/api/individuals/{n}", "Acacia_senegalCôte_d'IvoireBaule"))
                .andExpect(status().isOk());
    }

    @Test
    void crudIsPersistedToOwlFile() throws Exception {
        String body = """
                {"name":"TestRemedy_1","classes":["TherapeuticIndication"],
                 "dataProperties":{"diseaseName":["Maladie de test"]},
                 "objectProperties":{}}""";
        mvc.perform(post("/api/individuals").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.label").value("Maladie de test"));
        assertThat(Files.readString(dataFile)).contains("TestRemedy_1").contains("Maladie de test");

        mvc.perform(post("/api/individuals").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isConflict());

        String update = """
                {"name":"TestRemedy_1","classes":["TherapeuticIndication"],
                 "dataProperties":{"diseaseName":["Maladie modifiée"]},
                 "objectProperties":{"hasFormulas":[]}}""";
        mvc.perform(put("/api/individuals/TestRemedy_1").contentType(MediaType.APPLICATION_JSON).content(update))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dataProperties.diseaseName[0]").value("Maladie modifiée"));

        mvc.perform(post("/api/sparql").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"query\":\"SELECT ?n WHERE { :TestRemedy_1 :diseaseName ?n }\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rows[0].n.value").value("Maladie modifiée"));

        mvc.perform(delete("/api/individuals/TestRemedy_1")).andExpect(status().isOk());
        mvc.perform(get("/api/individuals/TestRemedy_1")).andExpect(status().isNotFound());
        assertThat(Files.readString(dataFile)).doesNotContain("TestRemedy_1");
        assertThat(Files.readString(dataFile)).startsWith("<?xml").contains("<Ontology");
        assertThat(Files.exists(dataFile.resolveSibling("atm1.0.owl.bak"))).isTrue();
    }

    @Test
    void sparqlCountsPlants() throws Exception {
        mvc.perform(post("/api/sparql").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"query\":\"SELECT (COUNT(?p) AS ?n) WHERE { ?p a :Plant }\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rows[0].n.value").value("877"));
    }
}
