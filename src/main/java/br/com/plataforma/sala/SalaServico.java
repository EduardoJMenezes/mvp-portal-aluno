package br.com.plataforma.sala;

import br.com.plataforma.comum.Identidade;
import br.com.plataforma.comum.MuitasTentativas;
import br.com.plataforma.comum.NaoAutorizado;
import br.com.plataforma.comum.NaoEncontrado;
import br.com.plataforma.comum.RegraDeNegocio;
import br.com.plataforma.gamificacao.ConquistasServico;
import br.com.plataforma.gamificacao.GuardaRoupa;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * A sala de estudo online: quem está estudando agora, o que está fazendo, e o chat com reações.
 *
 * <p>Decidido com o Eduardo em 02 e 03/12/2026: sala em pixel art, sem andar; cada aluno tem uma
 * mesa com o boneco dele e os emblemas que escolheu expor; o status sai sozinho da tela em que ele
 * está (assistindo aula, no capítulo, lendo, no simulado); chat com moderação e reações.
 *
 * <p>Uma sala só para o curso todo: é onde os alunos de turmas diferentes se encontram. Nada de
 * conteúdo de turma passa por aqui: o status diz "na aula do K02", não a aula.
 *
 * <p>Presença e o histórico recente moram em memória (como o {@code FiltroDaRepeticao}): isso só
 * vale com uma instância. O chat é gravado no banco e nada se apaga.
 *
 * <p>A moderação, em três camadas: o filtro antes de a mensagem existir ({@link Moderacao}), a
 * denúncia dos colegas (três escondem a mensagem até a equipe olhar) e a equipe, que remove
 * mensagem e silencia aluno.
 */
@Service
public class SalaServico {

    /** Sem notícia do aluno por este tempo, ele saiu da sala. */
    static final Duration PRESENCA = Duration.ofSeconds(75);
    static final Duration INTERVALO_ENTRE_MENSAGENS = Duration.ofSeconds(3);
    static final int MENSAGENS_POR_MINUTO = 8;
    static final int DENUNCIAS_PARA_ESCONDER = 3;
    static final int HISTORICO = 80;
    static final Duration VALIDADE_DO_BONECO = Duration.ofSeconds(60);

    /** As reações possíveis: o portal desenha cada uma. */
    public static final List<String> REACOES = List.of("joinha", "fogo", "risada", "ideia", "quimica", "coracao");

    public enum Atividade { AULA, CAPITULO, LEITURA, SIMULADO, SALA, NAVEGANDO }

    private final JdbcTemplate jdbc;
    private final ConquistasServico conquistas;

    private final Map<Integer, Presenca> presentes = new ConcurrentHashMap<>();
    private final Map<Integer, Deque<Instant>> envios = new ConcurrentHashMap<>();
    private final Map<Integer, BonecoGuardado> bonecos = new ConcurrentHashMap<>();
    private final Map<Long, String> rotulos = new ConcurrentHashMap<>();
    private volatile List<MensagemGuardada> historico;

    public SalaServico(JdbcTemplate jdbc, ConquistasServico conquistas) {
        this.jdbc = jdbc;
        this.conquistas = conquistas;
    }

    private record Presenca(int usuarioId, String nome, boolean equipe, Atividade atividade, String detalhe,
            boolean ausente, Instant visto, Instant entrou) {}

    private record BonecoGuardado(ConquistasServico.NaSala boneco, Instant em) {}

    private record MensagemGuardada(int id, int autorId, String autor, boolean equipe, String texto, Instant em,
            boolean oculta, Map<String, Set<Integer>> reacoes, Set<Integer> denunciantes) {}

    // --- o que a tela recebe -----------------------------------------------------------------

    public record NaMesa(int usuarioId, String nome, boolean equipe, Atividade atividade, String detalhe,
            boolean ausente, boolean voce, GuardaRoupa.Visual visual, List<ConquistasServico.NaVitrine> vitrine) {}

    public record Reacao(String codigo, int total, boolean minha) {}

    public record Mensagem(int id, int autorId, String autor, boolean equipe, String texto, Instant criadaEm,
            List<Reacao> reacoes, boolean minha, boolean denunciei, boolean oculta) {}

    /** {@code silenciadoAte}: nulo e {@code silenciado} verdadeiro é "até a equipe liberar". */
    public record Voce(boolean podeEscrever, boolean silenciado, Instant silenciadoAte, boolean equipe) {}

    public record Sala(List<NaMesa> presentes, List<Mensagem> mensagens, Voce voce, List<String> reacoes) {}

    /**
     * O retrato da sala para quem pergunta. {@code presente}: ele está na sala (a pergunta vale
     * de sinal de vida); falso para quem só espia, como a prévia do professor.
     */
    public Sala agora(Identidade ident, boolean presente, Atividade atividade, Integer moduloId, boolean ausente,
            Instant agora) {
        exigirAcesso(ident);
        var eu = ident.usuarioId();
        if (presente && !ident.emPrevia()) {
            var antes = presentes.get(eu);
            presentes.put(eu, new Presenca(eu, nomeCurto(ident.nome()), ident.eOperador(),
                    atividade == null ? Atividade.NAVEGANDO : atividade, rotulo(ident, moduloId),
                    ausente, agora, antes == null ? agora : antes.entrou()));
        } else if (!presente) {
            presentes.remove(eu);
        }
        presentes.values().removeIf(p -> Duration.between(p.visto(), agora).compareTo(PRESENCA) > 0);

        var ordenados = presentes.values().stream()
                .sorted(Comparator.comparing(Presenca::entrou).thenComparing(Presenca::usuarioId)).toList();
        var bonecos = bonecos(ordenados.stream().filter(p -> !p.equipe()).map(Presenca::usuarioId).toList(), agora);
        var mesas = ordenados.stream().map(p -> {
            var b = bonecos.get(p.usuarioId());
            return new NaMesa(p.usuarioId(), p.nome(), p.equipe(), p.atividade(), p.detalhe(), p.ausente(),
                    p.usuarioId() == eu, b == null ? null : b.visual(), b == null ? List.of() : b.vitrine());
        }).toList();

        var equipe = ident.eOperador();
        var mensagens = historico().stream()
                .filter(m -> equipe || !m.oculta())
                .map(m -> new Mensagem(m.id(), m.autorId(), m.autor(), m.equipe(), m.texto(), m.em(),
                        REACOES.stream().filter(r -> m.reacoes().containsKey(r))
                                .map(r -> new Reacao(r, m.reacoes().get(r).size(), m.reacoes().get(r).contains(eu)))
                                .toList(),
                        m.autorId() == eu, m.denunciantes().contains(eu), m.oculta()))
                .toList();
        return new Sala(mesas, mensagens, voce(ident, agora), REACOES);
    }

    public void sair(Identidade ident) {
        presentes.remove(ident.usuarioId());
    }

    private Voce voce(Identidade ident, Instant agora) {
        if (ident.emPrevia()) {
            return new Voce(false, false, null, false);
        }
        var silencio = silencio(ident.usuarioId(), agora);
        return new Voce(silencio == null, silencio != null, silencio == null ? null : silencio.ate(), ident.eOperador());
    }

    // --- o chat ------------------------------------------------------------------------------

    @Transactional
    public Mensagem escrever(Identidade ident, String texto, Instant agora) {
        exigirAcesso(ident);
        ident.exigirQueGrave("escrever no chat da sala");
        var silencio = silencio(ident.usuarioId(), agora);
        if (silencio != null) {
            throw new RegraDeNegocio(silencio.ate() == null
                    ? "A equipe pausou suas mensagens na sala. Você continua podendo estudar aqui."
                    : "A equipe pausou suas mensagens na sala até %s. Você continua podendo estudar aqui."
                            .formatted(java.time.format.DateTimeFormatter.ofPattern("dd/MM 'às' HH:mm")
                                    .withZone(br.com.plataforma.comum.Relogio.BRASILIA).format(silencio.ate())));
        }
        var limpo = texto == null ? "" : texto.strip().replaceAll("[\\p{Cntrl}&&[^\n]]", "").replaceAll("\n{3,}", "\n\n");
        Moderacao.recusar(limpo).ifPresent(motivo -> {
            throw new RegraDeNegocio(motivo);
        });
        if (!ident.eOperador()) {
            respeitarRitmo(ident.usuarioId(), agora);
        }
        var id = jdbc.queryForObject("INSERT INTO sala_mensagens (autor_id, texto, criado_em) VALUES (?, ?, ?) RETURNING id",
                Integer.class, ident.usuarioId(), limpo, Timestamp.from(agora));
        esquecerHistorico();
        return new Mensagem(id, ident.usuarioId(), nomeCurto(ident.nome()), ident.eOperador(), limpo, agora,
                List.of(), true, false, false);
    }

    /** Põe ou tira a reação (clicar de novo desfaz). */
    @Transactional
    public void reagir(Identidade ident, int mensagem, String reacao, Instant agora) {
        exigirAcesso(ident);
        ident.exigirQueGrave("reagir no chat da sala");
        if (!REACOES.contains(reacao)) {
            throw new RegraDeNegocio("Reação '%s' não existe. Reações: %s.".formatted(reacao, String.join(", ", REACOES)));
        }
        if (silencio(ident.usuarioId(), agora) != null) {
            throw new RegraDeNegocio("A equipe pausou sua participação no chat da sala.");
        }
        exigirMensagemVisivel(ident, mensagem);
        var tirou = jdbc.update("DELETE FROM sala_reacoes WHERE mensagem_id = ? AND usuario_id = ? AND reacao = ?",
                mensagem, ident.usuarioId(), reacao);
        if (tirou == 0) {
            jdbc.update("INSERT INTO sala_reacoes (mensagem_id, usuario_id, reacao, criado_em) VALUES (?, ?, ?, ?)",
                    mensagem, ident.usuarioId(), reacao, Timestamp.from(agora));
        }
        esquecerHistorico();
    }

    /** O colega denuncia; com três denúncias a mensagem some para os alunos até a equipe olhar. */
    @Transactional
    public void denunciar(Identidade ident, int mensagem, Instant agora) {
        exigirAcesso(ident);
        ident.exigirQueGrave("denunciar mensagem");
        var autor = exigirMensagemVisivel(ident, mensagem);
        if (autor == ident.usuarioId()) {
            throw new RegraDeNegocio("Essa mensagem é sua. Para tirá-la, peça à equipe.");
        }
        jdbc.update("""
                INSERT INTO sala_denuncias (mensagem_id, usuario_id, criado_em) VALUES (?, ?, ?)
                ON CONFLICT DO NOTHING""", mensagem, ident.usuarioId(), Timestamp.from(agora));
        var pendentes = jdbc.queryForObject(
                "SELECT count(*) FROM sala_denuncias WHERE mensagem_id = ? AND resolvida_em IS NULL", Integer.class, mensagem);
        if (ident.eOperador() || pendentes >= DENUNCIAS_PARA_ESCONDER) {
            jdbc.update("UPDATE sala_mensagens SET oculta_em = ? WHERE id = ? AND oculta_em IS NULL",
                    Timestamp.from(agora), mensagem);
        }
        esquecerHistorico();
    }

    // --- a equipe ----------------------------------------------------------------------------

    @Transactional
    public void remover(Identidade ident, int mensagem, Instant agora) {
        ident.exigirOperador();
        var mudou = jdbc.update("UPDATE sala_mensagens SET removido_em = ?, removido_por_id = ? WHERE id = ? AND removido_em IS NULL",
                Timestamp.from(agora), ident.usuarioId(), mensagem);
        if (mudou == 0) {
            throw new NaoEncontrado("Mensagem %d não existe ou já foi removida.".formatted(mensagem));
        }
        jdbc.update("UPDATE sala_denuncias SET resolvida_em = ? WHERE mensagem_id = ? AND resolvida_em IS NULL",
                Timestamp.from(agora), mensagem);
        esquecerHistorico();
    }

    /** A equipe olhou a mensagem escondida e ela pode voltar. */
    @Transactional
    public void devolver(Identidade ident, int mensagem, Instant agora) {
        ident.exigirOperador();
        jdbc.update("UPDATE sala_mensagens SET oculta_em = NULL WHERE id = ? AND removido_em IS NULL", mensagem);
        jdbc.update("UPDATE sala_denuncias SET resolvida_em = ? WHERE mensagem_id = ? AND resolvida_em IS NULL",
                Timestamp.from(agora), mensagem);
        esquecerHistorico();
    }

    /** {@code horas} nulo: até a equipe liberar. */
    @Transactional
    public void silenciar(Identidade ident, int usuario, Integer horas, String motivo, Instant agora) {
        ident.exigirOperador();
        var papel = jdbc.queryForList("SELECT papel FROM users WHERE id = ?", String.class, usuario);
        if (papel.isEmpty()) {
            throw new NaoEncontrado("Usuário %d não existe.".formatted(usuario));
        }
        if (!"ALUNO".equals(papel.getFirst())) {
            throw new RegraDeNegocio("Só aluno é silenciado na sala.");
        }
        if (horas != null && (horas < 1 || horas > 24 * 90)) {
            throw new RegraDeNegocio("Silenciar por 1 hora a 90 dias, ou até liberar.");
        }
        var ate = horas == null ? null : Timestamp.from(agora.plus(Duration.ofHours(horas)));
        var texto = motivo == null ? null : motivo.strip().substring(0, Math.min(200, motivo.strip().length()));
        jdbc.update("""
                INSERT INTO sala_silenciados (usuario_id, ate, motivo, por_id, criado_em) VALUES (?, ?, ?, ?, ?)
                ON CONFLICT (usuario_id) DO UPDATE SET ate = EXCLUDED.ate, motivo = EXCLUDED.motivo,
                                                       por_id = EXCLUDED.por_id, criado_em = EXCLUDED.criado_em""",
                usuario, ate, texto, ident.usuarioId(), Timestamp.from(agora));
    }

    @Transactional
    public void liberar(Identidade ident, int usuario) {
        ident.exigirOperador();
        jdbc.update("DELETE FROM sala_silenciados WHERE usuario_id = ?", usuario);
    }

    public record Denunciada(int mensagemId, int autorId, String autor, String texto, Instant criadaEm, int denuncias,
            boolean oculta) {}

    public record Silenciado(int usuarioId, String nome, Instant ate, String motivo, String por, Instant desde) {}

    public record PainelDaModeracao(List<Denunciada> denunciadas, List<Silenciado> silenciados, int presentes) {}

    /** A tela da equipe: o que foi denunciado e quem está silenciado. */
    @Transactional(readOnly = true)
    public PainelDaModeracao moderacao(Identidade ident, Instant agora) {
        ident.exigirOperador();
        var denunciadas = jdbc.query("""
                SELECT m.id, m.autor_id, u.nome, m.texto, m.criado_em, count(d.usuario_id), m.oculta_em IS NOT NULL
                  FROM sala_mensagens m
                  JOIN users u ON u.id = m.autor_id
                  JOIN sala_denuncias d ON d.mensagem_id = m.id AND d.resolvida_em IS NULL
                 WHERE m.removido_em IS NULL
                 GROUP BY m.id, u.nome ORDER BY m.id DESC""",
                (rs, i) -> new Denunciada(rs.getInt(1), rs.getInt(2), rs.getString(3), rs.getString(4),
                        rs.getTimestamp(5).toInstant(), rs.getInt(6), rs.getBoolean(7)));
        var silenciados = jdbc.query("""
                SELECT s.usuario_id, u.nome, s.ate, s.motivo, p.nome, s.criado_em
                  FROM sala_silenciados s JOIN users u ON u.id = s.usuario_id JOIN users p ON p.id = s.por_id
                 WHERE s.ate IS NULL OR s.ate > ?
                 ORDER BY s.criado_em DESC""",
                (rs, i) -> new Silenciado(rs.getInt(1), rs.getString(2),
                        rs.getTimestamp(3) == null ? null : rs.getTimestamp(3).toInstant(), rs.getString(4),
                        rs.getString(5), rs.getTimestamp(6).toInstant()),
                Timestamp.from(agora));
        presentes.values().removeIf(p -> Duration.between(p.visto(), agora).compareTo(PRESENCA) > 0);
        return new PainelDaModeracao(denunciadas, silenciados, (int) presentes.values().stream().filter(p -> !p.equipe()).count());
    }

    /** Zera o que mora em memória. Para os testes, que trocam o banco por baixo. */
    public void esquecerTudo() {
        presentes.clear();
        envios.clear();
        bonecos.clear();
        rotulos.clear();
        historico = null;
    }

    /** O boneco novo aparece na sala na próxima consulta, não depois da validade. */
    public void esquecerBoneco(int usuarioId) {
        bonecos.remove(usuarioId);
    }

    // --- o miúdo -----------------------------------------------------------------------------

    private void exigirAcesso(Identidade ident) {
        if (ident.eOperador() || ident.emPrevia()) {
            return;
        }
        var matriculado = jdbc.queryForObject("SELECT EXISTS (SELECT 1 FROM enrollments WHERE usuario_id = ?)",
                Boolean.class, ident.usuarioId());
        if (!Boolean.TRUE.equals(matriculado)) {
            throw new NaoAutorizado("A sala de estudo é dos alunos matriculados.");
        }
    }

    private record Silencio(Instant ate) {}

    private Silencio silencio(int usuario, Instant agora) {
        var linhas = jdbc.query("SELECT ate FROM sala_silenciados WHERE usuario_id = ?",
                (rs, i) -> new Silencio(rs.getTimestamp(1) == null ? null : rs.getTimestamp(1).toInstant()), usuario);
        if (linhas.isEmpty()) {
            return null;
        }
        var s = linhas.getFirst();
        return s.ate() == null || s.ate().isAfter(agora) ? s : null;
    }

    /** Uma mensagem a cada 3 segundos, oito por minuto: o chat é de conversa, não de enxurrada. */
    private void respeitarRitmo(int usuario, Instant agora) {
        var dele = envios.computeIfAbsent(usuario, u -> new ArrayDeque<>());
        synchronized (dele) {
            while (!dele.isEmpty() && Duration.between(dele.peekFirst(), agora).toSeconds() >= 60) {
                dele.pollFirst();
            }
            var ultima = dele.peekLast();
            if (ultima != null && Duration.between(ultima, agora).compareTo(INTERVALO_ENTRE_MENSAGENS) < 0) {
                throw new MuitasTentativas((int) Math.max(1, INTERVALO_ENTRE_MENSAGENS.minus(Duration.between(ultima, agora)).toSeconds()));
            }
            if (dele.size() >= MENSAGENS_POR_MINUTO) {
                throw new MuitasTentativas((int) Math.max(1, 60 - Duration.between(dele.peekFirst(), agora).toSeconds()));
            }
            dele.addLast(agora);
        }
    }

    private int exigirMensagemVisivel(Identidade ident, int mensagem) {
        var autores = jdbc.queryForList("""
                SELECT autor_id FROM sala_mensagens WHERE id = ? AND removido_em IS NULL AND (oculta_em IS NULL OR ?)""",
                Integer.class, mensagem, ident.eOperador());
        if (autores.isEmpty()) {
            throw new NaoEncontrado("Essa mensagem não está mais na sala.");
        }
        return autores.getFirst();
    }

    private Map<Integer, ConquistasServico.NaSala> bonecos(List<Integer> usuarios, Instant agora) {
        var faltam = usuarios.stream().filter(u -> {
            var b = bonecos.get(u);
            return b == null || Duration.between(b.em(), agora).compareTo(VALIDADE_DO_BONECO) > 0;
        }).toList();
        if (!faltam.isEmpty()) {
            conquistas.naSala(faltam).forEach((u, b) -> bonecos.put(u, new BonecoGuardado(b, agora)));
        }
        var mapa = new HashMap<Integer, ConquistasServico.NaSala>();
        usuarios.forEach(u -> {
            var b = bonecos.get(u);
            if (b != null) {
                mapa.put(u, b.boneco());
            }
        });
        return mapa;
    }

    /**
     * "K02" do módulo em que ele está, se o módulo for de uma turma dele; nada, se não. O status
     * diz onde ele estuda, nunca o que tem lá dentro.
     */
    private String rotulo(Identidade ident, Integer moduloId) {
        if (moduloId == null || moduloId <= 0) {
            return null;
        }
        var chave = ((long) ident.usuarioId() << 32) | moduloId;
        return rotulos.computeIfAbsent(chave, k -> {
            var nomes = jdbc.queryForList("""
                    SELECT m.nome FROM modules m
                      JOIN module_classes mc ON mc.modulo_id = m.id
                      JOIN enrollments e ON e.turma_id = mc.turma_id AND e.usuario_id = ?
                     WHERE m.id = ? AND m.removido_em IS NULL LIMIT 1""", String.class, ident.usuarioId(), moduloId);
            if (nomes.isEmpty()) {
                return "";
            }
            var nome = nomes.getFirst();
            return br.com.plataforma.gamificacao.CatalogoDeEmblemas.codigoDoCapitulo(nome)
                    .orElse(nome.length() > 24 ? nome.substring(0, 24) + "…" : nome);
        });
    }

    private List<MensagemGuardada> historico() {
        var atual = historico;
        if (atual != null) {
            return atual;
        }
        synchronized (this) {
            if (historico != null) {
                return historico;
            }
            var lidas = new LinkedHashMap<Integer, MensagemGuardada>();
            jdbc.query("""
                    SELECT m.id, m.autor_id, u.nome, u.papel, m.texto, m.criado_em, m.oculta_em IS NOT NULL
                      FROM sala_mensagens m JOIN users u ON u.id = m.autor_id
                     WHERE m.removido_em IS NULL
                     ORDER BY m.id DESC LIMIT ?""",
                    rs -> {
                        lidas.put(rs.getInt(1), new MensagemGuardada(rs.getInt(1), rs.getInt(2), nomeCurto(rs.getString(3)),
                                !"ALUNO".equals(rs.getString(4)), rs.getString(5), rs.getTimestamp(6).toInstant(),
                                rs.getBoolean(7), new HashMap<>(), new HashSet<>()));
                    }, HISTORICO);
            if (!lidas.isEmpty()) {
                var ids = "{" + String.join(",", lidas.keySet().stream().map(String::valueOf).toList()) + "}";
                jdbc.query("SELECT mensagem_id, reacao, usuario_id FROM sala_reacoes WHERE mensagem_id = ANY (?::int[])",
                        rs -> {
                            lidas.get(rs.getInt(1)).reacoes().computeIfAbsent(rs.getString(2), r -> new HashSet<>())
                                    .add(rs.getInt(3));
                        }, ids);
                jdbc.query("""
                        SELECT mensagem_id, usuario_id FROM sala_denuncias
                         WHERE resolvida_em IS NULL AND mensagem_id = ANY (?::int[])""",
                        rs -> {
                            lidas.get(rs.getInt(1)).denunciantes().add(rs.getInt(2));
                        }, ids);
            }
            var lista = new ArrayList<>(lidas.values());
            java.util.Collections.reverse(lista);
            historico = List.copyOf(lista);
            return historico;
        }
    }

    /** Esquece agora e de novo depois do commit: quem ler no meio não guarda o retrato velho. */
    private void esquecerHistorico() {
        historico = null;
        if (org.springframework.transaction.support.TransactionSynchronizationManager.isSynchronizationActive()) {
            org.springframework.transaction.support.TransactionSynchronizationManager.registerSynchronization(
                    new org.springframework.transaction.support.TransactionSynchronization() {
                        @Override
                        public void afterCommit() {
                            historico = null;
                        }
                    });
        }
    }

    /** O mesmo nome curto do top 5: "Ana Beatriz Souza" → "Ana S.". */
    static String nomeCurto(String nome) {
        if (nome == null || nome.isBlank()) {
            return "Aluno";
        }
        var partes = nome.strip().split("\\s+");
        return partes.length == 1 ? partes[0] : partes[0] + " " + partes[partes.length - 1].charAt(0) + ".";
    }
}
