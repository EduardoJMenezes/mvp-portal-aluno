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
 * A questão de somatória na aula: o gabarito é a soma dos itens corretos, o aluno responde com a
 * soma dos que marcou, e vale tudo ou nada.
 */
class SomatoriaTest extends BaseDoPortal {

    /** Corretos: 01, 02 e 08. */
    private static final String NOVA = """
            {"nome": "Q14", "nova": {"enunciado": "Some os itens corretos.",
              "alternativas": {"01": "um", "02": "dois", "04": "quatro", "08": "oito", "16": "dezesseis"},
              "gabarito": "11", "comentarios": {"04": "Não é metal.", "08": "Forma cátion.", "01": "Três níveis."}}}""";

    private int secao;
    private int carla;

    @BeforeEach
    void cenario() throws Exception {
        comSenhas();
        carla = criarUsuario("Carla", "carla@teste.invalid", SENHA, "ALUNO", false);
        matricular(carla, 10);
        comando("criar_modulo", "{\"turma\": \"Extensivo 2027\", \"nome\": \"K03\"}").andExpect(status().isOk());
        secao = jdbc.queryForObject("SELECT id FROM submodules WHERE nome = 'Questões da apostila'", Integer.class);
    }

    private ResultActions criar(String corpo) throws Exception {
        return post("/api/admin/submodulos/" + secao + "/questao", corpo, ADMIN);
    }

    private int linha() throws Exception {
        return JsonPath.<Integer>read(criar(NOVA).andExpect(status().isOk()).andReturn().getResponse().getContentAsString(), "$.id");
    }

    private ResultActions responder(int item, String soma, int aluno) throws Exception {
        return post("/api/aluno/itens/" + item + "/responder", "{\"alternativa\": \"%s\"}".formatted(soma), aluno);
    }

    private int questao() {
        return jdbc.queryForObject("SELECT id FROM questions WHERE gabarito_soma IS NOT NULL", Integer.class);
    }

    @Test
    void oAlunoVeOsItensPeloValorESemOGabarito() throws Exception {
        get("/api/aluno/itens/" + linha() + "/questao", ALUNO)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.somatoria").value(true))
                .andExpect(jsonPath("$.alternativas['01']").value("um"))
                .andExpect(jsonPath("$.alternativas['16']").value("dezesseis"))
                .andExpect(jsonPath("$.alternativas.A").doesNotExist())
                .andExpect(jsonPath("$.gabarito").value(nullValue()))
                .andExpect(jsonPath("$.comentarios").isEmpty());
    }

    @Test
    void soASomaInteiraVale() throws Exception {
        var item = linha();
        responder(item, "11", ALUNO).andExpect(status().isOk())
                .andExpect(jsonPath("$.correta").value(true))
                .andExpect(jsonPath("$.marcada").value("11"))
                .andExpect(jsonPath("$.gabarito").value("11"));
        // Dois dos três corretos: errou, e a soma guardada diz quais itens foram.
        responder(item, "3", carla).andExpect(status().isOk())
                .andExpect(jsonPath("$.correta").value(false))
                .andExpect(jsonPath("$.marcada").value("03"))
                .andExpect(jsonPath("$.comentarios['08']").value("Forma cátion."));
        assertThat(contar("item_answers WHERE soma_marcada = 3 AND alternativa_marcada IS NULL AND NOT correta")).isEqualTo(1);
        responder(item, "11", carla).andExpect(status().isBadRequest());
    }

    @Test
    void respostaQueNaoESomaDosItensERecusada() throws Exception {
        var item = linha();
        for (var errada : new String[] {"", "0", "32", "A", "-1", "9999999999"}) {
            responder(item, errada, ALUNO).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.detail").value(containsString("de 01 a 31")));
        }
        assertThat(contar("item_answers")).isZero();
    }

    @Test
    void aSomatoriaMalMontadaERecusadaComOMotivo() throws Exception {
        criar(NOVA.replace("\"gabarito\": \"11\"", "\"gabarito\": \"40\"")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(containsString("somam no máximo 31")));
        criar(NOVA.replace("\"gabarito\": \"11\"", "\"gabarito\": \"0\"")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(containsString("não pode ser 0")));
        criar(NOVA.replace("\"02\": \"dois\", ", "")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(containsString("Falta o item 02")));
        criar(NOVA.replace("\"02\": \"dois\"", "\"03\": \"dois\"")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(containsString("Item '03' inválido")));
        assertThat(contar("questions")).isZero();
    }

    /** A F e a G existem por dentro, para o 6º e o 7º item; a múltipla escolha continua até a E. */
    @Test
    void aMultiplaEscolhaNaoGanhaAF() throws Exception {
        criar("""
                {"nova": {"enunciado": "x", "gabarito": "A",
                  "alternativas": {"A": "1", "B": "2", "C": "3", "D": "4", "E": "5", "F": "6"}}}""")
                .andExpect(status().isBadRequest());
    }

    @Test
    void corrigirOGabaritoRefazOAcertoEOTipoNaoMuda() throws Exception {
        var item = linha();
        responder(item, "11", ALUNO).andExpect(status().isOk());
        responder(item, "3", carla).andExpect(status().isOk());

        patch("/api/admin/questoes/" + questao(), "{\"gabarito\": \"03\"}", ADMIN).andExpect(status().isOk())
                .andExpect(jsonPath("$.gabarito").value("03"))
                .andExpect(jsonPath("$.historico[0].resumo").value("Gabarito de 11 para 03; 2 respostas mudaram de acerto."));
        assertThat(contar("item_answers WHERE aluno_id = ? AND correta", carla)).isEqualTo(1);
        assertThat(contar("item_answers WHERE aluno_id = ? AND NOT correta", ALUNO)).isEqualTo(1);

        patch("/api/admin/questoes/" + questao(), "{\"gabarito\": \"B\"}", ADMIN).andExpect(status().isBadRequest());
        // O item do fim sai em branco; o do meio, não. E não sai o que o gabarito usa.
        patch("/api/admin/questoes/" + questao(), "{\"alternativas\": {\"16\": \"\", \"01\": \"um só\"}}", ADMIN).andExpect(status().isOk())
                .andExpect(jsonPath("$.alternativas['16']").doesNotExist())
                .andExpect(jsonPath("$.historico[0].resumo").value("Item 01 alterado; item 16 removido."));
        patch("/api/admin/questoes/" + questao(), "{\"alternativas\": {\"02\": \"\"}}", ADMIN).andExpect(status().isBadRequest());
    }

    @Test
    void oRelatorioDaTurmaContaCadaItem() throws Exception {
        var item = linha();
        responder(item, "11", ALUNO).andExpect(status().isOk());
        responder(item, "05", carla).andExpect(status().isOk());

        get("/api/admin/turmas/10/devolutiva", ADMIN).andExpect(status().isOk())
                .andExpect(jsonPath("$.questoes_da_aula[0].gabarito").value("11"))
                .andExpect(jsonPath("$.questoes_da_aula[0].distribuicao['01']").value(2))
                .andExpect(jsonPath("$.questoes_da_aula[0].distribuicao['04']").value(1))
                .andExpect(jsonPath("$.questoes_da_aula[0].distribuicao['08']").value(1));

        // O material da análise leva a soma e o comentário de cada item julgado errado (02 não tem um).
        comando("listar_analises_pendentes", "{\"aluno\": \"Carla\"}").andExpect(status().isOk())
                .andExpect(jsonPath("$.alunos[0].onde_erra[0].exemplos[0].marcada").value("05"))
                .andExpect(jsonPath("$.alunos[0].onde_erra[0].exemplos[0].gabarito").value("11"))
                .andExpect(jsonPath("$.alunos[0].onde_erra[0].exemplos[0].comentario_da_marcada")
                        .value("04: Não é metal. 08: Forma cátion."));
    }

    @Test
    void somatoriaNaoEntraEmSimulado() throws Exception {
        linha();
        comando("criar_simulado_rascunho", """
                {"titulo": "Simulado 01", "turmas": ["Extensivo 2027"], "questoes": [%d]}""".formatted(questao()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(containsString("somatória por enquanto só existe")));
    }
}
