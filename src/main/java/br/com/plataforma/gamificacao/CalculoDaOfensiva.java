package br.com.plataforma.gamificacao;

import br.com.plataforma.comum.Relogio;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

/**
 * A ofensiva semanal, sem banco: recebe os períodos da agenda e o que o aluno terminou, e diz quais
 * semanas ele cumpriu.
 *
 * <p>As regras, decididas com o Eduardo em 02/12/2026:
 * <ul>
 *   <li>A semana vai de segunda a domingo, no horário de Brasília.
 *   <li>Quem diz o que é de cada semana é a agenda: o evento ligado a um módulo marca o período dele,
 *       do início ao fim do evento. Se a agenda põe o K03 em duas semanas, o período tem duas
 *       semanas, e o aluno tem as duas para terminar; quem terminou na primeira ganha as duas.
 *   <li>Do módulo, contam só os sub-módulos marcados "conta para a ofensiva".
 *   <li>A semana é cumprida quando tudo o que conta nos períodos que passam por ela foi terminado
 *       até o fim do período (vídeo e PDF concluídos, questão respondida).
 *   <li>Semana sem período não conta nem quebra; período ainda aberto também não quebra.
 *   <li>Não há congelamento: sendo semanal, já é fácil manter.
 *   <li>Há o reparo (decidido em 13/12/2026, no lugar de uma segunda ofensiva para a sala): a semana
 *       não cumprida até domingo fica {@link Situacao#REPARAVEL} até o fim da quarta seguinte. Nesse
 *       meio tempo a sequência não quebra, e quem termina o que faltava recupera a semana
 *       ({@code reparada}). Passou a quarta, ela é perdida. Vale para toda semana, sem custo.
 *   <li>A ofensiva começa na semana da matrícula; o que veio antes não entra.
 * </ul>
 */
public final class CalculoDaOfensiva {

    private CalculoDaOfensiva() {}

    /** Uma linha que entra na meta: questão (vale a resposta) ou vídeo/PDF (vale o concluído). */
    public record ItemDaMeta(int id, boolean questao, Instant criadoEm) {}

    /**
     * O módulo na agenda: do {@code inicio} ao {@code fim} do evento (sem fim, só a semana do início).
     * {@code itens}: o que conta para a ofensiva e a turma vê.
     */
    public record Periodo(int moduloId, String modulo, Instant inicio, Instant fim, List<ItemDaMeta> itens) {

        LocalDate primeiraSemana() {
            return semanaDe(inicio);
        }

        LocalDate ultimaSemana() {
            var ultima = semanaDe(fim == null ? inicio : fim);
            return ultima.isBefore(primeiraSemana()) ? primeiraSemana() : ultima;
        }

        /** Fim do domingo da última semana: até aqui o que o aluno termina vale. */
        Instant prazo() {
            return ultimaSemana().plusWeeks(1).atStartOfDay(Relogio.BRASILIA).toInstant();
        }

        boolean passaPor(LocalDate semana) {
            return !semana.isBefore(primeiraSemana()) && !semana.isAfter(ultimaSemana());
        }

        /** O que conta: só as linhas que já existiam antes do prazo (a que chega depois não muda o passado). */
        List<ItemDaMeta> daMeta() {
            var prazo = prazo();
            return itens.stream().filter(i -> i.criadoEm().isBefore(prazo)).toList();
        }
    }

    public enum Situacao { CUMPRIDA, EM_ANDAMENTO, REPARAVEL, PERDIDA, SEM_META }

    /** Quanto o reparo dura depois do prazo: segunda, terça e quarta (até a meia-noite de quinta). */
    static final java.time.Duration REPARO = java.time.Duration.ofDays(3);

    /**
     * Um período visto pelo aluno: quanto ele fez de cada coisa. {@code prazoDoReparo}: até quando
     * a semana não cumprida ainda se recupera; {@code reparada}: foi cumprida dentro do reparo.
     */
    public record Andamento(
            int moduloId, String modulo, LocalDate primeiraSemana, LocalDate ultimaSemana, Instant prazo,
            int aulas, int aulasFeitas, int questoes, int questoesFeitas, Situacao situacao,
            Instant prazoDoReparo, boolean reparada) {}

    public record Semana(LocalDate segunda, Situacao situacao) {}

    /**
     * O resultado de um aluno. {@code atual}: semanas cumpridas em sequência até agora;
     * {@code recorde}: a maior sequência que ele já teve; {@code daSemana}: os períodos desta semana.
     */
    public record Resultado(int atual, int recorde, int cumpridas, List<Semana> semanas, List<Andamento> daSemana) {}

    public static LocalDate semanaDe(Instant instante) {
        return instante.atZone(Relogio.BRASILIA).toLocalDate()
                .with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    }

    /**
     * {@code concluidos}: quando o aluno terminou cada linha (id → instante). {@code matricula}: a
     * entrada mais antiga dele nas turmas desses períodos.
     */
    public static Resultado calcular(Collection<Periodo> periodos, Map<Integer, Instant> concluidos,
            Instant matricula, Instant agora) {
        var andamentos = new ArrayList<Periodo>();
        var situacoes = new java.util.HashMap<Periodo, Andamento>();
        for (var p : periodos) {
            var andamento = andamento(p, concluidos::get, agora);
            if (andamento != null) {
                andamentos.add(p);
                situacoes.put(p, andamento);
            }
        }

        var estaSemana = semanaDe(agora);
        var semanas = new ArrayList<Semana>();
        var primeira = semanaDe(matricula);
        var inicioDaAgenda = andamentos.stream().map(Periodo::primeiraSemana).min(LocalDate::compareTo);
        if (inicioDaAgenda.isPresent() && inicioDaAgenda.get().isAfter(primeira)) {
            primeira = inicioDaAgenda.get();
        }
        for (var s = primeira; !s.isAfter(estaSemana); s = s.plusWeeks(1)) {
            var semana = s;
            var daqui = andamentos.stream().filter(p -> p.passaPor(semana)).map(situacoes::get).toList();
            semanas.add(new Semana(semana, situacaoDa(daqui)));
        }

        // A sequência atual: da semana de agora para trás, até a primeira perdida. A que ainda se
        // recupera (reparo) não quebra nem soma.
        int atual = 0;
        for (int i = semanas.size() - 1; i >= 0; i--) {
            var situacao = semanas.get(i).situacao();
            if (situacao == Situacao.PERDIDA) {
                break;
            }
            if (situacao == Situacao.CUMPRIDA) {
                atual++;
            }
        }
        int recorde = 0;
        int corrida = 0;
        int cumpridas = 0;
        for (var s : semanas) {
            switch (s.situacao()) {
                case CUMPRIDA -> {
                    corrida++;
                    cumpridas++;
                    recorde = Math.max(recorde, corrida);
                }
                case PERDIDA -> corrida = 0;
                case EM_ANDAMENTO, REPARAVEL, SEM_META -> { }
            }
        }

        // O desta semana e, nos dias do reparo, o da semana passada que ainda se recupera.
        var daSemana = andamentos.stream()
                .filter(p -> p.passaPor(estaSemana) || situacoes.get(p).situacao() == Situacao.REPARAVEL)
                .map(situacoes::get)
                .sorted(java.util.Comparator.comparing(Andamento::prazo).thenComparing(Andamento::modulo))
                .toList();
        return new Resultado(atual, recorde, cumpridas, semanas, daSemana);
    }

    /** O período visto pelo aluno; nulo quando ele não tem nada que conte (não entra na conta). */
    static Andamento andamento(Periodo p, Function<Integer, Instant> concluido, Instant agora) {
        var meta = p.daMeta();
        if (meta.isEmpty()) {
            return null;
        }
        var prazo = p.prazo();
        var prazoDoReparo = prazo.plus(REPARO);
        // Antes do prazo, conta o feito até agora; depois dele, o feito até o fim do reparo.
        var limite = agora.isBefore(prazo) ? prazo : prazoDoReparo;
        int aulas = 0;
        int aulasFeitas = 0;
        int questoes = 0;
        int questoesFeitas = 0;
        boolean tudoNoPrazo = true;
        for (var item : meta) {
            var quando = concluido.apply(item.id());
            var feito = quando != null && quando.isBefore(limite);
            tudoNoPrazo &= quando != null && quando.isBefore(prazo);
            if (item.questao()) {
                questoes++;
                questoesFeitas += feito ? 1 : 0;
            } else {
                aulas++;
                aulasFeitas += feito ? 1 : 0;
            }
        }
        var tudo = aulasFeitas == aulas && questoesFeitas == questoes;
        Situacao situacao;
        if (tudo) {
            situacao = Situacao.CUMPRIDA;
        } else if (agora.isBefore(prazo)) {
            situacao = Situacao.EM_ANDAMENTO;
        } else if (agora.isBefore(prazoDoReparo)) {
            situacao = Situacao.REPARAVEL;
        } else {
            situacao = Situacao.PERDIDA;
        }
        return new Andamento(p.moduloId(), p.modulo(), p.primeiraSemana(), p.ultimaSemana(), prazo,
                aulas, aulasFeitas, questoes, questoesFeitas, situacao, prazoDoReparo, tudo && !tudoNoPrazo);
    }

    private static Situacao situacaoDa(List<Andamento> daSemana) {
        if (daSemana.isEmpty()) {
            return Situacao.SEM_META;
        }
        if (daSemana.stream().anyMatch(a -> a.situacao() == Situacao.PERDIDA)) {
            return Situacao.PERDIDA;
        }
        if (daSemana.stream().anyMatch(a -> a.situacao() == Situacao.REPARAVEL)) {
            return Situacao.REPARAVEL;
        }
        if (daSemana.stream().anyMatch(a -> a.situacao() == Situacao.EM_ANDAMENTO)) {
            return Situacao.EM_ANDAMENTO;
        }
        return Situacao.CUMPRIDA;
    }
}
