package br.com.plataforma.contas;

/** O CPF: só os 11 dígitos no banco, conferido pelos dois verificadores. */
public final class Cpf {

    private Cpf() {}

    public static String digitos(String texto) {
        return texto == null ? "" : texto.replaceAll("\\D", "");
    }

    /** Recebe só dígitos. Barra o número digitado errado e as sequências de um algarismo só. */
    public static boolean valido(String cpf) {
        if (cpf.length() != 11 || cpf.chars().distinct().count() == 1) {
            return false;
        }
        for (var posicao = 9; posicao <= 10; posicao++) {
            var soma = 0;
            for (var i = 0; i < posicao; i++) {
                soma += (cpf.charAt(i) - '0') * (posicao + 1 - i);
            }
            if ((soma * 10) % 11 % 10 != cpf.charAt(posicao) - '0') {
                return false;
            }
        }
        return true;
    }
}
