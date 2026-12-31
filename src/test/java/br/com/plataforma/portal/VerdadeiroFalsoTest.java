package br.com.plataforma.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;

/**
 * A questão de verdadeiro ou falso na aula: o aluno julga todos os itens, o gabarito é a sequência
 * ("FVVFF"), e vale tudo ou nada.
 */
class VerdadeiroFalsoTest extends BaseDoPortal {

    private static final String NOVA = """
            {"nome": "Q17", "nova": {"enunciado": "Julgue os itens.",
              "alternativas": {"1": "um", "2": "dois", "3": "três", "4": "quatro", "5": "cinco"},
              "gabarito": "F V V F F", "comentarios": {"1": "Sofre oxidação.", "3": "Quem perde é o redutor."}}}""";

    private int secao;
    private int carla;

    @BeforeEach
    void cenario() throws Exception {
        comSenhas();
        carla = criarUsuario("Carla", "carla@teste.invalid", SENHA, "ALUNO", false);
        matricular(carla, 10);
        comando("criar_modulo", "{\"turma\": \"Extensivo 2027\", \"nome\": \"L04\"}").andExpect(status().isOk());
        secao = jdbc.queryForObject("SELECT id FROM submodules WHERE nome = 'Questões da apostila'", Integer.class);
    }

    private ResultActions criar(String corpo) throws Exception {
        return post("/api/admin/submodulos/" + secao + "/questao", corpo, ADMIN);
    }

    private int linha() throws Exception {
        return linha(NOVA);
    }

    private int linha(String corpo) throws Exception {
        return JsonPath.<Integer>read(criar(corpo).andExpect(status().isOk()).andReturn().getResponse().getContentAsString(), "$.id");
    }

    private ResultActions responder(int item, String sequencia, int aluno) throws Exception {
        return post("/api/aluno/itens/" + item + "/responder", "{\"alternativa\": \"%s\"}".formatted(sequencia), aluno);
    }

    private int questao() {
        return jdbc.queryForObject("SELECT id FROM questions WHERE gabarito_vf IS NOT NULL", Integer.class);
    }

    @Test
    void oAlunoVeOsItensPeloNumeroESemOGabarito() throws Exception {
        get("/api/aluno/itens/" + linha() + "/questao", ALUNO)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verdadeiro_falso").value(true))
                .andExpect(jsonPath("$.somatoria").value(false))
                .andExpect(jsonPath("$.alternativas['1']").value("um"))
                .andExpect(jsonPath("$.alternativas['5']").value("cinco"))
                .andExpect(jsonPath("$.gabarito").value(nullValue()))
                .andExpect(jsonPath("$.comentarios").isEmpty());
    }

    @Test
    void soASequenciaInteiraVale() throws Exception {
        var item = linha();
        responder(item, "FVVFF", ALUNO).andExpect(status().isOk())
                .andExpect(jsonPath("$.correta").value(true))
                .andExpect(jsonPath("$.gabarito").value("FVVFF"));
        responder(item, "fvvfv", carla).andExpect(status().isOk())
                .andExpect(jsonPath("$.correta").value(false))
                .andExpect(jsonPath("$.marcada").value("FVVFV"));
        assertThat(contar("item_answers WHERE vf_marcado = 'FVVFV' AND soma_marcada IS NULL AND alternativa_marcada IS NULL AND NOT correta"))
                .isEqualTo(1);
        responder(item, "FVVFF", carla).andExpect(status().isBadRequest());
    }

    @Test
    void itemEmBrancoNaoEFalso() throws Exception {
        var item = linha();
        for (var errada : new String[] {"", "FVVF", "FVVFFF", "FVV.F", "F", "A", "06"}) {
            responder(item, errada, ALUNO).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.detail").value(containsString("Julgue todos os itens")));
        }
        assertThat(contar("item_answers")).isZero();
    }

    /** Na somatória isto seria soma 0, que não existe. */
    @Test
    void todosFalsosEUmGabarito() throws Exception {
        responder(linha(NOVA.replace("F V V F F", "FFFFF")), "FFFFF", ALUNO).andExpect(status().isOk())
                .andExpect(jsonPath("$.correta").value(true));
    }

    @Test
    void aQuestaoMalMontadaERecusadaComOMotivo() throws Exception {
        criar(NOVA.replace("F V V F F", "FVV")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(containsString("julga 3 itens, mas a questão tem 5")));
        criar(NOVA.replace("\"2\": \"dois\", ", "")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(containsString("Falta o item 2")));
        criar(NOVA.replace("\"5\": \"cinco\"", "\"8\": \"cinco\"")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(containsString("Item '8' inválido")));
        assertThat(contar("questions")).isZero();
    }

    @Test
    void corrigirOGabaritoRefazOAcertoEOTipoNaoMuda() throws Exception {
        var item = linha();
        responder(item, "FVVFF", ALUNO).andExpect(status().isOk());
        responder(item, "FVVFV", carla).andExpect(status().isOk());

        patch("/api/admin/questoes/" + questao(), "{\"gabarito\": \"FVVFV\"}", ADMIN).andExpect(status().isOk())
                .andExpect(jsonPath("$.historico[0].resumo").value("Gabarito de FVVFF para FVVFV; 2 respostas mudaram de acerto."));
        assertThat(contar("item_answers WHERE aluno_id = ? AND correta", carla)).isEqualTo(1);
        assertThat(contar("item_answers WHERE aluno_id = ? AND NOT correta", ALUNO)).isEqualTo(1);

        for (var outroTipo : new String[] {"B", "06"}) {
            patch("/api/admin/questoes/" + questao(), "{\"gabarito\": \"%s\"}".formatted(outroTipo), ADMIN)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.detail").value(containsString("verdadeiro ou falso")));
        }
        patch("/api/admin/questoes/" + questao(), "{\"alternativas\": {\"1\": \"um só\"}}", ADMIN).andExpect(status().isOk())
                .andExpect(jsonPath("$.historico[0].resumo").value("Item 1 alterado."));
    }

    @Test
    void aQuantidadeDeItensSoMudaAntesDaPrimeiraResposta() throws Exception {
        var item = linha();
        var quatro = "{\"alternativas\": {\"5\": \"\"}, \"gabarito\": \"FVVF\"}";
        patch("/api/admin/questoes/" + questao(), quatro, ADMIN).andExpect(status().isOk())
                .andExpect(jsonPath("$.alternativas['5']").doesNotExist());
        responder(item, "FVVF", ALUNO).andExpect(status().isOk()).andExpect(jsonPath("$.correta").value(true));

        patch("/api/admin/questoes/" + questao(), "{\"alternativas\": {\"5\": \"volta\"}, \"gabarito\": \"FVVFF\"}", ADMIN)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(containsString("já tem resposta")));
        assertThat(contar("questions WHERE gabarito_vf = 'FVVF'")).isEqualTo(1);
    }

    @Test
    void oRelatorioDaTurmaContaQuantosErraramCadaItem() throws Exception {
        var item = linha();
        responder(item, "VVFFF", ALUNO).andExpect(status().isOk());
        responder(item, "VVVFF", carla).andExpect(status().isOk());

        get("/api/admin/turmas/10/devolutiva", ADMIN).andExpect(status().isOk())
                .andExpect(jsonPath("$.questoes_da_aula[0].gabarito").value("FVVFF"))
                .andExpect(jsonPath("$.questoes_da_aula[0].distribuicao['1']").value(2))
                .andExpect(jsonPath("$.questoes_da_aula[0].distribuicao['2']").value(0))
                .andExpect(jsonPath("$.questoes_da_aula[0].distribuicao['3']").value(1));

        comando("listar_analises_pendentes", "{\"aluno\": \"Carla\"}").andExpect(status().isOk())
                .andExpect(jsonPath("$.alunos[0].onde_erra[0].exemplos[0].marcada").value("VVVFF"))
                .andExpect(jsonPath("$.alunos[0].onde_erra[0].exemplos[0].gabarito").value("FVVFF"))
                .andExpect(jsonPath("$.alunos[0].onde_erra[0].exemplos[0].comentario_da_marcada").value("1: Sofre oxidação."));
    }

    @Test
    void naoEntraEmSimulado() throws Exception {
        linha();
        comando("criar_simulado_rascunho", """
                {"titulo": "Simulado 01", "turmas": ["Extensivo 2027"], "questoes": [%d]}""".formatted(questao()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(containsString("verdadeiro ou falso, e esse tipo")));
    }
}
