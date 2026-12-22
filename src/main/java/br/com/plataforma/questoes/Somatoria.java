package br.com.plataforma.questoes;

import java.util.Arrays;
import java.util.List;
import java.util.Optional;

/**
 * A conta da questão de somatória: os itens valem 01, 02, 04, 08… e a resposta é a soma dos
 * corretos.
 *
 * <p>Por dentro, o item é uma alternativa como as outras, e a letra é só a posição dele (A = 01,
 * B = 02, C = 04…). Para fora — portal e MCP — ele sempre aparece pelo valor, e a soma, com dois
 * dígitos ("08", "15"), como na prova. Como cada valor é uma potência de dois, a soma diz sozinha
 * quais itens entraram nela.
 */
public final class Somatoria {

    /** Com menos de dois itens não há o que somar. */
    public static final int MINIMO_DE_ITENS = 2;

    private Somatoria() {}

    public static int valor(Letra item) {
        return 1 << item.ordinal();
    }

    public static String escrita(int soma) {
        return "%02d".formatted(soma);
    }

    /** O texto é um número? É o que separa a somatória ("15") da múltipla escolha ("C"). */
    public static boolean eNumero(String texto) {
        return texto != null && texto.strip().matches("\\d{1,3}");
    }

    /** O item de um rótulo: "01" ou "1" é o primeiro, "04" o terceiro. Vazio se não for um valor de item. */
    static Optional<Letra> item(String rotulo) {
        if (!eNumero(rotulo)) {
            return Optional.empty();
        }
        var valor = Integer.parseInt(rotulo.strip());
        return Arrays.stream(Letra.values()).filter(l -> valor(l) == valor).findFirst();
    }

    /** Os itens que entram numa soma: 11 é 01, 02 e 08. */
    public static List<Letra> itens(int soma) {
        return Arrays.stream(Letra.values()).filter(l -> (soma & valor(l)) != 0).toList();
    }
}
