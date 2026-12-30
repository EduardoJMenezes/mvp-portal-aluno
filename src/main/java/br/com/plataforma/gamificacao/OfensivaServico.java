package br.com.plataforma.gamificacao;

import br.com.plataforma.comum.Identidade;
import br.com.plataforma.gamificacao.CalculoDaOfensiva.ItemDaMeta;
import br.com.plataforma.gamificacao.CalculoDaOfensiva.Periodo;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * A ofensiva semanal de cada aluno e o top 5 do curso. As regras estão em {@link CalculoDaOfensiva};
 * aqui só se lê o banco, em poucas consultas para todos os alunos de uma vez.
 *
 * <p>O top 5 mostra só os cinco primeiros: quem está fora dele vê a própria ofensiva e nunca a
 * lista inteira nem a posição (a regra de que o aluno não se sente atrasado).
 */
@Service
public class OfensivaServico {

    /** O top 5 é o mesmo para todos: recalcula no máximo a cada tanto, não a cada home aberta. */
    static final Duration VALIDADE_DO_TOP = Duration.ofMinutes(5);
    static final int TAMANHO_DO_TOP = 5;

    @PersistenceContext
    private EntityManager em;

    private volatile TopGuardado guardado;

    private record TopGuardado(Instant em, List<NoTop> top) {}

    public record NoTop(int posicao, int alunoId, String nome, int semanas, boolean voce) {}

    public record SemanaDoAluno(LocalDate segunda, CalculoDaOfensiva.Situacao situacao) {}

    /**
     * O que a home do aluno mostra. {@code noTop}: se ele está entre os cinco; fora, a posição
     * dele não sai daqui.
     */
    public record Ofensiva(
            int atual, int recorde, int cumpridas, LocalDate estaSemana,
            CalculoDaOfensiva.Situacao situacaoDaSemana, List<CalculoDaOfensiva.Andamento> daSemana,
            List<SemanaDoAluno> ultimasSemanas, List<NoTop> top, boolean noTop) {}

    @Transactional(readOnly = true)
    public Ofensiva doAluno(Identidade ident, Instant agora) {
        if (!ident.eAluno() || ident.emPrevia()) {
            return new Ofensiva(0, 0, 0, CalculoDaOfensiva.semanaDe(agora), CalculoDaOfensiva.Situacao.SEM_META,
                    List.of(), List.of(), top(agora, null), false);
        }
        var resultado = calcular(Set.of(ident.usuarioId()), agora).get(ident.usuarioId());
        var top = top(agora, ident.usuarioId());
        if (resultado == null) {
            return new Ofensiva(0, 0, 0, CalculoDaOfensiva.semanaDe(agora), CalculoDaOfensiva.Situacao.SEM_META,
                    List.of(), List.of(), top, false);
        }
        var semanas = resultado.semanas();
        var estaSemana = CalculoDaOfensiva.semanaDe(agora);
        var situacao = semanas.isEmpty() ? CalculoDaOfensiva.Situacao.SEM_META : semanas.getLast().situacao();
        var ultimas = semanas.subList(Math.max(0, semanas.size() - 8), semanas.size()).stream()
                .map(s -> new SemanaDoAluno(s.segunda(), s.situacao())).toList();
        return new Ofensiva(resultado.atual(), resultado.recorde(), resultado.cumpridas(), estaSemana, situacao,
                resultado.daSemana(), ultimas, top, top.stream().anyMatch(NoTop::voce));
    }

    /** O top 5 do curso, com {@code voce} marcado para quem pergunta. */
    List<NoTop> top(Instant agora, Integer alunoId) {
        var atual = guardado;
        if (atual == null || Duration.between(atual.em(), agora).compareTo(VALIDADE_DO_TOP) > 0
                || agora.isBefore(atual.em())) {
            atual = new TopGuardado(agora, calcularTop(agora));
            guardado = atual;
        }
        return atual.top().stream()
                .map(n -> new NoTop(n.posicao(), n.alunoId(), n.nome(), n.semanas(), n.alunoId() == (alunoId == null ? -1 : alunoId)))
                .toList();
    }

    /** Esquece o top guardado: quem muda o que conta (teste, agenda) vê o efeito na hora. */
    public void esquecerTop() {
        guardado = null;
    }

    private List<NoTop> calcularTop(Instant agora) {
        var nomes = nomesDosAlunos();
        var resultados = calcular(nomes.keySet(), agora);
        var ordenados = resultados.entrySet().stream()
                .filter(e -> e.getValue().atual() > 0)
                .sorted(Comparator.<Map.Entry<Integer, CalculoDaOfensiva.Resultado>>comparingInt(e -> -e.getValue().atual())
                        .thenComparingInt(e -> -e.getValue().cumpridas())
                        .thenComparing(e -> nomes.getOrDefault(e.getKey(), "")))
                .toList();
        var top = new ArrayList<NoTop>();
        int posicao = 0;
        int anterior = -1;
        for (int i = 0; i < ordenados.size(); i++) {
            var semanas = ordenados.get(i).getValue().atual();
            // Empate divide a posição (1, 2, 2, 4), como no ranking do simulado.
            if (semanas != anterior) {
                posicao = i + 1;
                anterior = semanas;
            }
            if (posicao > TAMANHO_DO_TOP) {
                break;
            }
            var id = ordenados.get(i).getKey();
            top.add(new NoTop(posicao, id, nomeCurto(nomes.get(id)), semanas, false));
        }
        return top;
    }

    /** "Ana Beatriz Souza" → "Ana S.": os colegas se reconhecem sem o nome inteiro na tela. */
    static String nomeCurto(String nome) {
        if (nome == null || nome.isBlank()) {
            return "Aluno";
        }
        var partes = nome.strip().split("\\s+");
        return partes.length == 1 ? partes[0] : partes[0] + " " + partes[partes.length - 1].charAt(0) + ".";
    }

    // --- leitura do banco ----------------------------------------------------------

    record Matricula(int alunoId, int turmaId, Instant em) {}

    record Evento(int turmaId, int moduloId, String modulo, Instant inicio, Instant fim) {}

    record Linha(int id, int moduloId, boolean questao, Instant criadoEm, boolean videoaula) {}

    /** A ofensiva de cada aluno pedido (só os que têm matrícula). */
    Map<Integer, CalculoDaOfensiva.Resultado> calcular(Collection<Integer> alunos, Instant agora) {
        if (alunos.isEmpty()) {
            return Map.of();
        }
        var matriculas = matriculas(alunos);
        if (matriculas.isEmpty()) {
            return Map.of();
        }
        var turmas = matriculas.stream().map(Matricula::turmaId).collect(java.util.stream.Collectors.toSet());
        var eventos = eventos(turmas);
        var modulos = eventos.stream().map(Evento::moduloId).collect(java.util.stream.Collectors.toSet());
        var linhas = linhas(modulos);
        var restricoes = restricoes(linhas.stream().map(Linha::id).toList());
        var concluidos = concluidos(alunos, linhas);
        var presenciais = semVideoaula(turmas);

        // Os períodos de cada turma, cada um com as linhas que aquela turma vê.
        var periodosDaTurma = new HashMap<Integer, List<Periodo>>();
        for (var e : eventos) {
            var itens = linhas.stream()
                    .filter(l -> l.moduloId() == e.moduloId())
                    .filter(l -> !restricoes.containsKey(l.id()) || restricoes.get(l.id()).contains(e.turmaId()))
                    .filter(l -> !l.videoaula() || !presenciais.contains(e.turmaId()))
                    .map(l -> new ItemDaMeta(l.id(), l.questao(), l.criadoEm()))
                    .toList();
            periodosDaTurma.computeIfAbsent(e.turmaId(), t -> new ArrayList<>())
                    .add(new Periodo(e.moduloId(), e.modulo(), e.inicio(), e.fim(), itens));
        }

        var porAluno = new HashMap<Integer, List<Matricula>>();
        matriculas.forEach(m -> porAluno.computeIfAbsent(m.alunoId(), a -> new ArrayList<>()).add(m));
        var resultados = new HashMap<Integer, CalculoDaOfensiva.Resultado>();
        porAluno.forEach((aluno, dele) -> {
            // Aluno em duas turmas com o mesmo módulo na mesma data conta o período uma vez só.
            var periodos = new HashMap<String, Periodo>();
            for (var m : dele) {
                for (var p : periodosDaTurma.getOrDefault(m.turmaId(), List.of())) {
                    var chave = p.moduloId() + ":" + p.primeiraSemana() + ":" + p.ultimaSemana();
                    periodos.merge(chave, p, (a, b) -> a.itens().size() >= b.itens().size() ? a : b);
                }
            }
            var entrada = dele.stream().map(Matricula::em).min(Instant::compareTo).orElse(agora);
            resultados.put(aluno, CalculoDaOfensiva.calcular(periodos.values(),
                    concluidos.getOrDefault(aluno, Map.of()), entrada, agora));
        });
        return resultados;
    }

    private Map<Integer, String> nomesDosAlunos() {
        @SuppressWarnings("unchecked")
        List<Object[]> linhas = em.createNativeQuery("""
                SELECT DISTINCT u.id, u.nome
                  FROM users u JOIN enrollments e ON e.usuario_id = u.id
                 WHERE u.papel = 'ALUNO'""").getResultList();
        var nomes = new HashMap<Integer, String>();
        for (var l : linhas) {
            nomes.put(((Number) l[0]).intValue(), (String) l[1]);
        }
        return nomes;
    }

    List<Matricula> matriculas(Collection<Integer> alunos) {
        @SuppressWarnings("unchecked")
        List<Object[]> linhas = em.createNativeQuery("""
                SELECT e.usuario_id, e.turma_id, e.criado_em
                  FROM enrollments e JOIN users u ON u.id = e.usuario_id
                 WHERE u.papel = 'ALUNO' AND e.usuario_id IN (:alunos)""")
                .setParameter("alunos", alunos).getResultList();
        return linhas.stream()
                .map(l -> new Matricula(((Number) l[0]).intValue(), ((Number) l[1]).intValue(), instante(l[2])))
                .toList();
    }

    /**
     * Os eventos da agenda que ligam um módulo vivo a uma turma que o recebe. No cronograma, o módulo
     * que ocupa semanas seguidas é um evento por semana e um período só: o aluno tem todas para terminar.
     */
    List<Evento> eventos(Set<Integer> turmas) {
        @SuppressWarnings("unchecked")
        List<Object[]> linhas = em.createNativeQuery("""
                SELECT ec.turma_id, e.modulo_id, m.nome, e.inicio_em, e.fim_em
                  FROM agenda_events e
                  JOIN agenda_event_classes ec ON ec.evento_id = e.id
                  JOIN modules m ON m.id = e.modulo_id AND m.removido_em IS NULL
                  JOIN module_classes mc ON mc.modulo_id = e.modulo_id AND mc.turma_id = ec.turma_id
                 WHERE e.removido_em IS NULL AND e.cronograma_id IS NULL AND ec.turma_id IN (:turmas)
                UNION ALL
                SELECT turma, modulo, nome, min(inicio), max(fim)
                  FROM (SELECT e.cronograma_turma_id AS turma, e.modulo_id AS modulo, m.nome AS nome,
                               e.inicio_em AS inicio, coalesce(e.fim_em, e.inicio_em) AS fim,
                               w.semana - 7 * (row_number() OVER (PARTITION BY e.cronograma_turma_id, e.modulo_id
                                                                  ORDER BY w.semana))::int AS bloco
                          FROM agenda_events e
                          JOIN schedule_weeks w ON w.id = e.cronograma_id
                          JOIN modules m ON m.id = e.modulo_id AND m.removido_em IS NULL
                          JOIN module_classes mc ON mc.modulo_id = e.modulo_id AND mc.turma_id = e.cronograma_turma_id
                         WHERE e.removido_em IS NULL AND e.cronograma_turma_id IN (:turmas)) x
                 GROUP BY turma, modulo, nome, bloco""")
                .setParameter("turmas", turmas).getResultList();
        return linhas.stream()
                .map(l -> new Evento(((Number) l[0]).intValue(), ((Number) l[1]).intValue(), (String) l[2],
                        instante(l[3]), l[4] == null ? null : instante(l[4])))
                .toList();
    }

    /** As linhas publicadas dos sub-módulos que contam para a ofensiva. */
    private List<Linha> linhas(Set<Integer> modulos) {
        if (modulos.isEmpty()) {
            return List.of();
        }
        @SuppressWarnings("unchecked")
        List<Object[]> linhas = em.createNativeQuery("""
                SELECT i.id, s.modulo_id, i.questao_id IS NOT NULL, i.criado_em,
                       i.video_id IS NOT NULL AND i.questao_id IS NULL
                  FROM items i
                  JOIN submodules s ON s.id = i.submodulo_id AND s.removido_em IS NULL AND s.conta_para_ofensiva
                  LEFT JOIN questions q ON q.id = i.questao_id
                 WHERE i.removido_em IS NULL AND i.status = 'PUBLICADO' AND s.modulo_id IN (:modulos)
                   AND (i.video_id IS NOT NULL OR i.material_id IS NOT NULL OR i.questao_id IS NOT NULL)
                   AND (i.questao_id IS NULL OR q.status = 'PUBLICADO')""")
                .setParameter("modulos", modulos).getResultList();
        return linhas.stream()
                .map(l -> new Linha(((Number) l[0]).intValue(), ((Number) l[1]).intValue(), (Boolean) l[2],
                        instante(l[3]), (Boolean) l[4]))
                .toList();
    }

    /** As turmas presenciais do cronograma: a videoaula não existe para elas, nem na meta. */
    @SuppressWarnings("unchecked")
    Set<Integer> semVideoaula(Collection<Integer> turmas) {
        return new HashSet<>(((List<Number>) em.createNativeQuery(
                "SELECT turma_id FROM class_timetables WHERE NOT recebe_videoaula AND turma_id IN (:turmas)")
                .setParameter("turmas", turmas).getResultList()).stream().map(Number::intValue).toList());
    }

    /** Linha → turmas que a veem; linha sem restrição não aparece aqui (é de toda turma do módulo). */
    Map<Integer, Set<Integer>> restricoes(List<Integer> itens) {
        if (itens.isEmpty()) {
            return Map.of();
        }
        @SuppressWarnings("unchecked")
        List<Object[]> linhas = em.createNativeQuery("SELECT item_id, turma_id FROM item_classes WHERE item_id IN (:itens)")
                .setParameter("itens", itens).getResultList();
        var mapa = new HashMap<Integer, Set<Integer>>();
        for (var l : linhas) {
            mapa.computeIfAbsent(((Number) l[0]).intValue(), i -> new HashSet<>()).add(((Number) l[1]).intValue());
        }
        return mapa;
    }

    /** Aluno → (linha → quando terminou). Questão termina na resposta; vídeo e PDF, no concluído. */
    Map<Integer, Map<Integer, Instant>> concluidos(Collection<Integer> alunos, List<Linha> linhas) {
        var questoes = linhas.stream().filter(Linha::questao).map(Linha::id).toList();
        var outras = linhas.stream().filter(l -> !l.questao()).map(Linha::id).toList();
        var mapa = new HashMap<Integer, Map<Integer, Instant>>();
        if (!questoes.isEmpty()) {
            juntar(mapa, em.createNativeQuery("""
                    SELECT aluno_id, item_id, respondido_em FROM item_answers
                     WHERE item_id IN (:itens) AND aluno_id IN (:alunos)""")
                    .setParameter("itens", questoes).setParameter("alunos", alunos).getResultList());
        }
        if (!outras.isEmpty()) {
            juntar(mapa, em.createNativeQuery("""
                    SELECT aluno_id, item_id, concluido_em FROM item_progress
                     WHERE concluido_em IS NOT NULL AND item_id IN (:itens) AND aluno_id IN (:alunos)""")
                    .setParameter("itens", outras).setParameter("alunos", alunos).getResultList());
        }
        return mapa;
    }

    private static void juntar(Map<Integer, Map<Integer, Instant>> mapa, List<?> linhas) {
        for (var o : linhas) {
            var l = (Object[]) o;
            mapa.computeIfAbsent(((Number) l[0]).intValue(), a -> new HashMap<>())
                    .put(((Number) l[1]).intValue(), instante(l[2]));
        }
    }

    static Instant instante(Object valor) {
        return switch (valor) {
            case Instant i -> i;
            case OffsetDateTime o -> o.toInstant();
            case Timestamp t -> t.toInstant();
            default -> throw new IllegalStateException("Data inesperada do banco: " + valor.getClass());
        };
    }
}
