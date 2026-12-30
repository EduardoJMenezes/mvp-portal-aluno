package br.com.plataforma.agenda;

import br.com.plataforma.catalogo.Turma;
import br.com.plataforma.comum.Identidade;
import br.com.plataforma.comum.NaoEncontrado;
import br.com.plataforma.comum.RegraDeNegocio;
import br.com.plataforma.comum.Relogio;
import br.com.plataforma.estrutura.Modulo;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.interceptor.TransactionAspectSupport;

/**
 * O cronograma integrado: o horário de cada turma, uma vez no ano, e uma lista só de assuntos por
 * semana, que vale para todas. Daqui saem os eventos da agenda, um por turma e assunto; quem libera
 * o conteúdo ({@link LiberacaoServico}) e quem conta a semana continuam lendo a agenda.
 *
 * <p>A turma pode sair do cronograma numa semana (feriado, reposição) editando ou tirando o evento
 * dela na agenda: ele fica {@code ajustado}, e o recálculo não mexe mais nele.
 */
@Service
public class CronogramaServico {

    @PersistenceContext
    private EntityManager em;

    /** {@code dia}: 1 é segunda, 7 é domingo. */
    public record Horario(Integer dia, LocalTime inicio, LocalTime fim, LocalDate primeiraAula, LocalDate ultimaAula,
            Boolean recebeVideoaula) {}

    /** O que a semana passa a ter, no lugar do que tinha. Sem módulo e sem título, ela fica vazia. */
    public record Semana(LocalDate semana, List<Modulo> modulos, String titulo) {}

    public record HorarioDaTurma(Integer turmaId, String turma, int dia, String inicio, String fim, String primeiraAula,
            String ultimaAula, boolean recebeVideoaula) {}

    /** AJUSTADA: outro horário só nesta turma. SEM_AULA: a turma não tem aula naquela semana. */
    public enum Situacao { NORMAL, AJUSTADA, SEM_AULA }

    public record AulaDaSemana(String turma, String inicioEm, String fimEm, Situacao situacao) {}

    /** Um assunto: módulo, ou só um título (uma revisão, por exemplo). */
    public record Assunto(Integer moduloId, String nome, List<AulaDaSemana> aulas) {}

    public record SemanaDoQuadro(String semana, List<Assunto> assuntos) {}

    /**
     * {@code escondidos}: módulos das turmas com horário que nenhuma semana traz — os alunos delas
     * não os veem. {@code gravado}: falso na simulação.
     */
    public record Quadro(boolean gravado, List<HorarioDaTurma> horarios, List<SemanaDoQuadro> semanas,
            List<String> escondidos, List<String> avisos) {}

    public static LocalDate segundaDe(LocalDate dia) {
        return dia.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    }

    // --- leitura -----------------------------------------------------------------

    @Transactional(readOnly = true)
    public Quadro ver(Identidade ident) {
        ident.exigirOperador();
        return quadro(true);
    }

    // --- escrita -------------------------------------------------------------------

    /** Com {@code gravar} falso, mostra como ficaria e desfaz tudo. */
    @Transactional
    public Quadro definirHorario(Identidade ident, Turma turma, Horario h, boolean gravar, Instant agora) {
        ident.exigirOperador();
        if (h.dia() == null || h.dia() < 1 || h.dia() > 7) {
            throw new RegraDeNegocio("Diga o dia da semana da aula, de 1 (segunda) a 7 (domingo).");
        }
        if (h.inicio() == null || h.fim() == null || !h.fim().isAfter(h.inicio())) {
            throw new RegraDeNegocio("Diga a hora em que a aula começa e a hora em que termina, no mesmo dia.");
        }
        if (h.primeiraAula() == null || h.ultimaAula() == null || h.ultimaAula().isBefore(h.primeiraAula())) {
            throw new RegraDeNegocio("Diga o período das aulas: a primeira data e a última.");
        }
        em.createNativeQuery("""
                INSERT INTO class_timetables (turma_id, dia_semana, inicio, fim, primeira_aula, ultima_aula,
                                              recebe_videoaula, alterado_por_id)
                VALUES (:turma, :dia, :inicio, :fim, :primeira, :ultima, :video, :quem)
                ON CONFLICT (turma_id) DO UPDATE SET dia_semana = excluded.dia_semana, inicio = excluded.inicio,
                    fim = excluded.fim, primeira_aula = excluded.primeira_aula, ultima_aula = excluded.ultima_aula,
                    recebe_videoaula = excluded.recebe_videoaula, alterado_por_id = excluded.alterado_por_id,
                    alterado_em = now()""")
                .setParameter("turma", turma.getId()).setParameter("dia", h.dia())
                .setParameter("inicio", h.inicio()).setParameter("fim", h.fim())
                .setParameter("primeira", h.primeiraAula()).setParameter("ultima", h.ultimaAula())
                .setParameter("video", h.recebeVideoaula() == null || h.recebeVideoaula())
                .setParameter("quem", ident.usuarioId()).executeUpdate();
        return fechar(ident, gravar, agora);
    }

    /** A turma sai do cronograma: os eventos gerados somem e o curso volta a aparecer inteiro para ela. */
    @Transactional
    public Quadro tirarHorario(Identidade ident, Turma turma, boolean gravar, Instant agora) {
        ident.exigirOperador();
        var tirou = em.createNativeQuery("DELETE FROM class_timetables WHERE turma_id = :turma")
                .setParameter("turma", turma.getId()).executeUpdate();
        if (tirou == 0) {
            throw new RegraDeNegocio("%s não tem horário no cronograma.".formatted(turma.getNome()));
        }
        return fechar(ident, gravar, agora);
    }

    /** Troca o conteúdo das semanas dadas; as outras ficam como estão. */
    @Transactional
    public Quadro definirSemanas(Identidade ident, List<Semana> semanas, boolean gravar, Instant agora) {
        ident.exigirOperador();
        if (semanas == null || semanas.isEmpty()) {
            throw new RegraDeNegocio("Diga pelo menos uma semana.");
        }
        var vistas = new HashSet<LocalDate>();
        for (var s : semanas) {
            if (s.semana() == null) {
                throw new RegraDeNegocio("Diga a data de cada semana (qualquer dia dela serve).");
            }
            var segunda = segundaDe(s.semana());
            if (!vistas.add(segunda)) {
                throw new RegraDeNegocio("A semana de %s veio duas vezes: junte os assuntos numa só.".formatted(segunda));
            }
            trocar(ident, segunda, s);
        }
        return fechar(ident, gravar, agora);
    }

    private void trocar(Identidade ident, LocalDate segunda, Semana s) {
        var modulos = s.modulos() == null ? List.<Integer>of() : s.modulos().stream().map(Modulo::getId).distinct().toList();
        var titulo = s.titulo() == null || s.titulo().isBlank() ? null : s.titulo().strip();
        if (titulo != null && titulo.length() > 200) {
            throw new RegraDeNegocio("O título da semana vai até 200 letras.");
        }
        // O assunto que continua na semana fica com a linha dele, e com ela os ajustes das turmas.
        em.createNativeQuery("""
                UPDATE schedule_weeks SET removido_em = now(), alterado_em = now(), alterado_por_id = :quem
                 WHERE semana = :semana AND removido_em IS NULL
                   AND NOT coalesce(modulo_id IN (:modulos), false)
                   AND NOT coalesce(titulo = CAST(:titulo AS varchar), false)""")
                .setParameter("quem", ident.usuarioId()).setParameter("semana", segunda)
                .setParameter("modulos", modulos.isEmpty() ? List.of(-1) : modulos)
                .setParameter("titulo", titulo).executeUpdate();
        for (int i = 0; i < modulos.size(); i++) {
            guardar(ident, segunda, i + 1, modulos.get(i), null);
        }
        if (titulo != null) {
            guardar(ident, segunda, modulos.size() + 1, null, titulo);
        }
    }

    private void guardar(Identidade ident, LocalDate segunda, int ordem, Integer modulo, String titulo) {
        var achou = em.createNativeQuery("""
                UPDATE schedule_weeks SET ordem = :ordem
                 WHERE semana = :semana AND removido_em IS NULL
                   AND modulo_id IS NOT DISTINCT FROM CAST(:modulo AS integer)
                   AND titulo IS NOT DISTINCT FROM CAST(:titulo AS varchar)""")
                .setParameter("ordem", ordem).setParameter("semana", segunda)
                .setParameter("modulo", modulo).setParameter("titulo", titulo).executeUpdate();
        if (achou == 0) {
            em.createNativeQuery("""
                    INSERT INTO schedule_weeks (semana, ordem, modulo_id, titulo, alterado_por_id)
                    VALUES (:semana, :ordem, CAST(:modulo AS integer), CAST(:titulo AS varchar), :quem)""")
                    .setParameter("semana", segunda).setParameter("ordem", ordem)
                    .setParameter("modulo", modulo).setParameter("titulo", titulo)
                    .setParameter("quem", ident.usuarioId()).executeUpdate();
        }
    }

    /** A turma volta ao horário dela naquela semana: desfaz a mudança ou o "sem aula". */
    @Transactional
    public Quadro desfazerAjuste(Identidade ident, Turma turma, LocalDate semana, boolean gravar, Instant agora) {
        ident.exigirOperador();
        if (semana == null) {
            throw new RegraDeNegocio("Diga a semana do ajuste (qualquer dia dela serve).");
        }
        // Vai para depois de agora só para o recálculo aceitar mexer na hora de uma aula que já passou.
        var mexeu = em.createNativeQuery("""
                UPDATE agenda_events e SET ajustado = false, removido_em = NULL, inicio_em = 'infinity', fim_em = NULL
                  FROM schedule_weeks w
                 WHERE w.id = e.cronograma_id AND w.removido_em IS NULL AND w.semana = :semana
                   AND e.cronograma_turma_id = :turma AND e.ajustado""")
                .setParameter("semana", segundaDe(semana)).setParameter("turma", turma.getId()).executeUpdate();
        if (mexeu == 0) {
            throw new NaoEncontrado("%s não tem ajuste na semana de %s.".formatted(turma.getNome(), segundaDe(semana)));
        }
        return fechar(ident, gravar, agora);
    }

    private Quadro fechar(Identidade ident, boolean gravar, Instant agora) {
        recalcular(ident, agora);
        var quadro = quadro(gravar);
        if (!gravar) {
            TransactionAspectSupport.currentTransactionStatus().setRollbackOnly();
        }
        return quadro;
    }

    // --- o recálculo -----------------------------------------------------------------

    /** Um evento por assunto da semana e turma com aula naquela semana. */
    private static final String ALVO = """
            WITH alvo AS (
                SELECT w.id AS cronograma, g.turma_id AS turma, w.modulo_id AS modulo, coalesce(m.nome, w.titulo) AS titulo,
                       ((w.semana + (g.dia_semana - 1)) + g.inicio) AT TIME ZONE 'America/Sao_Paulo' AS inicio,
                       ((w.semana + (g.dia_semana - 1)) + g.fim) AT TIME ZONE 'America/Sao_Paulo' AS fim
                  FROM schedule_weeks w
                 CROSS JOIN class_timetables g
                  JOIN classes c ON c.id = g.turma_id AND c.removido_em IS NULL
                  LEFT JOIN modules m ON m.id = w.modulo_id
                 WHERE w.removido_em IS NULL AND (w.modulo_id IS NULL OR m.removido_em IS NULL)
                   AND w.semana + (g.dia_semana - 1) BETWEEN g.primeira_aula AND g.ultima_aula)
            """;

    /**
     * Acerta a agenda com o cronograma. A aula que já aconteceu fica com a hora em que aconteceu:
     * mudar o horário da turma no meio do ano não reescreve o passado.
     */
    private void recalcular(Identidade ident, Instant agora) {
        em.createNativeQuery(ALVO + """
                UPDATE agenda_events e SET removido_em = coalesce(e.removido_em, now()), ajustado = false,
                       alterado_em = now(), alterado_por_id = :quem
                 WHERE e.cronograma_id IS NOT NULL AND (e.removido_em IS NULL OR e.ajustado)
                   AND NOT EXISTS (SELECT 1 FROM alvo a
                                    WHERE a.cronograma = e.cronograma_id AND a.turma = e.cronograma_turma_id)""")
                .setParameter("quem", ident.usuarioId()).executeUpdate();
        em.createNativeQuery(ALVO + """
                UPDATE agenda_events e SET removido_em = NULL, titulo = a.titulo, inicio_em = a.inicio, fim_em = a.fim,
                       alterado_em = now(), alterado_por_id = :quem
                  FROM alvo a
                 WHERE a.cronograma = e.cronograma_id AND a.turma = e.cronograma_turma_id AND NOT e.ajustado
                   AND (e.removido_em IS NOT NULL OR e.inicio_em > :agora)
                   AND (e.removido_em IS NOT NULL OR e.inicio_em <> a.inicio OR e.fim_em IS DISTINCT FROM a.fim)""")
                .setParameter("quem", ident.usuarioId()).setParameter("agora", agora).executeUpdate();
        em.createNativeQuery(ALVO + """
                INSERT INTO agenda_events (titulo, inicio_em, fim_em, categoria, modulo_id, criado_por_id,
                                           cronograma_id, cronograma_turma_id)
                SELECT a.titulo, a.inicio, a.fim, 'Aula', a.modulo, :quem, a.cronograma, a.turma FROM alvo a
                ON CONFLICT (cronograma_id, cronograma_turma_id) DO NOTHING""")
                .setParameter("quem", ident.usuarioId()).executeUpdate();
        em.createNativeQuery("""
                INSERT INTO agenda_event_classes (evento_id, turma_id)
                SELECT id, cronograma_turma_id FROM agenda_events WHERE cronograma_id IS NOT NULL
                ON CONFLICT DO NOTHING""").executeUpdate();
        // O assunto marcado chega à turma: sem isto, o aluno veria a aula na agenda e nada no curso.
        em.createNativeQuery(ALVO + """
                INSERT INTO module_classes (modulo_id, turma_id)
                SELECT DISTINCT modulo, turma FROM alvo WHERE modulo IS NOT NULL
                ON CONFLICT DO NOTHING""").executeUpdate();
        // O que mudou por SQL não está nas entidades já carregadas.
        em.flush();
        em.clear();
    }

    // --- o quadro ----------------------------------------------------------------------

    @SuppressWarnings("unchecked")
    private Quadro quadro(boolean gravado) {
        var horarios = new ArrayList<HorarioDaTurma>();
        for (var l : (List<Object[]>) em.createNativeQuery("""
                SELECT c.id, c.nome, g.dia_semana, to_char(g.inicio, 'HH24:MI'), to_char(g.fim, 'HH24:MI'),
                       to_char(g.primeira_aula, 'YYYY-MM-DD'), to_char(g.ultima_aula, 'YYYY-MM-DD'), g.recebe_videoaula
                  FROM class_timetables g JOIN classes c ON c.id = g.turma_id AND c.removido_em IS NULL
                 ORDER BY c.nome""").getResultList()) {
            horarios.add(new HorarioDaTurma(numero(l[0]), (String) l[1], numero(l[2]), (String) l[3], (String) l[4],
                    (String) l[5], (String) l[6], (Boolean) l[7]));
        }

        var aulas = new HashMap<Integer, List<AulaDaSemana>>();
        for (var l : (List<Object[]>) em.createNativeQuery("""
                SELECT e.cronograma_id, c.nome, e.inicio_em, e.fim_em, e.ajustado, e.removido_em IS NOT NULL
                  FROM agenda_events e JOIN classes c ON c.id = e.cronograma_turma_id
                 WHERE e.cronograma_id IS NOT NULL AND (e.removido_em IS NULL OR e.ajustado)
                 ORDER BY e.inicio_em, c.nome""").getResultList()) {
            var situacao = !(Boolean) l[4] ? Situacao.NORMAL : (Boolean) l[5] ? Situacao.SEM_AULA : Situacao.AJUSTADA;
            aulas.computeIfAbsent(numero(l[0]), k -> new ArrayList<>()).add(new AulaDaSemana((String) l[1],
                    Relogio.iso(LiberacaoServico.instante(l[2])),
                    l[3] == null ? null : Relogio.iso(LiberacaoServico.instante(l[3])), situacao));
        }

        var semanas = new TreeMap<String, List<Assunto>>();
        for (var l : (List<Object[]>) em.createNativeQuery("""
                SELECT w.id, to_char(w.semana, 'YYYY-MM-DD'), w.modulo_id, coalesce(m.nome, w.titulo)
                  FROM schedule_weeks w LEFT JOIN modules m ON m.id = w.modulo_id
                 WHERE w.removido_em IS NULL AND (w.modulo_id IS NULL OR m.removido_em IS NULL)
                 ORDER BY w.semana, w.ordem, w.id""").getResultList()) {
            semanas.computeIfAbsent((String) l[1], k -> new ArrayList<>()).add(new Assunto(
                    l[2] == null ? null : numero(l[2]), (String) l[3], aulas.getOrDefault(numero(l[0]), List.of())));
        }

        var escondidos = (List<String>) em.createNativeQuery("""
                SELECT m.nome FROM modules m
                 WHERE m.removido_em IS NULL
                   AND EXISTS (SELECT 1 FROM module_classes mc
                                 JOIN class_timetables g ON g.turma_id = mc.turma_id
                                 JOIN classes c ON c.id = g.turma_id AND c.removido_em IS NULL
                                WHERE mc.modulo_id = m.id
                                  AND NOT EXISTS (SELECT 1 FROM agenda_events e
                                                    JOIN agenda_event_classes ec ON ec.evento_id = e.id
                                                   WHERE e.modulo_id = m.id AND ec.turma_id = mc.turma_id
                                                     AND (e.removido_em IS NULL OR e.ajustado)))
                 ORDER BY m.ordem, m.id""").getResultList();

        return new Quadro(gravado, horarios,
                semanas.entrySet().stream().map(e -> new SemanaDoQuadro(e.getKey(), e.getValue())).toList(),
                escondidos, avisos(horarios, semanas));
    }

    /** O que passa despercebido: semana fora do período de uma turma, e turmas no mesmo horário. */
    private static List<String> avisos(List<HorarioDaTurma> horarios, Map<String, List<Assunto>> semanas) {
        var avisos = new ArrayList<String>();
        for (var h : horarios) {
            var fora = semanas.entrySet().stream()
                    .filter(e -> e.getValue().stream().anyMatch(a -> a.aulas().stream().noneMatch(x -> x.turma().equals(h.turma()))))
                    .map(Map.Entry::getKey).toList();
            if (!fora.isEmpty()) {
                avisos.add("%s não tem aula nas semanas de %s: estão fora do período dela (%s a %s)."
                        .formatted(h.turma(), String.join(", ", fora), h.primeiraAula(), h.ultimaAula()));
            }
        }
        for (int i = 0; i < horarios.size(); i++) {
            for (var b : horarios.subList(i + 1, horarios.size())) {
                var a = horarios.get(i);
                if (a.dia() == b.dia() && a.inicio().compareTo(b.fim()) < 0 && b.inicio().compareTo(a.fim()) < 0
                        && a.recebeVideoaula() == b.recebeVideoaula()) {
                    avisos.add("%s e %s têm aula no mesmo horário.".formatted(a.turma(), b.turma()));
                }
            }
        }
        return avisos;
    }

    private static int numero(Object valor) {
        return ((Number) valor).intValue();
    }
}
