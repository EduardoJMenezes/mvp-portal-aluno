package br.com.plataforma.questoes;

import java.util.List;

/**
 * As letras possíveis. O banco cobra o mesmo com um CHECK. A questão de múltipla escolha tem de A a
 * D, e a E quando a prova pede cinco — ver {@link Questao#completa()}. A F e a G só existem como
 * posição do 6º e do 7º item de uma somatória ({@link Somatoria}) ou de um verdadeiro ou falso
 * ({@link VerdadeiroFalso}).
 */
public enum Letra {
    A,
    B,
    C,
    D,
    E,
    F,
    G;

    /** As que uma questão de múltipla escolha pode ter. */
    public static final List<Letra> DE_MULTIPLA_ESCOLHA = List.of(A, B, C, D, E);
}
