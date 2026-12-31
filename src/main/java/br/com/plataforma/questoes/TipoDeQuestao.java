package br.com.plataforma.questoes;

/**
 * Como a questão se responde. Ninguém escolhe o tipo num campo: quem diz é o gabarito — "C" é a
 * letra da múltipla escolha, "15" a soma de uma somatória e "FVVFF" a sequência de um verdadeiro
 * ou falso. A questão nasce de um tipo e não muda.
 */
public enum TipoDeQuestao {
    MULTIPLA_ESCOLHA,
    SOMATORIA,
    VERDADEIRO_FALSO;

    public static TipoDeQuestao doGabarito(String gabarito) {
        return Somatoria.eNumero(gabarito) ? SOMATORIA
                : VerdadeiroFalso.eSequencia(gabarito) ? VERDADEIRO_FALSO : MULTIPLA_ESCOLHA;
    }
}
