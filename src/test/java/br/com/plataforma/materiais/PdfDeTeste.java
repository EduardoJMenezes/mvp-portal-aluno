package br.com.plataforma.materiais;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Random;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.common.PDStream;
import org.apache.pdfbox.pdmodel.encryption.AccessPermission;
import org.apache.pdfbox.pdmodel.encryption.StandardProtectionPolicy;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts.FontName;

/** PDFs montados na hora, para não guardar arquivo no repositório. */
public final class PdfDeTeste {

    public static final PDRectangle PAISAGEM = new PDRectangle(PDRectangle.A4.getHeight(), PDRectangle.A4.getWidth());

    private PdfDeTeste() {}

    public static byte[] com(PDRectangle tamanho, int... rotacoes) {
        return montar(tamanho, null, null, 0, rotacoes);
    }

    /** {@code senha} é a de abrir; {@code dono} sozinho só restringe copiar e imprimir. */
    public static byte[] protegido(String senha, String dono) {
        return montar(PDRectangle.A4, senha, dono, 0, 0);
    }

    /** Um arquivo pesado de verdade: bytes ao acaso, que não comprimem. */
    public static byte[] pesado(int megas) {
        return montar(PDRectangle.A4, null, null, megas, new int[20]);
    }

    private static byte[] montar(PDRectangle tamanho, String senha, String dono, int megas, int... rotacoes) {
        try (var doc = new PDDocument(); var saida = new ByteArrayOutputStream()) {
            var fonte = new PDType1Font(FontName.HELVETICA);
            var numero = 0;
            for (var rotacao : rotacoes) {
                var pagina = new PDPage(tamanho);
                pagina.setRotation(rotacao);
                doc.addPage(pagina);
                try (var texto = new PDPageContentStream(doc, pagina)) {
                    texto.beginText();
                    texto.setFont(fonte, 11);
                    texto.setLeading(17);
                    texto.newLineAtOffset(50, tamanho.getHeight() - 60);
                    texto.showText("Página " + ++numero + " - lista de exemplo");
                    for (var i = 1; i < (tamanho.getHeight() - 120) / 17; i++) {
                        texto.newLine();
                        texto.showText(i + ") Calcule a massa de " + i * 2 + " mol de NaOH (M = 40 g/mol) na solução.");
                    }
                    texto.endText();
                }
            }
            if (megas > 0) {
                var bytes = new byte[megas << 20];
                new Random(1).nextBytes(bytes);
                var anexo = new PDStream(doc, new java.io.ByteArrayInputStream(bytes));
                doc.getPage(0).getCOSObject().setItem("Teste", anexo);
            }
            if (senha != null || dono != null) {
                var politica = new StandardProtectionPolicy(dono == null ? senha : dono, senha == null ? "" : senha,
                        AccessPermission.getOwnerAccessPermission());
                politica.setEncryptionKeyLength(128);
                doc.protect(politica);
            }
            doc.save(saida);
            return saida.toByteArray();
        } catch (IOException e) {
            throw new java.io.UncheckedIOException(e);
        }
    }
}
