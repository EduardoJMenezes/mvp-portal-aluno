package br.com.plataforma.materiais;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import br.com.plataforma.comum.RegraDeNegocio;
import java.awt.image.BufferedImage;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.rendering.PDFRenderer;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** O PDF marcado, sem banco nem HTTP: o que aparece em cada página, e o que não aceita marca. */
class MarcaDaguaTest {

    @TempDir Path pasta;

    private byte[] marcar(byte[] original, String nome, String cpf, String email) throws Exception {
        var de = Files.write(pasta.resolve("original.pdf"), original);
        var para = pasta.resolve("pronto.pdf");
        var espaco = MarcaDagua.preparar(de, para);
        assertThat(Files.readAllBytes(de)).as("o original não muda").isEqualTo(original);
        var pronto = Files.readAllBytes(para);
        var desenho = MarcaDagua.desenhar(MarcaDagua.linhas(nome, cpf, email), espaco.tamanho());
        assertThat(desenho).hasSize(espaco.tamanho());
        System.arraycopy(desenho, 0, pronto, espaco.inicio(), desenho.length);
        return pronto;
    }

    private static BufferedImage pagina(byte[] pdf, int numero) throws Exception {
        try (var doc = Loader.loadPDF(pdf)) {
            return new PDFRenderer(doc).renderImageWithDPI(numero, 72);
        }
    }

    /** Em toda parte da página, cortada em 3 × 3, a marca mudou alguma coisa. */
    private static void marcadaEmTodaParte(byte[] original, byte[] marcado, int numero) throws Exception {
        var antes = pagina(original, numero);
        var depois = pagina(marcado, numero);
        assertThat(depois.getWidth()).isEqualTo(antes.getWidth());
        assertThat(depois.getHeight()).isEqualTo(antes.getHeight());
        for (var parte = 0; parte < 9; parte++) {
            var mudou = 0;
            for (var x = parte % 3 * antes.getWidth() / 3; x < (parte % 3 + 1) * antes.getWidth() / 3; x++) {
                for (var y = parte / 3 * antes.getHeight() / 3; y < (parte / 3 + 1) * antes.getHeight() / 3; y++) {
                    mudou += antes.getRGB(x, y) == depois.getRGB(x, y) ? 0 : 1;
                }
            }
            assertThat(mudou).as("página %d, parte %d", numero + 1, parte).isGreaterThan(100);
        }
    }

    @Test
    void marcaTodasAsPaginasEmPeDeitadasEGiradas() throws Exception {
        for (var tamanho : new PDRectangle[] {PDRectangle.A4, PdfDeTeste.PAISAGEM}) {
            var original = PdfDeTeste.com(tamanho, 0, 90, 180, 270);
            var marcado = marcar(original, "Aluna Fictícia da Conceição", "12345678909", "ficticia@exemplo.com");
            for (var i = 0; i < 4; i++) {
                marcadaEmTodaParte(original, marcado, i);
            }
        }
    }

    @Test
    void oCpfNaoSaiInteiroNemComoTexto() throws Exception {
        assertThat(MarcaDagua.linhas("Aluna", "12345678909", "a@exemplo.com"))
                .containsExactly("Aluna", "CPF 123.***.***-09 · a@exemplo.com");
        var marcado = marcar(PdfDeTeste.com(PDRectangle.A4, 0), "Aluna", "12345678909", "a@exemplo.com");
        assertThat(new String(marcado, StandardCharsets.ISO_8859_1)).doesNotContain("12345678909", "a@exemplo.com");
        try (var doc = Loader.loadPDF(marcado)) {
            assertThat(new PDFTextStripper().getText(doc)).contains("Página 1").doesNotContain("Aluna", "CPF");
        }
    }

    @Test
    void contaAntigaSemCpfLevaNomeEEmail() {
        assertThat(MarcaDagua.linhas("Aluno", null, "b@exemplo.com")).containsExactly("Aluno", "b@exemplo.com");
        assertThat(MarcaDagua.linhas(" Aluno\nAntigo ", "", "b@exemplo.com").getFirst()).isEqualTo("Aluno Antigo");
    }

    @Test
    void nomeEnormeOuComLetraDesconhecidaCabeNoEspaco() {
        var longas = MarcaDagua.linhas("Ñ@ß Ação ".repeat(40), "12345678909", "@".repeat(200) + "@exemplo.com");
        assertThat(MarcaDagua.desenhar(longas, MarcaDagua.ESPACO)).hasSize(MarcaDagua.ESPACO);
        assertThat(MarcaDagua.desenhar(MarcaDagua.linhas("李雷 😀", null, "c@exemplo.com"), MarcaDagua.ESPACO))
                .hasSize(MarcaDagua.ESPACO);
    }

    @Test
    void senhaDeAbrirERecusadaComOMotivo() throws Exception {
        var original = Files.write(pasta.resolve("senha.pdf"), PdfDeTeste.protegido("abre", null));
        assertThatThrownBy(() -> MarcaDagua.preparar(original, pasta.resolve("nada.pdf")))
                .isInstanceOf(RegraDeNegocio.class).hasMessageContaining("pede senha para abrir");
    }

    @Test
    void soComRestricaoDeCopiaRecebeAMarca() throws Exception {
        var original = PdfDeTeste.protegido(null, "dono");
        marcadaEmTodaParte(original, marcar(original, "Aluna", null, "a@exemplo.com"), 0);
    }

    @Test
    void arquivoComDefeitoERecusado() throws Exception {
        var original = Files.write(pasta.resolve("ruim.pdf"), "%PDF-1.4 nada aqui".getBytes(StandardCharsets.UTF_8));
        assertThatThrownBy(() -> MarcaDagua.preparar(original, pasta.resolve("nada.pdf")))
                .isInstanceOf(RegraDeNegocio.class).hasMessageContaining("Não dá para pôr a marca d'água");
    }
}
