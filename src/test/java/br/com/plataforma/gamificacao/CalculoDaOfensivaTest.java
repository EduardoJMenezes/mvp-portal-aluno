package br.com.plataforma.gamificacao;

import static org.assertj.core.api.Assertions.assertThat;

import br.com.plataforma.comum.Relogio;
import br.com.plataforma.gamificacao.CalculoDaOfensiva.ItemDaMeta;
import br.com.plataforma.gamificacao.CalculoDaOfensiva.Periodo;
import br.com.plataforma.gamificacao.CalculoDaOfensiva.Situacao;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** As regras da ofensiva semanal, sem banco. Segunda 18/01/2027 é o início do Extensivo. */
class CalculoDaOfensivaTest {

    private static final LocalDate S1 = LocalDate.of(2027, 1, 18);

    private static Instant em(LocalDate dia, int hora) {
        return LocalDateTime.of(dia, java.time.LocalTime.of(hora, 0)).atZone(Relogio.BRASILIA).toInstant();
    }

    private static Instant semana(int n, int diaDaSemana) {
        return em(S1.plusWeeks(n - 1).plusDays(diaDaSemana), 10);
    }

    /** Uma aula (id base) e uma questão (id base+1), postas antes do período. */
    private static Periodo periodo(int modulo, int primeira, int ultima) {
        var antes = semana(1, 0).minusSeconds(86_400);
        return new Periodo(modulo, "K0" + modulo, semana(primeira, 0), ultima == primeira ? null : semana(ultima, 2),
                List.of(new ItemDaMeta(modulo * 10, false, antes), new ItemDaMeta(modulo * 10 + 1, true, antes)));
    }

    private static Map<Integer, Instant> fez(int modulo, Instant quando) {
        var m = new HashMap<Integer, Instant>();
        m.put(modulo * 10, quando);
        m.put(modulo * 10 + 1, quando);
        return m;
    }

    @Test
    void semanasCumpridasEmSequenciaFormamAOfensiva() {
        var feitos = new HashMap<Integer, Instant>();
        feitos.putAll(fez(1, semana(1, 3)));
        feitos.putAll(fez(2, semana(2, 6)));
        var r = CalculoDaOfensiva.calcular(List.of(periodo(1, 1, 1), periodo(2, 2, 2)), feitos, semana(1, 0),
                semana(3, 1));

        assertThat(r.atual()).isEqualTo(2);
        assertThat(r.recorde()).isEqualTo(2);
        // A semana 3 não tem nada na agenda: não conta nem quebra.
        assertThat(r.semanas()).extracting(CalculoDaOfensiva.Semana::situacao)
                .containsExactly(Situacao.CUMPRIDA, Situacao.CUMPRIDA, Situacao.SEM_META);
    }

    @Test
    void terminarDepoisDoDomingoPerdeASemanaEZeraASequencia() {
        var feitos = new HashMap<Integer, Instant>();
        feitos.putAll(fez(1, semana(1, 2)));
        feitos.putAll(fez(2, semana(3, 3))); // o K02 era da semana 2; quinta já passou do reparo
        feitos.putAll(fez(3, semana(3, 2)));
        var r = CalculoDaOfensiva.calcular(List.of(periodo(1, 1, 1), periodo(2, 2, 2), periodo(3, 3, 3)), feitos,
                semana(1, 0), semana(3, 4));

        assertThat(r.atual()).isEqualTo(1);
        assertThat(r.recorde()).isEqualTo(1);
        assertThat(r.cumpridas()).isEqualTo(2);
    }

    @Test
    void naJanelaDoReparoASemanaNaoCumpridaNaoQuebraASequencia() {
        // O K02 era da semana 2 e nada foi feito; é terça da semana 3: ainda dá para recuperar.
        var r = CalculoDaOfensiva.calcular(List.of(periodo(1, 1, 1), periodo(2, 2, 2)), fez(1, semana(1, 2)),
                semana(1, 0), semana(3, 1));

        assertThat(r.atual()).isEqualTo(1);
        assertThat(r.semanas()).extracting(CalculoDaOfensiva.Semana::situacao)
                .containsExactly(Situacao.CUMPRIDA, Situacao.REPARAVEL, Situacao.SEM_META);
        // O K02 aparece na meta desta semana, com o prazo do reparo: a meia-noite de quinta.
        var k02 = r.daSemana().getFirst();
        assertThat(k02.situacao()).isEqualTo(Situacao.REPARAVEL);
        assertThat(k02.prazoDoReparo()).isEqualTo(em(S1.plusWeeks(2).plusDays(3), 0));
    }

    @Test
    void terminarAteQuartaRecuperaASemana() {
        var feitos = new HashMap<Integer, Instant>(fez(1, semana(1, 2)));
        feitos.putAll(fez(2, semana(3, 2))); // quarta, 10h: dentro do reparo
        var r = CalculoDaOfensiva.calcular(List.of(periodo(1, 1, 1), periodo(2, 2, 2)), feitos, semana(1, 0),
                semana(3, 4));

        assertThat(r.atual()).isEqualTo(2);
        assertThat(r.recorde()).isEqualTo(2);
        assertThat(r.semanas().get(1).situacao()).isEqualTo(Situacao.CUMPRIDA);
        // Recuperada, ela sai da meta desta semana.
        assertThat(r.daSemana()).isEmpty();
    }

    @Test
    void reparadaSabeQueFoiRecuperadaECumpridaNoPrazoNao() {
        var naHora = CalculoDaOfensiva.andamento(periodo(1, 1, 1), fez(1, semana(1, 2))::get, semana(2, 1));
        var depois = CalculoDaOfensiva.andamento(periodo(1, 1, 1), fez(1, semana(2, 1))::get, semana(2, 4));
        assertThat(naHora.reparada()).isFalse();
        assertThat(depois.situacao()).isEqualTo(Situacao.CUMPRIDA);
        assertThat(depois.reparada()).isTrue();
    }

    @Test
    void passouAQuartaASemanaEPerdida() {
        var r = CalculoDaOfensiva.calcular(List.of(periodo(1, 1, 1), periodo(2, 2, 2)), fez(1, semana(1, 2)),
                semana(1, 0), semana(3, 3));

        assertThat(r.atual()).isZero();
        assertThat(r.semanas().get(1).situacao()).isEqualTo(Situacao.PERDIDA);
        assertThat(r.daSemana()).isEmpty();
    }

    @Test
    void moduloEmDuasSemanasValeAsDuasParaQuemTerminouNaPrimeira() {
        var r = CalculoDaOfensiva.calcular(List.of(periodo(3, 1, 2)), fez(3, semana(1, 1)), semana(1, 0),
                semana(2, 3));

        assertThat(r.atual()).isEqualTo(2);
        assertThat(r.semanas()).extracting(CalculoDaOfensiva.Semana::situacao)
                .containsExactly(Situacao.CUMPRIDA, Situacao.CUMPRIDA);
    }

    @Test
    void moduloEmDuasSemanasDaAsDuasDePrazo() {
        // Na semana 1 ele ainda não terminou: a semana fica em andamento e não quebra nada.
        var naPrimeira = CalculoDaOfensiva.calcular(List.of(periodo(3, 1, 2)), Map.of(), semana(1, 0), semana(1, 6));
        assertThat(naPrimeira.semanas()).extracting(CalculoDaOfensiva.Semana::situacao)
                .containsExactly(Situacao.EM_ANDAMENTO);
        assertThat(naPrimeira.daSemana().getFirst().prazo()).isEqualTo(em(S1.plusWeeks(2), 0));

        // Terminou no domingo da segunda semana: ganha as duas.
        var r = CalculoDaOfensiva.calcular(List.of(periodo(3, 1, 2)), fez(3, semana(2, 6)), semana(1, 0),
                semana(3, 0));
        assertThat(r.atual()).isEqualTo(2);
    }

    @Test
    void semanaEmAndamentoNaoQuebraASequencia() {
        var feitos = new HashMap<Integer, Instant>(fez(1, semana(1, 2)));
        feitos.put(20, semana(2, 1)); // do K02 só a aula, por enquanto
        var r = CalculoDaOfensiva.calcular(List.of(periodo(1, 1, 1), periodo(2, 2, 2)), feitos, semana(1, 0),
                semana(2, 3));

        assertThat(r.atual()).isEqualTo(1);
        var k02 = r.daSemana().getFirst();
        assertThat(k02.situacao()).isEqualTo(Situacao.EM_ANDAMENTO);
        assertThat(k02.aulasFeitas()).isEqualTo(1);
        assertThat(k02.questoesFeitas()).isZero();
    }

    @Test
    void oQueVeioAntesDaMatriculaNaoEntra() {
        var r = CalculoDaOfensiva.calcular(List.of(periodo(1, 1, 1), periodo(2, 2, 2)), fez(2, semana(2, 3)),
                semana(2, 1), semana(2, 5));

        assertThat(r.atual()).isEqualTo(1);
        assertThat(r.semanas()).hasSize(1);
    }

    @Test
    void linhaPostaDepoisDoPrazoNaoMudaASemanaQueJaFechou() {
        var depois = semana(3, 0);
        var p = new Periodo(1, "K01", semana(1, 0), null, List.of(
                new ItemDaMeta(10, false, semana(1, 0).minusSeconds(3600)),
                new ItemDaMeta(11, true, depois)));
        var r = CalculoDaOfensiva.calcular(List.of(p), Map.of(10, semana(1, 2)), semana(1, 0), semana(3, 1));

        assertThat(r.atual()).isEqualTo(1);
    }

    @Test
    void periodoSemNadaQueConteNaoEntraNaConta() {
        var vazio = new Periodo(1, "K01", semana(1, 0), null, List.of());
        var r = CalculoDaOfensiva.calcular(List.of(vazio, periodo(2, 2, 2)), fez(2, semana(2, 1)), semana(1, 0),
                semana(2, 2));

        assertThat(r.atual()).isEqualTo(1);
        assertThat(r.semanas()).extracting(CalculoDaOfensiva.Semana::situacao).containsExactly(Situacao.CUMPRIDA);
    }

    @Test
    void nomeCurtoNoTop() {
        assertThat(OfensivaServico.nomeCurto("Ana Beatriz Souza")).isEqualTo("Ana S.");
        assertThat(OfensivaServico.nomeCurto("Rodrigo")).isEqualTo("Rodrigo");
    }
}
