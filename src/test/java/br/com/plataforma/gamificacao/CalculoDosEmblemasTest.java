package br.com.plataforma.gamificacao;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import br.com.plataforma.comum.RegraDeNegocio;
import br.com.plataforma.gamificacao.CalculoDosEmblemas.Capitulo;
import br.com.plataforma.gamificacao.CalculoDosEmblemas.Linha;
import br.com.plataforma.gamificacao.CatalogoDeEmblemas.Nivel;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** As regras dos emblemas e do guarda-roupa, sem banco. */
class CalculoDosEmblemasTest {

    private static final Instant ANTES = Instant.parse("2027-01-10T12:00:00Z");
    private static final Instant PRAZO = Instant.parse("2027-01-25T03:00:00Z");
    private static final Instant NO_PRAZO = Instant.parse("2027-01-20T12:00:00Z");
    private static final Instant ATRASADO = Instant.parse("2027-02-01T12:00:00Z");

    /** Uma aula (id base) e cinco questões (base+1 a base+5). */
    private static Capitulo capitulo(int modulo, String nome, Instant prazo) {
        var linhas = new java.util.ArrayList<Linha>();
        linhas.add(new Linha(modulo * 10, false, ANTES));
        for (int i = 1; i <= 5; i++) {
            linhas.add(new Linha(modulo * 10 + i, true, ANTES));
        }
        return new Capitulo(modulo, nome, linhas, prazo);
    }

    private static Map<Integer, Instant> fez(int modulo, Instant quando) {
        var m = new HashMap<Integer, Instant>();
        for (int i = 0; i <= 5; i++) {
            m.put(modulo * 10 + i, quando);
        }
        return m;
    }

    private static Map<Integer, Boolean> acertou(int modulo, int quantas) {
        var m = new HashMap<Integer, Boolean>();
        for (int i = 1; i <= 5; i++) {
            m.put(modulo * 10 + i, i <= quantas);
        }
        return m;
    }

    private static Map<String, Nivel> emblemas(List<Capitulo> caps, Map<Integer, Instant> feitas,
            Map<Integer, Boolean> acertos) {
        return CalculoDosEmblemas.calcular(caps, feitas, acertos, 0, 0).emblemas();
    }

    @Test
    void osTresNiveisDoCapitulo() {
        var k01 = List.of(capitulo(1, "K01 - O átomo", PRAZO));
        assertThat(emblemas(k01, fez(1, ATRASADO), acertou(1, 5))).containsEntry("CAP-1", Nivel.BRONZE);
        assertThat(emblemas(k01, fez(1, NO_PRAZO), acertou(1, 3))).containsEntry("CAP-1", Nivel.PRATA);
        // 80% de 5 questões: 4 certas.
        assertThat(emblemas(k01, fez(1, NO_PRAZO), acertou(1, 4))).containsEntry("CAP-1", Nivel.OURO);
    }

    @Test
    void capituloAbertoNaoDaEmblemaMasMostraOCaminho() {
        var feitas = fez(1, NO_PRAZO);
        feitas.remove(15);
        var r = CalculoDosEmblemas.calcular(List.of(capitulo(1, "K01 - O átomo", PRAZO)), feitas, Map.of(), 0, 0);
        assertThat(r.emblemas()).doesNotContainKey("CAP-1");
        assertThat(r.capitulos().getFirst().feitas()).isEqualTo(5);
        assertThat(r.capitulos().getFirst().total()).isEqualTo(6);
    }

    @Test
    void foraDaAgendaFecharJaEhPrata() {
        assertThat(emblemas(List.of(capitulo(1, "K01 - O átomo", null)), fez(1, ATRASADO), acertou(1, 2)))
                .containsEntry("CAP-1", Nivel.PRATA);
    }

    @Test
    void linhaPostaDepoisDoPrazoNaoTiraAPrata() {
        var c = capitulo(1, "K01 - O átomo", PRAZO);
        var linhas = new java.util.ArrayList<>(c.linhas());
        linhas.add(new Linha(99, false, ATRASADO));
        var feitas = fez(1, NO_PRAZO);
        feitas.put(99, ATRASADO.plusSeconds(60));
        assertThat(emblemas(List.of(new Capitulo(1, c.nome(), linhas, PRAZO)), feitas, acertou(1, 0)))
                .containsEntry("CAP-1", Nivel.PRATA);
    }

    @Test
    void aCamadaPedeTodosOsCapitulosEValeOMaisFraco() {
        var caps = new java.util.ArrayList<Capitulo>();
        var feitas = new HashMap<Integer, Instant>();
        var acertos = new HashMap<Integer, Boolean>();
        for (int k = 1; k <= 5; k++) {
            caps.add(capitulo(k, "K0%d - capítulo".formatted(k), PRAZO));
            feitas.putAll(fez(k, NO_PRAZO));
            acertos.putAll(acertou(k, 5));
        }
        acertos.putAll(acertou(3, 1)); // o K03 fica em prata
        assertThat(emblemas(caps, feitas, acertos)).containsEntry("CAMADA-K", Nivel.PRATA);

        // Com quatro dos cinco, ainda não.
        assertThat(emblemas(caps.subList(0, 4), feitas, acertos)).doesNotContainKey("CAMADA-K");
    }

    @Test
    void osMarcosDaOfensiva() {
        var r = CalculoDosEmblemas.calcular(List.of(), Map.of(), Map.of(), 9, 8);
        assertThat(r.emblemas()).containsKeys("OFENSIVA-1", "OFENSIVA-4", "OFENSIVA-8").doesNotContainKey("OFENSIVA-16");
    }

    @Test
    void oCodigoDoCapituloSaiDoNome() {
        assertThat(CatalogoDeEmblemas.codigoDoCapitulo("K01 - O átomo")).contains("K01");
        assertThat(CatalogoDeEmblemas.codigoDoCapitulo("n03 Propriedades")).contains("N03");
        assertThat(CatalogoDeEmblemas.codigoDoCapitulo("Revisão geral")).isEmpty();
        assertThat(CatalogoDeEmblemas.camadaDo("Q01 - Revisão")).isEmpty();
    }

    // --- guarda-roupa --------------------------------------------------------------------------

    private static GuardaRoupa.Visual vestido(String roupa, String cabeca) {
        return new GuardaRoupa.Visual("p2", "cacheado", "preto", "verde", roupa, null, cabeca, "livro",
                null, null, null, null, null, null, null, null);
    }

    private static GuardaRoupa.Visual comRosto(String olhos, String batom, String barba) {
        return new GuardaRoupa.Visual("p2", "longo", "preto", "verde", "camiseta", null, null, "livro",
                olhos, "verde", "fina", "cheia", batom, barba, "sardas", "argola");
    }

    @Test
    void oRostoELivreDesdeOPrimeiroDiaESoAceitaOQueExiste() {
        GuardaRoupa.validar(comRosto("cilios", "rosa", null), 0, 0);
        GuardaRoupa.validar(comRosto("serenos", null, "cheia"), 0, 0);
        assertThatThrownBy(() -> GuardaRoupa.validar(comRosto("laser", null, null), 0, 0))
                .isInstanceOf(RegraDeNegocio.class).hasMessageContaining("olhos").hasMessageContaining("cilios");
        assertThatThrownBy(() -> GuardaRoupa.validar(comRosto(null, "", null), 0, 0))
                .isInstanceOf(RegraDeNegocio.class).hasMessageContaining("batom");
    }

    @Test
    void cadaSemanaCumpridaLiberaUmaPeca() {
        GuardaRoupa.validar(vestido("camiseta", null), 0, 0);
        GuardaRoupa.validar(vestido("jaleco", null), 1, 0);
        assertThatThrownBy(() -> GuardaRoupa.validar(vestido("jaleco", null), 0, 0))
                .isInstanceOf(RegraDeNegocio.class).hasMessageContaining("Jaleco");
        assertThatThrownBy(() -> GuardaRoupa.validar(vestido("jaleco", "livro"), 5, 0))
                .hasMessageContaining("não é peça de cabeca");
    }

    @Test
    void asEdicoesVeteranoEChama() {
        // Veterano: 12 semanas cumpridas depois da peça. Jaleco é da semana 1: 13.
        assertThatThrownBy(() -> GuardaRoupa.validar(vestido("jaleco:veterano", null), 12, 0))
                .hasMessageContaining("edição veterano");
        GuardaRoupa.validar(vestido("jaleco:veterano", null), 13, 0);
        // Chama: recorde de 6 seguidas (ou a semana da peça, se maior).
        GuardaRoupa.validar(vestido("jaleco:chama", null), 6, 6);
        assertThatThrownBy(() -> GuardaRoupa.validar(vestido("jaleco:chama", "gorro"), 9, 5))
                .hasMessageContaining("edição chama");
        assertThatThrownBy(() -> GuardaRoupa.validar(vestido("jaleco:dourado", null), 40, 40))
                .hasMessageContaining("padrao, veterano ou chama");
    }
}
