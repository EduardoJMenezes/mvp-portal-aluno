package br.com.plataforma.materiais;

import br.com.plataforma.comum.RegraDeNegocio;
import br.com.plataforma.contas.Cpf;
import java.awt.geom.GeneralPath;
import java.awt.geom.PathIterator;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.apache.fontbox.ttf.CmapLookup;
import org.apache.fontbox.ttf.TTFParser;
import org.apache.fontbox.ttf.TrueTypeFont;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.io.IOUtils;
import org.apache.pdfbox.io.RandomAccessReadBuffer;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.PDPageContentStream.AppendMode;
import org.apache.pdfbox.pdmodel.PDResources;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.encryption.InvalidPasswordException;
import org.apache.pdfbox.pdmodel.graphics.form.PDFormXObject;
import org.apache.pdfbox.pdmodel.graphics.state.PDExtendedGraphicsState;
import org.apache.pdfbox.util.Matrix;

/**
 * A marca d'água do material: o nome, o e-mail e parte do CPF de quem abriu, em todas as páginas.
 *
 * <p>São duas etapas. {@link #preparar} roda uma vez por material, quando o professor liga a marca:
 * regrava o PDF com um desenho só, repetido na diagonal de cada página, cujo conteúdo é um espaço
 * reservado de tamanho fixo. {@link #desenhar} preenche esse espaço com os dados do aluno na hora de
 * servir. Como o tamanho não muda, o arquivo continua saindo em faixas de bytes, e não existe cópia
 * por aluno em lugar nenhum.
 *
 * <p>As letras vão como desenho, não como texto: a busca e o copiar do leitor não acham o CPF, e o
 * PDF não depende de fonte.
 */
final class MarcaDagua {

    /** Cabe a marca mais longa: cada letra desenhada custa perto de 600 bytes. */
    static final int ESPACO = 96 * 1024;

    /** Quem aparece no exemplo que o professor vê. Ninguém de verdade. */
    static final List<String> EXEMPLO = linhas("Nome do Aluno", "12345678909", "aluno@exemplo.com");

    private static final int LETRAS_POR_LINHA = 90;
    /** O desenho mora numa caixa de 1000 de largura; a página decide a escala. */
    private static final float LARGURA = 1000;
    private static final float LETRA_MAIOR = 84;
    private static final float LETRA_DE_BAIXO = 58;
    private static final double INCLINACAO = Math.toRadians(32);
    private static final float OPACIDADE = 0.17f;
    /** Unidades por letra nas coordenadas gravadas: três dígitos bastam para o tamanho em que sai. */
    private static final float QUADRO = 500;

    private static final Fonte FONTE = new Fonte();

    private MarcaDagua() {}

    /** Onde ficou o espaço reservado dentro do arquivo preparado. */
    record Espaco(int inicio, int tamanho) {}

    /**
     * O que vai escrito. O CPF sai mascarado (123.***.***-09): com o nome e o e-mail, já aponta uma
     * pessoa só, e o número inteiro não circula se o arquivo vazar. Conta antiga sem CPF leva o
     * nome e o e-mail.
     */
    static List<String> linhas(String nome, String cpf, String email) {
        var digitos = Cpf.digitos(cpf);
        var mascarado = digitos.length() == 11
                ? "CPF %s.***.***-%s · ".formatted(digitos.substring(0, 3), digitos.substring(9)) : "";
        return List.of(limpar(nome), mascarado + limpar(email));
    }

    private static String limpar(String texto) {
        return Normalizer.normalize(texto == null ? "" : texto, Normalizer.Form.NFC)
                .replaceAll("[\\p{Cntrl}\\s]+", " ").strip();
    }

    // --- uma vez por material ------------------------------------------------

    /** Regrava o original em {@code destino} com o espaço da marca. O original só é lido. */
    static Espaco preparar(Path original, Path destino) {
        var etiqueta = "%%marca-" + UUID.randomUUID();
        try (var doc = Loader.loadPDF(original.toFile(), "", null, null, IOUtils.createTempFileOnlyStreamCache())) {
            if (doc.getNumberOfPages() == 0) {
                throw semMarca("não tem nenhuma página");
            }
            if (doc.isEncrypted()) {
                // Abre sem senha, só com restrição de copiar ou imprimir: regravado, sai sem ela. Quem
                // controla isso aqui é o leitor do portal.
                doc.setAllSecurityToBeRemoved(true);
            }
            var desenho = desenhoReservado(doc, etiqueta);
            var transparencia = new PDExtendedGraphicsState();
            transparencia.setNonStrokingAlphaConstant(OPACIDADE);
            for (var pagina : doc.getPages()) {
                carimbar(doc, pagina, desenho, transparencia);
            }
            doc.save(destino.toFile());
        } catch (InvalidPasswordException e) {
            throw semMarca("pede senha para abrir. Tire a senha e envie de novo");
        } catch (IOException | RuntimeException e) {
            if (e instanceof RegraDeNegocio regra) {
                throw regra;
            }
            throw semMarca("está com defeito ou num formato que não deu para ler. Salve o PDF de novo e tente outra vez");
        }
        try {
            return new Espaco(posicaoDe(destino, etiqueta.getBytes(StandardCharsets.US_ASCII)), ESPACO);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static RegraDeNegocio semMarca(String motivo) {
        return new RegraDeNegocio("Não dá para pôr a marca d'água: este PDF " + motivo + ".");
    }

    private static PDFormXObject desenhoReservado(PDDocument doc, String etiqueta) throws IOException {
        var reserva = new byte[ESPACO];
        Arrays.fill(reserva, (byte) ' ');
        var inicio = etiqueta.getBytes(StandardCharsets.US_ASCII);
        System.arraycopy(inicio, 0, reserva, 0, inicio.length);
        reserva[inicio.length] = '\n';
        var desenho = new PDFormXObject(doc);
        // Sem filtro: comprimido, não haveria como trocar o conteúdo sem mudar o tamanho.
        try (var saida = desenho.getCOSObject().createOutputStream()) {
            saida.write(reserva);
        }
        desenho.setBBox(new PDRectangle(-LARGURA / 2 - 10, -110, LARGURA + 20, 220));
        desenho.setResources(new PDResources());
        return desenho;
    }

    /** Repete o desenho na diagonal, em linhas desencontradas: não sobra faixa limpa para recortar. */
    private static void carimbar(PDDocument doc, PDPage pagina, PDFormXObject desenho,
            PDExtendedGraphicsState transparencia) throws IOException {
        var caixa = pagina.getCropBox();
        var deitada = pagina.getRotation() % 180 != 0;
        // A página como a pessoa vê, já girada.
        var largura = deitada ? caixa.getHeight() : caixa.getWidth();
        var altura = deitada ? caixa.getWidth() : caixa.getHeight();
        var menor = Math.min(largura, altura);
        var escala = 0.5f * menor / LARGURA;
        var passoX = 0.66 * menor;
        var passoY = 0.27 * menor;
        var alcance = (int) Math.ceil(Math.hypot(largura, altura) / passoY) + 1;

        try (var conteudo = new PDPageContentStream(doc, pagina, AppendMode.APPEND, true, true)) {
            conteudo.saveGraphicsState();
            conteudo.setGraphicsStateParameters(transparencia);
            conteudo.transform(daVistaParaAPagina(pagina.getRotation(), caixa));
            for (var linha = -alcance; linha <= alcance; linha++) {
                for (var coluna = -alcance; coluna <= alcance; coluna++) {
                    var u = (coluna + (linha % 2 == 0 ? 0 : 0.5)) * passoX;
                    var v = linha * passoY;
                    var x = largura / 2 + u * Math.cos(INCLINACAO) - v * Math.sin(INCLINACAO);
                    var y = altura / 2 + u * Math.sin(INCLINACAO) + v * Math.cos(INCLINACAO);
                    if (x < 0 || x > largura || y < 0 || y > altura) {
                        continue;
                    }
                    conteudo.saveGraphicsState();
                    conteudo.transform(Matrix.getRotateInstance(INCLINACAO, (float) x, (float) y));
                    conteudo.transform(Matrix.getScaleInstance(escala, escala));
                    conteudo.drawForm(desenho);
                    conteudo.restoreGraphicsState();
                }
            }
            conteudo.restoreGraphicsState();
        }
    }

    /** Página girada guarda o conteúdo de pé e gira ao mostrar: a marca precisa do caminho inverso. */
    private static Matrix daVistaParaAPagina(int rotacao, PDRectangle caixa) {
        var x = caixa.getLowerLeftX();
        var y = caixa.getLowerLeftY();
        var l = caixa.getWidth();
        var a = caixa.getHeight();
        return switch (Math.floorMod(rotacao, 360)) {
            case 90 -> new Matrix(0, 1, -1, 0, x + l, y);
            case 180 -> new Matrix(-1, 0, 0, -1, x + l, y + a);
            case 270 -> new Matrix(0, -1, 1, 0, x, y + a);
            default -> new Matrix(1, 0, 0, 1, x, y);
        };
    }

    /** Procura a etiqueta no arquivo pronto, em blocos: ele pode ter dezenas de MB. */
    private static int posicaoDe(Path arquivo, byte[] etiqueta) throws IOException {
        try (var canal = FileChannel.open(arquivo)) {
            var bloco = ByteBuffer.allocate(1 << 20);
            for (long base = 0; base < canal.size(); base += bloco.capacity() - etiqueta.length) {
                bloco.clear();
                while (bloco.hasRemaining() && canal.read(bloco, base + bloco.position()) > 0) {
                    // enche o bloco
                }
                var bytes = bloco.array();
                for (var i = 0; i <= bloco.position() - etiqueta.length; i++) {
                    if (Arrays.equals(bytes, i, i + etiqueta.length, etiqueta, 0, etiqueta.length)) {
                        return Math.toIntExact(base + i);
                    }
                }
            }
        }
        throw new IllegalStateException("o espaço da marca não está no arquivo preparado");
    }

    // --- a cada pedido do aluno ----------------------------------------------

    /** O conteúdo do espaço, com exatamente {@code tamanho} bytes. */
    static byte[] desenhar(List<String> linhas, int tamanho) {
        var cabem = LETRAS_POR_LINHA;
        byte[] desenho;
        do {
            desenho = tracos(linhas, cabem).getBytes(StandardCharsets.US_ASCII);
            cabem -= 10;
        } while (desenho.length > tamanho && cabem > 0);
        if (desenho.length > tamanho) {
            // Melhor não abrir do que abrir sem dono.
            throw new IllegalStateException("a marca d'água não coube no espaço reservado");
        }
        var saida = new byte[tamanho];
        Arrays.fill(saida, (byte) ' ');
        System.arraycopy(desenho, 0, saida, 0, desenho.length);
        return saida;
    }

    private static String tracos(List<String> linhas, int cabem) {
        var saida = new StringBuilder("/Artifact BMC\n0.25 g\n");
        escrever(saida, cortar(linhas.getFirst(), cabem), LETRA_MAIOR, 14);
        escrever(saida, cortar(linhas.getLast(), cabem), LETRA_DE_BAIXO, -62);
        return saida.append("EMC\n").toString();
    }

    private static String cortar(String linha, int cabem) {
        return linha.codePointCount(0, linha.length()) <= cabem ? linha
                : linha.substring(0, linha.offsetByCodePoints(0, cabem - 1)) + "…";
    }

    /** Uma linha centralizada. A comprida encolhe até caber na largura. */
    private static void escrever(StringBuilder saida, String linha, float letra, float altura) {
        var letras = linha.codePoints().mapToObj(FONTE::letra).toList();
        var largura = letras.stream().mapToInt(Letra::avanco).sum();
        if (largura == 0) {
            return;
        }
        var escala = Math.min(letra / QUADRO, LARGURA / largura);
        saida.append("q %s 0 0 %s %s %s cm\n".formatted(
                numero(escala), numero(escala), numero(-largura * escala / 2), numero(altura)));
        for (var l : letras) {
            saida.append(l.traco()).append("1 0 0 1 ").append(l.avanco()).append(" 0 cm\n");
        }
        saida.append("Q\n");
    }

    private static String numero(float n) {
        return String.format(java.util.Locale.ROOT, "%.4f", n);
    }

    private record Letra(String traco, int avanco) {}

    /** O contorno das letras, da fonte livre que vem dentro do PDFBox. Lido uma vez por letra. */
    private static final class Fonte {

        private final Map<Integer, Letra> lidas = new ConcurrentHashMap<>();
        private TrueTypeFont fonte;
        private CmapLookup indices;

        Letra letra(int codigo) {
            return lidas.computeIfAbsent(codigo, this::ler);
        }

        private synchronized Letra ler(int codigo) {
            try {
                if (fonte == null) {
                    try (var arquivo = PDDocument.class.getResourceAsStream(
                            "/org/apache/pdfbox/resources/ttf/LiberationSans-Regular.ttf")) {
                        fonte = new TTFParser().parse(new RandomAccessReadBuffer(arquivo));
                        indices = fonte.getUnicodeCmapLookup();
                    }
                }
                var indice = indices.getGlyphId(codigo);
                if (indice == 0) {
                    indice = indices.getGlyphId('?');
                }
                var escala = QUADRO / fonte.getUnitsPerEm();
                var glifo = fonte.getGlyph().getGlyph(indice);
                return new Letra(glifo == null ? "" : contorno(glifo.getPath(), escala),
                        Math.round(fonte.getAdvanceWidth(indice) * escala));
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
        }

        private static String contorno(GeneralPath caminho, float escala) {
            var saida = new StringBuilder();
            var p = new float[6];
            float x = 0;
            float y = 0;
            for (var it = caminho.getPathIterator(null); !it.isDone(); it.next()) {
                switch (it.currentSegment(p)) {
                    case PathIterator.SEG_MOVETO -> {
                        saida.append(pontos(escala, p[0], p[1])).append("m\n");
                        x = p[0];
                        y = p[1];
                    }
                    case PathIterator.SEG_LINETO -> {
                        saida.append(pontos(escala, p[0], p[1])).append("l\n");
                        x = p[0];
                        y = p[1];
                    }
                    // O PDF só tem curva cúbica; a da fonte (TrueType) é sempre quadrática.
                    case PathIterator.SEG_QUADTO -> {
                        saida.append(pontos(escala,
                                x + 2 * (p[0] - x) / 3, y + 2 * (p[1] - y) / 3,
                                p[2] + 2 * (p[0] - p[2]) / 3, p[3] + 2 * (p[1] - p[3]) / 3,
                                p[2], p[3])).append("c\n");
                        x = p[2];
                        y = p[3];
                    }
                    default -> saida.append("h\n");
                }
            }
            return saida.isEmpty() ? "" : saida.append("f\n").toString();
        }

        private static String pontos(float escala, float... valores) {
            var partes = new ArrayList<String>();
            for (var v : valores) {
                partes.add(String.valueOf(Math.round(v * escala)));
            }
            return String.join(" ", partes) + " ";
        }
    }
}
