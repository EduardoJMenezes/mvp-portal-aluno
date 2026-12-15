package br.com.plataforma.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** O QR da apostila é impresso: o código não pode mudar com nome, conteúdo nem id do capítulo. */
class AtalhosTest extends BaseDoPortal {

    private int modulo;
    private int secao;

    @BeforeEach
    void cenario() throws Exception {
        comSenhas();
        comando("criar_modulo", """
                {"turma": "Extensivo 2027", "nome": "K01"}""").andExpect(status().isOk());
        modulo = jdbc.queryForObject("SELECT id FROM modules WHERE nome = 'K01'", Integer.class);
        secao = jdbc.queryForObject("SELECT id FROM submodules WHERE modulo_id = ? ORDER BY ordem LIMIT 1", Integer.class, modulo);
    }

    private String gerar(String corpo) throws Exception {
        var resposta = post("/api/admin/atalhos", corpo, ADMIN).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(resposta, "$.codigo");
    }

    @Test
    void oCodigoDoCapituloLevaAoCapituloEODaSecaoASecao() throws Exception {
        var doCapitulo = gerar("{\"modulo\": " + modulo + "}");
        var daSecao = gerar("{\"modulo\": " + modulo + ", \"secao\": " + secao + "}");

        assertThat(doCapitulo).hasSize(5).matches("[23456789ABCDEFGHJKMNPQRSTUVWXYZ]+").isNotEqualTo(daSecao);
        mvc.perform(get("/q/" + doCapitulo)).andExpect(status().isFound())
                .andExpect(header().string("Location", "/curso/capitulo/?modulo=" + modulo));
        // Digitado em minúscula também chega.
        mvc.perform(get("/q/" + daSecao.toLowerCase())).andExpect(status().isFound())
                .andExpect(header().string("Location", "/curso/aula/?modulo=" + modulo + "&secao=" + secao));
    }

    @Test
    void gerarDeNovoDevolveOMesmoMesmoDepoisDeRenomear() throws Exception {
        var antes = gerar("{\"modulo\": " + modulo + ", \"secao\": " + secao + "}");
        jdbc.update("UPDATE modules SET nome = 'K01 - Novo nome' WHERE id = ?", modulo);
        jdbc.update("UPDATE submodules SET nome = 'Materiais' WHERE id = ?", secao);

        assertThat(gerar("{\"modulo\": " + modulo + ", \"secao\": " + secao + "}")).isEqualTo(antes);
        mvc.perform(get("/q/" + antes)).andExpect(header().string("Location", "/curso/aula/?modulo=" + modulo + "&secao=" + secao));
    }

    @Test
    void secaoRemovidaCaiNoCapituloECodigoDesconhecidoNoCurso() throws Exception {
        var daSecao = gerar("{\"modulo\": " + modulo + ", \"secao\": " + secao + "}");
        jdbc.update("UPDATE submodules SET removido_em = now() WHERE id = ?", secao);

        mvc.perform(get("/q/" + daSecao)).andExpect(header().string("Location", "/curso/capitulo/?modulo=" + modulo));
        mvc.perform(get("/q/ZZZZZ")).andExpect(status().isFound()).andExpect(header().string("Location", "/curso/"));
    }

    @Test
    void soOProfessorGeraESecaoDeOutroCapituloERecusada() throws Exception {
        post("/api/admin/atalhos", "{\"modulo\": " + modulo + "}", ALUNO).andExpect(status().isForbidden());
        post("/api/admin/atalhos", "{\"modulo\": " + modulo + ", \"secao\": 999999}", ADMIN)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value(Matchers.containsString("Seções dele")));
    }
}
