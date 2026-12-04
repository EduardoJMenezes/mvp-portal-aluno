package br.com.plataforma.sala;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/** O filtro do chat: recusa o que não cabe numa sala de adolescentes e deixa a química passar. */
class ModeracaoTest {

    @ParameterizedTest
    @ValueSource(strings = {"que porra é essa", "P0RR4 de lista", "poooorra", "vai tomar no cu", "c@r@lho",
            "seu arrombado", "filho da puta", "vtnc", "que merdaaa", "puta que pariu"})
    void palavraoNaoPassa(String texto) {
        assertThat(Moderacao.recusar(texto)).hasValueSatisfying(m -> assertThat(m).contains("Reescreva"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"olha https://site.com", "entra em www.qualquer.com.br", "meu email ana@gmail.com",
            "me chama 11 98765-4321", "segue lá @ana.quimica", "chama no zap 11987654321", "discord.gg/abc"})
    void linkEContatoNaoPassam(String texto) {
        assertThat(Moderacao.recusar(texto)).isPresent();
    }

    @ParameterizedTest
    @ValueSource(strings = {"Alguém entendeu a questão 12 do K02?", "6,02 x 10^23 é o número de Avogadro",
            "H2SO4 + 2 NaOH → Na2SO4 + 2 H2O", "a reação é exotérmica, ΔH < 0", "vamos computar o mol",
            "partiu terminar a lista!", "Rutherford bombardeou ouro com partículas alfa", "disputa boa hoje",
            "o cálculo da computação", "tô na aula 3 de 5"})
    void quimicaEConversaPassam(String texto) {
        assertThat(Moderacao.recusar(texto)).isEmpty();
    }

    @Test
    void vazioELongoDemais() {
        assertThat(Moderacao.recusar("   ")).isPresent();
        assertThat(Moderacao.recusar("a".repeat(281))).hasValueSatisfying(m -> assertThat(m).contains("281"));
    }
}
