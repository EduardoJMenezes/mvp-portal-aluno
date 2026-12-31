package br.com.plataforma.questoes;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

/**
 * A questão de verdadeiro ou falso: o aluno julga todos os itens, e a resposta é a sequência deles
 * ("FVVFF").
 *
 * <p>Por dentro, o item é uma alternativa como as outras, e a letra é só a posição dele (A = 1º,
 * B = 2º…). Para fora — portal e MCP — ele aparece pelo número: "1", "2", "3".
 */
public final class VerdadeiroFalso {

    public static final int MINIMO_DE_ITENS = 2;

    private VerdadeiroFalso() {}

    /** Só os V e os F, na ordem: "f, v - v" vira "FVV". */
    public static String escrita(String texto) {
        return texto == null ? "" : texto.toUpperCase(Locale.ROOT).replaceAll("[\\s,;()\\-–]", "");
    }

    /** O texto é uma sequência de V e F? Um "F" sozinho não é: falta item. */
    public static boolean eSequencia(String texto) {
        return escrita(texto).matches("[VF]{2,}");
    }

    public static String rotulo(Letra item) {
        return String.valueOf(item.ordinal() + 1);
    }

    static Optional<Letra> item(String rotulo) {
        return Arrays.stream(Letra.values()).filter(l -> rotulo != null && rotulo(l).equals(rotulo.strip())).findFirst();
    }

    /** Os itens em que duas sequências discordam: os que o aluno julgou errado. */
    public static List<Letra> diferentes(String marcada, String gabarito) {
        var saida = new ArrayList<Letra>();
        for (int n = 0; n < Math.min(marcada.length(), gabarito.length()); n++) {
            if (marcada.charAt(n) != gabarito.charAt(n)) {
                saida.add(Letra.values()[n]);
            }
        }
        return saida;
    }
}
