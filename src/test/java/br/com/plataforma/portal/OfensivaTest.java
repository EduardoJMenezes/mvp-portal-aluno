package br.com.plataforma.portal;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.plataforma.gamificacao.CalculoDaOfensiva;
import br.com.plataforma.gamificacao.OfensivaServico;
import com.jayway.jsonpath.JsonPath;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * A ofensiva semanal de ponta a ponta: o professor marca o que conta (pelo Claude ou pelo portal), a
 * agenda põe o módulo na semana, e a home do aluno mostra a meta, a sequência e o top 5.
 */
class OfensivaTest extends BaseDoPortal {

    @Autowired OfensivaServico ofensiva;

    private int carla;

    @BeforeEach
    void cenario() throws Exception {
        comSenhas();
        carla = criarUsuario("Carla Mendes Lima", "carla@teste.invalid", SENHA, "ALUNO", false);
        matricular(carla, 10);
        ofensiva.esquecerTop();
    }

    /** O K01 na agenda da turma 10, nesta semana (segunda de manhã: já liberado). */
    private void naAgendaDestaSemana(String modulo) {
        var segunda = CalculoDaOfensiva.semanaDe(Instant.now())
                .atStartOfDay(br.com.plataforma.comum.Relogio.BRASILIA).toInstant();
        var id = jdbc.queryForObject("""
                INSERT INTO agenda_events (titulo, inicio_em, modulo_id)
                SELECT ?, ?, id FROM modules WHERE nome = ? RETURNING id""",
                Integer.class, modulo, Timestamp.from(segunda.plusSeconds(60)), modulo);
        jdbc.update("INSERT INTO agenda_event_classes (evento_id, turma_id) VALUES (?, 10)", id);
    }

    private List<Integer> questoes() throws Exception {
        var corpo = comando("criar_questoes_como_itens", """
                {"turma": "Extensivo 2027", "modulo": "K01", "submodulo": "Questões da apostila",
                 "questoes": [
                   {"numero": 1, "enunciado": "Um", "alternativas": {"A": "1", "B": "2", "C": "3", "D": "4"}, "gabarito": "B"},
                   {"numero": 2, "enunciado": "Dois", "alternativas": {"A": "1", "B": "2", "C": "3", "D": "4"}, "gabarito": "D"}]}""")
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return JsonPath.read(corpo, "$.rascunho.itens[*].item_id");
    }

    @Test
    void oProfessorMarcaNaCriacaoDoModuloEOListarMostra() throws Exception {
        comando("criar_modulo", """
                {"turma": "Extensivo 2027", "nome": "K01", "submodulos": ["Aulas", "Questões da apostila", "Revisão"],
                 "ofensiva": ["aulas", "Questões da apostila"]}""")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ofensiva").value(Matchers.contains("Aulas", "Questões da apostila")));

        comando("listar_modulos", "{\"turma\": \"Extensivo 2027\"}")
                .andExpect(jsonPath("$[0].submodulos[*].conta_para_ofensiva").value(Matchers.contains(true, true, false)));
    }

    @Test
    void nomeQueNaoEhSubmoduloDoModuloRecusaSemCriarNada() throws Exception {
        comando("criar_modulo", """
                {"turma": "Extensivo 2027", "nome": "K01", "ofensiva": ["Revisão"]}""")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(containsString("Aulas, Questões da apostila")));
        org.assertj.core.api.Assertions.assertThat(contar("modules")).isZero();
    }

    @Test
    void definirOfensivaPeloClaudeEPeloPortal() throws Exception {
        comando("criar_modulo", "{\"turma\": \"Extensivo 2027\", \"nome\": \"K01\"}").andExpect(status().isOk());
        comando("criar_submodulo", """
                {"turma": "Extensivo 2027", "modulo": "K01", "nome": "Lista extra", "conta_para_ofensiva": true}""")
                .andExpect(jsonPath("$.conta_para_ofensiva").value(true));
        comando("definir_ofensiva", """
                {"turma": "Extensivo 2027", "modulo": "K01", "submodulo": "Aulas"}""")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.submodulos_que_contam").value(Matchers.contains("Aulas", "Lista extra")));

        var aulas = jdbc.queryForObject("SELECT id FROM submodules WHERE nome = 'Aulas'", Integer.class);
        put("/api/admin/submodulos/" + aulas + "/ofensiva", "{\"conta\": false}", ADMIN)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.conta_para_ofensiva").value(false));
        // O aluno não mexe nisso.
        put("/api/admin/submodulos/" + aulas + "/ofensiva", "{\"conta\": true}", ALUNO)
                .andExpect(status().isForbidden());
    }

    @Test
    void aSemanaFechaQuandoOAlunoTerminaOQueContaEEleEntraNoTop() throws Exception {
        comando("criar_modulo", """
                {"turma": "Extensivo 2027", "nome": "K01", "ofensiva": ["Questões da apostila"]}""")
                .andExpect(status().isOk());
        var linhas = questoes();
        naAgendaDestaSemana("K01");

        get("/api/aluno/ofensiva", ALUNO)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.atual").value(0))
                .andExpect(jsonPath("$.situacao_da_semana").value("EM_ANDAMENTO"))
                .andExpect(jsonPath("$.da_semana[0].modulo").value("K01"))
                .andExpect(jsonPath("$.da_semana[0].questoes").value(2))
                .andExpect(jsonPath("$.da_semana[0].questoes_feitas").value(0))
                .andExpect(jsonPath("$.top").isEmpty());

        for (var linha : linhas) {
            post("/api/aluno/itens/" + linha + "/responder", "{\"alternativa\": \"A\"}", ALUNO)
                    .andExpect(status().isOk());
        }
        ofensiva.esquecerTop();

        get("/api/aluno/ofensiva", ALUNO)
                .andExpect(jsonPath("$.atual").value(1))
                .andExpect(jsonPath("$.situacao_da_semana").value("CUMPRIDA"))
                .andExpect(jsonPath("$.no_top").value(true))
                .andExpect(jsonPath("$.top[0].nome").value("Aluno B."))
                .andExpect(jsonPath("$.top[0].voce").value(true));

        // A Carla vê o top, mas não está nele: nada de posição para ela.
        get("/api/aluno/ofensiva", carla)
                .andExpect(jsonPath("$.atual").value(0))
                .andExpect(jsonPath("$.no_top").value(false))
                .andExpect(jsonPath("$.top[0].voce").value(false))
                .andExpect(jsonPath("$.top.length()").value(1));
    }

    @Test
    void oQueNaoContaNaoEntraNaMeta() throws Exception {
        comando("criar_modulo", "{\"turma\": \"Extensivo 2027\", \"nome\": \"K01\"}").andExpect(status().isOk());
        questoes();
        naAgendaDestaSemana("K01");

        get("/api/aluno/ofensiva", ALUNO)
                .andExpect(jsonPath("$.situacao_da_semana").value("SEM_META"))
                .andExpect(jsonPath("$.da_semana").isEmpty());
    }
}
