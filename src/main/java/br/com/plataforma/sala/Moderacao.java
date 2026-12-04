package br.com.plataforma.sala;

import java.text.Normalizer;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * O primeiro filtro do chat da sala, antes de a mensagem existir. Recusa, com o motivo, o que não
 * pode ir para uma sala de adolescentes: palavrão e ofensa, link e contato pessoal (telefone,
 * e-mail, @ de rede social). O resto da moderação é de gente: a denúncia dos colegas e a equipe.
 *
 * <p>O texto é normalizado antes de comparar: sem acento, minúsculo, com os disfarces comuns
 * desfeitos (p0rr4, c@r@lho, poooorra).
 */
final class Moderacao {

    private Moderacao() {}

    static final int TAMANHO_MAXIMO = 280;

    /** Palavras inteiras: fora do texto normalizado, uma a uma. */
    private static final Set<String> PALAVRAS = Set.of(
            "porra", "caralho", "krl", "crl", "merda", "puta", "puto", "putaria", "fdp", "vsf", "vtnc", "vtc", "tnc",
            "pqp", "buceta", "boceta", "cu", "cuzao", "cusao", "foda", "fodase", "foder", "fode", "fudido", "fodido",
            "arrombado", "arrombada", "viado", "bicha", "sapatao", "traveco", "otario", "otaria", "babaca",
            "retardado", "retardada", "mongol", "piranha", "vagabunda", "vagabundo", "vadia", "corno", "corna",
            "punheta", "siririca", "xota", "xoxota", "piroca", "desgracado", "desgracada", "imbecil", "escroto",
            "escrota", "nazista", "prr", "pnc", "kct");

    // Comparados também sem letra repetida: "poooorra" e "porra" viram "pora".
    private static final Set<String> PALAVRAS_SEM_REPETICAO =
            PALAVRAS.stream().map(Moderacao::semRepeticao).collect(java.util.stream.Collectors.toSet());

    /** Pedaços que não aparecem em palavra inocente nenhuma. */
    private static final List<String> TRECHOS = List.of(
            "porra", "caralh", "merda", "buceta", "arromba", "putaria", "fudid", "fodid", "foder", "punhet", "vtnc",
            "filhadaputa", "filhodaputa", "vaisefuder", "vaisefoder", "tomarnocu", "tomanocu");

    private static final Pattern LINK = Pattern.compile(
            "(https?://|www\\.|\\b[a-z0-9-]+\\.(com|net|org|br|io|gg|me|ly|app|xyz|site|info|tv)\\b|discord\\.gg|wa\\.me|t\\.me)",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern EMAIL = Pattern.compile("[\\w.+-]+@[\\w-]+\\.[\\w.]+");
    private static final Pattern TELEFONE = Pattern.compile("(\\d[\\s().-]*){8,}");
    private static final Pattern ARROBA = Pattern.compile("(^|\\s)@[a-z0-9._]{3,}", Pattern.CASE_INSENSITIVE);
    private static final Pattern REDE = Pattern.compile(
            "\\b(insta|instagram|whats|whatsapp|zap|telegram|tiktok|discord|snap|snapchat)\\b", Pattern.CASE_INSENSITIVE);

    /** O motivo da recusa, para a tela; vazio quando a mensagem pode ir. */
    static Optional<String> recusar(String texto) {
        if (texto == null || texto.isBlank()) {
            return Optional.of("Escreva alguma coisa.");
        }
        if (texto.length() > TAMANHO_MAXIMO) {
            return Optional.of("A mensagem tem %d caracteres; o limite é %d.".formatted(texto.length(), TAMANHO_MAXIMO));
        }
        if (LINK.matcher(texto).find() || EMAIL.matcher(texto).find()) {
            return Optional.of("Link e e-mail não vão para o chat da sala.");
        }
        if (TELEFONE.matcher(texto).find() || ARROBA.matcher(texto).find()
                || (REDE.matcher(texto).find() && texto.matches("(?s).*\\d.*|.*@.*"))) {
            return Optional.of("Telefone e perfil de rede social não vão para o chat da sala: ele é aberto a todo o curso.");
        }
        if (ofensivo(texto)) {
            return Optional.of("Essa mensagem tem palavra que não cabe na sala. Reescreva, por favor.");
        }
        return Optional.empty();
    }

    static boolean ofensivo(String texto) {
        var normal = normalizar(texto);
        for (var palavra : normal.split("[^a-z]+")) {
            if (!palavra.isEmpty() && (PALAVRAS.contains(palavra) || PALAVRAS_SEM_REPETICAO.contains(semRepeticao(palavra)))) {
                return true;
            }
        }
        var junto = normal.replaceAll("[^a-z]", "");
        var juntoSemRepeticao = semRepeticao(junto);
        return TRECHOS.stream().anyMatch(t -> junto.contains(t) || juntoSemRepeticao.contains(semRepeticao(t)));
    }

    /** Minúsculo, sem acento e com os disfarces numéricos desfeitos. */
    static String normalizar(String texto) {
        var semAcento = Normalizer.normalize(texto.toLowerCase(), Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        var sb = new StringBuilder(semAcento.length());
        for (var c : semAcento.toCharArray()) {
            sb.append(switch (c) {
                case '0' -> 'o';
                case '1', '!' -> 'i';
                case '3' -> 'e';
                case '4', '@' -> 'a';
                case '5', '$' -> 's';
                case '7' -> 't';
                default -> c;
            });
        }
        return sb.toString();
    }

    /** "poooorra" → "pora", "porra" → "pora": compara as duas formas. */
    private static String semRepeticao(String palavra) {
        return palavra.replaceAll("(.)\\1+", "$1");
    }
}
