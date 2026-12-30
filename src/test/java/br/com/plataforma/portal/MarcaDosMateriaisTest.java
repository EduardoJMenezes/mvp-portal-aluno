package br.com.plataforma.portal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.com.plataforma.materiais.PdfDeTeste;
import java.io.ByteArrayOutputStream;
import java.util.Arrays;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.rendering.PDFRenderer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.ResultActions;

/** A marca d'água na porta do aluno: quem recebe a cópia marcada, e por onde o original não sai. */
@ExtendWith(OutputCaptureExtension.class)
class MarcaDosMateriaisTest extends BaseDoPortal {

    private static final String CPF = "12345678909";
    private final byte[] pdf = PdfDeTeste.com(PDRectangle.A4, 0, 90);

    @BeforeEach
    void contas() {
        comSenhas();
        jdbc.update("UPDATE users SET cpf = ? WHERE id = ?", CPF, ALUNO);
    }

    private ResultActions enviar(byte[] conteudo, Boolean marca) throws Exception {
        var pedido = multipart("/api/admin/materiais")
                .file(new MockMultipartFile("arquivo", "lista.pdf", "application/pdf", conteudo))
                .param("titulo", "Lista");
        if (marca != null) {
            pedido.param("marca_dagua", marca.toString());
        }
        return mvc.perform(pedido.cookie(sessao(ADMIN)));
    }

    private int material(byte[] conteudo, Boolean marca) throws Exception {
        var corpo = enviar(conteudo, marca).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        var id = Integer.parseInt(corpo.replaceAll(".*\"material_id\":(\\d+).*", "$1"));
        patch("/api/admin/materiais/" + id, "{\"turmas\": [\"Extensivo 2027\"], \"status\": \"PUBLICADO\"}", ADMIN)
                .andExpect(status().isOk());
        return id;
    }

    private static String rota(int id) {
        return "/api/aluno/materiais/" + id + "/arquivo";
    }

    private byte[] baixar(int id, int quem) throws Exception {
        return get(rota(id), quem).andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
    }

    /** Como o leitor faz: em faixas, e cada uma confere a sessão. */
    private byte[] baixarEmFaixas(int id, int quem, int bloco) throws Exception {
        var saida = new ByteArrayOutputStream();
        for (long total = Long.MAX_VALUE; saida.size() < total; ) {
            var r = mvc.perform(get(rota(id)).cookie(sessao(quem))
                    .header("Range", "bytes=%d-%d".formatted(saida.size(), saida.size() + bloco - 1)))
                    .andExpect(status().isPartialContent()).andReturn().getResponse();
            total = Long.parseLong(r.getHeader("Content-Range").replaceAll(".*/", ""));
            saida.write(r.getContentAsByteArray());
        }
        return saida.toByteArray();
    }

    private static int[] pixels(byte[] arquivo) throws Exception {
        try (var doc = Loader.loadPDF(arquivo)) {
            var i = new PDFRenderer(doc).renderImageWithDPI(0, 72);
            return i.getRGB(0, 0, i.getWidth(), i.getHeight(), null, 0, i.getWidth());
        }
    }

    @Test
    void cadaAlunoRecebeASuaCopiaEOProfessorOOriginal() throws Exception {
        var outra = criarUsuario("Carla Fictícia", "carla@teste.invalid", SENHA, "ALUNO", false);
        matricular(outra, 10);
        var id = material(pdf, true);

        var doBruno = baixar(id, ALUNO);
        var daCarla = baixar(id, outra);
        assertThat(pixels(doBruno)).isNotEqualTo(pixels(pdf)).isNotEqualTo(pixels(daCarla));
        assertThat(pixels(daCarla)).isNotEqualTo(pixels(pdf));
        assertThat(baixar(id, ADMIN)).isEqualTo(pdf);
        assertThat(jdbc.queryForObject("SELECT conteudo FROM materials WHERE id = ?", byte[].class, id)).isEqualTo(pdf);
    }

    @Test
    void asFaixasJuntasSaoOMesmoArquivoMarcado() throws Exception {
        var id = material(pdf, true);
        // Um bloco pequeno corta o espaço da marca no meio várias vezes.
        assertThat(baixarEmFaixas(id, ALUNO, 7001)).isEqualTo(baixar(id, ALUNO));
    }

    @Test
    void oAlunoNaoConsegueOOriginal() throws Exception {
        var id = material(pdf, true);
        mvc.perform(get(rota(id) + "?exemplo=true").cookie(sessao(ALUNO))).andExpect(status().isOk())
                .andExpect(r -> assertThat(r.getResponse().getContentAsByteArray()).isEqualTo(baixar(id, ALUNO)));
        // Sem a cópia preparada não sai nada, nem o original no lugar.
        jdbc.update("DELETE FROM material_marcas");
        get(rota(id), ALUNO).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(containsString("não pode ser aberto agora")));
    }

    @Test
    void oExemploDoProfessorNaoLevaDadoDeNinguem() throws Exception {
        var id = material(pdf, true);
        var exemplo = get(rota(id) + "?exemplo=true", ADMIN).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(pixels(exemplo)).isNotEqualTo(pixels(pdf)).isNotEqualTo(pixels(baixar(id, ALUNO)));
    }

    @Test
    void ligarEDesligarValeParaOQueJaEstaPublicado() throws Exception {
        var id = material(pdf, null);
        assertThat(baixar(id, ALUNO)).isEqualTo(pdf);
        patch("/api/admin/materiais/" + id, "{\"marca_dagua\": true}", ADMIN).andExpect(status().isOk())
                .andExpect(jsonPath("$.marca_dagua").value(true));
        get("/api/aluno/materiais", ALUNO).andExpect(jsonPath("$[0].marca_dagua").value(true));
        assertThat(baixar(id, ALUNO)).isNotEqualTo(pdf);
        patch("/api/admin/materiais/" + id, "{\"marca_dagua\": false}", ADMIN).andExpect(status().isOk());
        assertThat(baixar(id, ALUNO)).isEqualTo(pdf);
        assertThat(contar("material_marcas")).isZero();
    }

    @Test
    void oPadraoDecideComoOMaterialNovoNasce() throws Exception {
        get("/api/admin/materiais/padrao", ADMIN).andExpect(jsonPath("$.marca_dagua").value(false));
        put("/api/admin/materiais/padrao", "{\"marca_dagua\": true}", ALUNO).andExpect(status().isForbidden());
        put("/api/admin/materiais/padrao", "{\"marca_dagua\": true}", ADMIN).andExpect(status().isOk());
        enviar(pdf, null).andExpect(jsonPath("$.marca_dagua").value(true));
        enviar(pdf, false).andExpect(jsonPath("$.marca_dagua").value(false));
    }

    @Test
    void pdfComSenhaERecusadoEmVezDeEntrarSemMarca() throws Exception {
        var comSenha = PdfDeTeste.protegido("abre", null);
        enviar(comSenha, true).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(containsString("pede senha para abrir")));
        assertThat(contar("materials")).isZero();
        var id = material(comSenha, false);
        patch("/api/admin/materiais/" + id, "{\"marca_dagua\": true}", ADMIN).andExpect(status().isBadRequest());
        assertThat(jdbc.queryForObject("SELECT marca_dagua FROM materials WHERE id = ?", Boolean.class, id)).isFalse();
    }

    @Test
    void apostilaPesadaESemCpfNoLog(CapturedOutput saida) throws Exception {
        var pesado = PdfDeTeste.pesado(40);
        var id = material(pesado, true);
        var inteiro = baixar(id, ALUNO);
        assertThat(inteiro.length).isGreaterThan(40 << 20);
        assertThat(Arrays.equals(inteiro, baixarEmFaixas(id, ALUNO, 1 << 23))).isTrue();
        assertThat(pixels(inteiro)).isNotEqualTo(pixels(pesado));
        assertThat(saida.getAll()).doesNotContain(CPF, "123.***");
    }
}
