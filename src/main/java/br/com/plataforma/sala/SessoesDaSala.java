package br.com.plataforma.sala;

import br.com.plataforma.comum.RegraDeNegocio;
import br.com.plataforma.comum.Relogio;
import br.com.plataforma.gamificacao.CalculoDaOfensiva;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * As sessões de estudo da sala, como um Pomodoro: tempo, objetivo e lugar. Decidido com o Eduardo
 * em 12 e 13/12/2026.
 *
 * <ul>
 *   <li>O cronômetro é do servidor e corre pelo relógio. Trocar de aba para pesquisar, ir ao
 *       WhatsApp, o celular congelar a página em segundo plano: nada disso para a sessão.
 *   <li>Conta do começo até o último sinal do aluno, limitado ao fim previsto. Quem some e volta
 *       tem o buraco contado; quem some de vez conta até o último sinal.
 *   <li>Só desistir encerra antes, e o que ele já estudou conta.
 * </ul>
 *
 * <p>Ninguém precisa fechar a sessão: ela se fecha sozinha na primeira leitura depois do fim
 * (concluída, se ele estava lá no fim; caída, se sumiu e não voltou até {@link #ESPERA_DA_VOLTA}).
 */
@Component
public class SessoesDaSala {

    public static final int LUGARES = 24;
    public static final int MINUTOS_MINIMOS = 10;
    public static final int MINUTOS_MAXIMOS = 180;
    public static final int TAMANHO_DO_OBJETIVO = 60;
    static final int TAMANHO_DO_RANKING = 10;

    /** Sumiu antes do fim e não voltou até aqui depois do fim: a sessão caiu. */
    static final Duration ESPERA_DA_VOLTA = Duration.ofHours(12);

    public enum Desfecho { CONCLUIDA, DESISTIU, CAIU }

    private final JdbcTemplate jdbc;

    public SessoesDaSala(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** A sessão aberta do aluno, como o portal a mostra. */
    public record Sessao(int id, String objetivo, int lugar, int minutos, Instant comecouEm, Instant fimPrevisto) {}

    /** O que conta de uma sessão: do começo até o último sinal, sem passar do fim previsto. */
    private static final String FIM_QUE_CONTA =
            "COALESCE(s.terminou_em, LEAST(s.ultimo_sinal, s.fim_previsto))";

    // --- a sessão ----------------------------------------------------------------------------

    public Sessao comecar(int usuario, int minutos, String objetivo, int lugar, Instant agora) {
        if (minutos < MINUTOS_MINIMOS || minutos > MINUTOS_MAXIMOS) {
            throw new RegraDeNegocio("Escolha de %d a %d minutos.".formatted(MINUTOS_MINIMOS, MINUTOS_MAXIMOS));
        }
        if (lugar < 1 || lugar > LUGARES) {
            throw new RegraDeNegocio("A sala tem os lugares 1 a %d.".formatted(LUGARES));
        }
        var limpo = limparObjetivo(objetivo);
        fecharAberta(usuario, agora);
        var fim = agora.plus(Duration.ofMinutes(minutos));
        var id = jdbc.queryForObject("""
                INSERT INTO sala_sessoes (usuario_id, objetivo, lugar, minutos, comecou_em, fim_previsto, ultimo_sinal)
                VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id""", Integer.class,
                usuario, limpo, lugar, minutos, Timestamp.from(agora), Timestamp.from(fim), Timestamp.from(agora));
        return new Sessao(id, limpo, lugar, minutos, agora, fim);
    }

    /** O objetivo aparece no balão para o curso todo: passa pelo mesmo filtro do chat. */
    static String limparObjetivo(String objetivo) {
        var limpo = objetivo == null ? "" : objetivo.replaceAll("\\p{Cntrl}", " ").replaceAll("\\s+", " ").strip();
        if (limpo.isEmpty()) {
            throw new RegraDeNegocio("Diga o objetivo da sessão, por exemplo \"Estudar estequiometria\".");
        }
        if (limpo.length() > TAMANHO_DO_OBJETIVO) {
            throw new RegraDeNegocio("O objetivo tem %d caracteres; o limite é %d.".formatted(limpo.length(), TAMANHO_DO_OBJETIVO));
        }
        if (Moderacao.recusar(limpo).isPresent()) {
            throw new RegraDeNegocio("O objetivo aparece para a sala toda: sem link, telefone, @ de rede social ou palavrão.");
        }
        return limpo;
    }

    /**
     * O sinal de vida de quem está na sala. Devolve a sessão aberta, depois de fechar a que já
     * passou do fim.
     */
    public Optional<Sessao> sinal(int usuario, Instant agora) {
        jdbc.update("UPDATE sala_sessoes SET ultimo_sinal = GREATEST(ultimo_sinal, ?) WHERE usuario_id = ? AND terminou_em IS NULL",
                Timestamp.from(agora), usuario);
        fecharVencida(usuario, agora);
        return aberta(usuario);
    }

    public Optional<Sessao> aberta(int usuario) {
        return jdbc.query("""
                SELECT id, objetivo, lugar, minutos, comecou_em, fim_previsto FROM sala_sessoes
                 WHERE usuario_id = ? AND terminou_em IS NULL""",
                (rs, i) -> lerSessao(rs), usuario).stream().findFirst();
    }

    /** Desistir: o que ele estudou até aqui conta. */
    public boolean desistir(int usuario, Instant agora) {
        fecharVencida(usuario, agora);
        return jdbc.update("""
                UPDATE sala_sessoes SET terminou_em = GREATEST(comecou_em, LEAST(?, fim_previsto)), desfecho = 'DESISTIU'
                 WHERE usuario_id = ? AND terminou_em IS NULL""", Timestamp.from(agora), usuario) > 0;
    }

    void trocarLugar(int sessao, int lugar) {
        jdbc.update("UPDATE sala_sessoes SET lugar = ? WHERE id = ?", lugar, sessao);
    }

    /** Começar outra fecha a aberta pela mesma conta: até o último sinal, sem passar do fim. */
    private void fecharAberta(int usuario, Instant agora) {
        fecharVencida(usuario, agora);
        jdbc.update("""
                UPDATE sala_sessoes SET terminou_em = LEAST(GREATEST(ultimo_sinal, LEAST(?, fim_previsto)), fim_previsto),
                                        desfecho = 'DESISTIU'
                 WHERE usuario_id = ? AND terminou_em IS NULL""", Timestamp.from(agora), usuario);
    }

    /** A que passou do fim: concluída, se ele estava lá no fim (ou voltou depois). */
    private void fecharVencida(int usuario, Instant agora) {
        jdbc.update("""
                UPDATE sala_sessoes SET terminou_em = fim_previsto, desfecho = 'CONCLUIDA'
                 WHERE usuario_id = ? AND terminou_em IS NULL AND fim_previsto <= ? AND ultimo_sinal >= fim_previsto""",
                usuario, Timestamp.from(agora));
    }

    /** As que sumiram antes do fim e não voltaram a tempo: caídas, contadas até o último sinal. */
    public void fecharCaidas(Instant agora) {
        jdbc.update("""
                UPDATE sala_sessoes SET terminou_em = ultimo_sinal, desfecho = 'CAIU'
                 WHERE terminou_em IS NULL AND ultimo_sinal < fim_previsto AND fim_previsto < ?""",
                Timestamp.from(agora.minus(ESPERA_DA_VOLTA)));
    }

    private static Sessao lerSessao(ResultSet rs) throws SQLException {
        return new Sessao(rs.getInt(1), rs.getString(2), rs.getInt(3), rs.getInt(4),
                rs.getTimestamp(5).toInstant(), rs.getTimestamp(6).toInstant());
    }

    // --- o tempo estudado e o ranking --------------------------------------------------------

    public enum Periodo { SEMANA, GERAL }

    /** Segunda-feira 0h de Brasília da semana de {@code agora}: a mesma semana da ofensiva. */
    static Instant comecoDaSemana(Instant agora) {
        return CalculoDaOfensiva.semanaDe(agora).atStartOfDay(Relogio.BRASILIA).toInstant();
    }

    /** Os segundos estudados por aluno, na semana ou desde sempre. */
    public Map<Integer, Long> segundos(Periodo periodo, List<Integer> usuarios, Instant agora) {
        return segundos(periodo == Periodo.SEMANA ? comecoDaSemana(agora) : Instant.EPOCH, agora, usuarios);
    }

    /** Os segundos estudados por aluno entre {@code desde} e {@code agora} (o que passa da borda é cortado). */
    private Map<Integer, Long> segundos(Instant desde, Instant agora, List<Integer> usuarios) {
        var mapa = new HashMap<Integer, Long>();
        var filtro = usuarios == null ? "" : " AND s.usuario_id = ANY (?::int[])";
        var sql = """
                SELECT s.usuario_id,
                       SUM(GREATEST(0, EXTRACT(EPOCH FROM (LEAST(%1$s, ?) - GREATEST(s.comecou_em, ?)))))::bigint
                  FROM sala_sessoes s JOIN users u ON u.id = s.usuario_id AND u.papel = 'ALUNO'
                 WHERE %1$s > ? AND s.comecou_em < ?%2$s
                 GROUP BY s.usuario_id""".formatted(FIM_QUE_CONTA, filtro);
        var ate = Timestamp.from(agora);
        var de = Timestamp.from(desde);
        if (usuarios == null) {
            jdbc.query(sql, rs -> {
                mapa.put(rs.getInt(1), rs.getLong(2));
            }, ate, de, de, ate);
        } else if (!usuarios.isEmpty()) {
            var ids = "{" + String.join(",", usuarios.stream().map(String::valueOf).toList()) + "}";
            jdbc.query(sql, rs -> {
                mapa.put(rs.getInt(1), rs.getLong(2));
            }, ate, de, de, ate, ids);
        }
        return mapa;
    }

    public record NoRanking(int posicao, int usuarioId, String nome, long segundos, boolean voce) {}

    /** O ranking: o top 10 e, para quem está fora dele, só a própria linha. */
    public record Ranking(Periodo periodo, Instant desde, List<NoRanking> top, NoRanking voce, Evolucao evolucao) {}

    /**
     * O aluno contra ele mesmo, só na semana: o que já estudou nesta e o total da passada. A comparação
     * é com a própria semana, nunca com os outros, e serve a quem está fora do top 10 também.
     */
    public record Evolucao(long estaSemana, long semanaPassada) {}

    public Ranking ranking(Periodo periodo, Integer eu, Instant agora) {
        fecharCaidas(agora);
        var segundos = segundos(periodo, null, agora);
        var nomes = new HashMap<Integer, String>();
        if (!segundos.isEmpty()) {
            var ids = "{" + String.join(",", segundos.keySet().stream().map(String::valueOf).toList()) + "}";
            jdbc.query("SELECT id, nome FROM users WHERE id = ANY (?::int[])", rs -> {
                nomes.put(rs.getInt(1), rs.getString(2));
            }, ids);
        }
        // Menos de um minuto não entra: o ranking é de quem estudou.
        var ordenados = segundos.entrySet().stream().filter(e -> e.getValue() >= 60)
                .sorted(Map.Entry.<Integer, Long>comparingByValue().reversed()
                        .thenComparing(e -> nomes.getOrDefault(e.getKey(), "")))
                .toList();
        var todos = new java.util.ArrayList<NoRanking>();
        int posicao = 0;
        long anterior = -1;
        for (int i = 0; i < ordenados.size(); i++) {
            var e = ordenados.get(i);
            // Empate no minuto divide a posição (1, 2, 2, 4), como na ofensiva.
            var minutos = e.getValue() / 60;
            if (minutos != anterior) {
                posicao = i + 1;
                anterior = minutos;
            }
            todos.add(new NoRanking(posicao, e.getKey(), SalaServico.nomeCurto(nomes.get(e.getKey())), e.getValue(),
                    eu != null && e.getKey() == eu.intValue()));
        }
        var top = todos.stream().filter(n -> n.posicao() <= TAMANHO_DO_RANKING).toList();
        var voce = eu == null ? null : todos.stream().filter(NoRanking::voce).findFirst().orElse(null);
        Evolucao evolucao = null;
        if (periodo == Periodo.SEMANA && eu != null) {
            var segunda = comecoDaSemana(agora);
            var passada = segundos(segunda.minus(java.time.Duration.ofDays(7)), segunda, List.of(eu)).getOrDefault(eu, 0L);
            evolucao = new Evolucao(segundos.getOrDefault(eu, 0L), passada);
        }
        return new Ranking(periodo, periodo == Periodo.SEMANA ? comecoDaSemana(agora) : null, top, voce, evolucao);
    }
}
