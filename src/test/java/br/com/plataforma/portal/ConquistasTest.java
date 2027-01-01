package br.com.plataforma.portal;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.plataforma.gamificacao.OfensivaServico;
import br.com.plataforma.sala.SalaServico;
import com.jayway.jsonpath.JsonPath;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

/** Emblemas e avatar de ponta a ponta: o aluno fecha o capítulo, ganha o emblema e o expõe na sala. */
class ConquistasTest extends BaseDoPortal {

    @Autowired OfensivaServico ofensiva;
    @Autowired SalaServico sala;

    private int modulo;
    private List<Integer> linhas;

    @BeforeEach
    void cenario() throws Exception {
        comSenhas();
        ofensiva.esquecerTop();
        sala.esquecerTudo();
        comando("criar_modulo", """
                {"turma": "Extensivo 2027", "nome": "K01 - O átomo", "ofensiva": ["Questões da apostila"]}""")
                .andExpect(status().isOk());
        modulo = jdbc.queryForObject("SELECT id FROM modules WHERE nome = 'K01 - O átomo'", Integer.class);
        var corpo = comando("criar_questoes_como_itens", """
                {"turma": "Extensivo 2027", "modulo": "K01 - O átomo", "submodulo": "Questões da apostila",
                 "questoes": [
                   {"numero": 1, "enunciado": "Um", "alternativas": {"A": "1", "B": "2", "C": "3", "D": "4"}, "gabarito": "B"},
                   {"numero": 2, "enunciado": "Dois", "alternativas": {"A": "1", "B": "2", "C": "3", "D": "4"}, "gabarito": "D"}]}""")
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        linhas = JsonPath.read(corpo, "$.rascunho.itens[*].item_id");
    }

    @Test
    void fecharOCapituloDaOEmblemaQueSoAparecePraComemorarUmaVez() throws Exception {
        get("/api/aluno/conquistas", ALUNO)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.emblemas").isEmpty())
                .andExpect(jsonPath("$.proximos[0].codigo").value("CAP-" + modulo))
                .andExpect(jsonPath("$.proximos[0].feitas").value(0))
                .andExpect(jsonPath("$.proximos[0].total").value(2))
                .andExpect(jsonPath("$.proxima_peca").value(containsString("Jaleco")));

        post("/api/aluno/itens/" + linhas.get(0) + "/responder", "{\"alternativa\": \"B\"}", ALUNO).andExpect(status().isOk());
        post("/api/aluno/itens/" + linhas.get(1) + "/responder", "{\"alternativa\": \"D\"}", ALUNO).andExpect(status().isOk());

        // Fora da agenda, fechar é prata; acertando as duas, ouro.
        get("/api/aluno/conquistas", ALUNO)
                .andExpect(jsonPath("$.emblemas[0].codigo").value("CAP-" + modulo))
                .andExpect(jsonPath("$.emblemas[0].nivel").value("OURO"))
                .andExpect(jsonPath("$.emblemas[0].novo").value(true))
                .andExpect(jsonPath("$.emblemas[0].camada").value("K"))
                .andExpect(jsonPath("$.proximos[?(@.codigo == 'CAMADA-K')].feitas").value(1));

        post("/api/aluno/conquistas/vistas", "{}", ALUNO).andExpect(status().isOk());
        get("/api/aluno/conquistas", ALUNO).andExpect(jsonPath("$.emblemas[0].novo").value(false));

        // Conteúdo novo no capítulo não tira o emblema de ninguém.
        comando("criar_questoes_como_itens", """
                {"turma": "Extensivo 2027", "modulo": "K01 - O átomo", "submodulo": "Questões da apostila",
                 "questoes": [{"numero": 3, "enunciado": "Três", "alternativas": {"A": "1", "B": "2", "C": "3", "D": "4"}, "gabarito": "A"}]}""")
                .andExpect(status().isOk());
        get("/api/aluno/conquistas", ALUNO).andExpect(jsonPath("$.emblemas[0].nivel").value("OURO"));
    }

    @Test
    void oAvatarSoVesteOQueFoiGanhoEAVitrineSoOQueEleTem() throws Exception {
        var semJaleco = """
                {"visual": {"pele": "p4", "cabelo": "black", "cor_cabelo": "preto", "cor_camiseta": "verde",
                            "roupa": "jaleco", "mesa": "livro"}, "vitrine": []}""";
        put("/api/aluno/avatar", semJaleco, ALUNO)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(containsString("Jaleco")));

        // A barba saiu do avatar: quem ainda a manda, ou a tem salva, segue sem ela.
        var comVitrine = """
                {"visual": {"pele": "p4", "cabelo": "black", "cor_cabelo": "preto", "cor_camiseta": "verde",
                            "roupa": "camiseta", "mesa": "livro", "olhos": "cilios", "cor_olhos": "mel",
                            "batom": "rosa", "barba": "cheia"}, "vitrine": ["CAP-%d"]}""".formatted(modulo);
        put("/api/aluno/avatar", comVitrine, ALUNO)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(containsString("ainda não tem")));

        post("/api/aluno/itens/" + linhas.get(0) + "/responder", "{\"alternativa\": \"A\"}", ALUNO).andExpect(status().isOk());
        post("/api/aluno/itens/" + linhas.get(1) + "/responder", "{\"alternativa\": \"A\"}", ALUNO).andExpect(status().isOk());
        get("/api/aluno/conquistas", ALUNO).andExpect(jsonPath("$.emblemas[0].nivel").value("PRATA"));

        put("/api/aluno/avatar", comVitrine, ALUNO).andExpect(status().isOk());
        get("/api/aluno/conquistas", ALUNO)
                .andExpect(jsonPath("$.avatar.visual.cabelo").value("black"))
                .andExpect(jsonPath("$.avatar.visual.cor_olhos").value("mel"))
                .andExpect(jsonPath("$.avatar.visual.barba").doesNotExist())
                .andExpect(jsonPath("$.avatar.vitrine[0]").value("CAP-" + modulo));

        // Na sala, o avatar e a vitrine aparecem para os colegas.
        post("/api/sala/sessao", "{\"minutos\": 25, \"objetivo\": \"Revisar o K01\", \"lugar\": 1}", ALUNO);
        get("/api/sala?presente=true&atividade=AULA&modulo=" + modulo, ALUNO)
                .andExpect(jsonPath("$.presentes[0].visual.cabelo").value("black"))
                .andExpect(jsonPath("$.presentes[0].visual.olhos").value("cilios"))
                .andExpect(jsonPath("$.presentes[0].vitrine[0].nivel").value("PRATA"))
                .andExpect(jsonPath("$.presentes[0].vitrine[0].nome").value("K01 - O átomo"))
                .andExpect(jsonPath("$.presentes[0].detalhe").value("K01"));
    }

    @Test
    void oProfessorSobeAArteDoEmblema() throws Exception {
        get("/api/admin/emblemas", ADMIN)
                .andExpect(jsonPath("$[0].codigo").value("CAP-" + modulo))
                .andExpect(jsonPath("$[?(@.codigo == 'CAMADA-K')].nome").value("Selo do Átomo"))
                .andExpect(jsonPath("$[?(@.codigo == 'OFENSIVA-8')].nome").value("Combustão"));

        var png = new byte[] {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0};
        mvc.perform(MockMvcRequestBuilders.multipart("/api/admin/emblemas/CAMADA-K/arte")
                        .file(new MockMultipartFile("arquivo", "k.png", "image/png", png)).cookie(sessao(ADMIN)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.arte_versao").isNumber());
        get("/api/emblemas/CAMADA-K/arte", ALUNO)
                .andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.content().contentType("image/png"));

        mvc.perform(MockMvcRequestBuilders.multipart("/api/admin/emblemas/CAMADA-Z/arte")
                        .file(new MockMultipartFile("arquivo", "z.png", "image/png", png)).cookie(sessao(ADMIN)))
                .andExpect(status().isNotFound());
        mvc.perform(MockMvcRequestBuilders.multipart("/api/admin/emblemas/CAMADA-K/arte")
                        .file(new MockMultipartFile("arquivo", "k.png", "image/png", png)).cookie(sessao(ALUNO)))
                .andExpect(status().isForbidden());
    }
}
