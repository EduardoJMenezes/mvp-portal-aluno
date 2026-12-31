package br.com.plataforma.analytics;

import br.com.plataforma.acervo.AcessoServico;
import br.com.plataforma.acervo.Video;
import br.com.plataforma.catalogo.Turma;
import br.com.plataforma.comum.Canal;
import br.com.plataforma.comum.Identidade;
import br.com.plataforma.comum.Papel;
import br.com.plataforma.comum.RegraDeNegocio;
import br.com.plataforma.contas.ContasServico;
import br.com.plataforma.contas.Usuario;
import br.com.plataforma.estrutura.EstruturaServico;
import br.com.plataforma.exercicios.ExerciciosServico;
import br.com.plataforma.exercicios.RespostaDeExercicio;
import br.com.plataforma.questoes.Questao;
import br.com.plataforma.questoes.Somatoria;
import br.com.plataforma.questoes.VerdadeiroFalso;
import br.com.plataforma.simulados.Simulado;
import br.com.plataforma.simulados.SimuladosServico;
import br.com.plataforma.simulados.Situacao;
import br.com.plataforma.simulados.Tentativa;
import br.com.plataforma.taxonomia.TaxonomiaServico;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * A devolutiva: onde o aluno (ou a turma) está indo bem e onde não, por assunto e sub-assunto.
 *
 * <p><b>Tudo é questão.</b> A resposta dada na aula e a dada no simulado entram na mesma conta, e
 * outra fonte que apareça entra também: basta virar uma {@link RespostaAvaliada}. O que organiza a
 * leitura é a etiqueta da questão, não o lugar onde ela foi respondida.
 *
 * <p><b>Sem corte fixo.</b> Não existe "a partir de N respostas é ponto fraco". Cada assunto leva
 * uma nota <i>ajustada</i>, que parte do desempenho geral de quem respondeu e vai se afastando dele
 * conforme chegam respostas ({@link #ajustar}): um erro em uma questão quase não mexe, seis erros
 * em dez mexem muito. A tela mostra quantas respostas há por trás de cada nota.
 */
@Service
public class DevolutivaServico {

    /** Quanto o desempenho geral pesa na nota de um assunto: vale por este tanto de respostas. */
    static final int PESO_DO_GERAL = 4;

    private final TaxonomiaServico taxonomia;
    private final AcessoServico acesso;
    private final ContasServico contas;
    private final EstruturaServico estrutura;
    private final ExerciciosServico exercicios;
    private final br.com.plataforma.catalogo.CatalogoServico catalogo;

    @PersistenceContext
    private EntityManager em;

    public DevolutivaServico(TaxonomiaServico taxonomia, AcessoServico acesso, ContasServico contas,
            EstruturaServico estrutura, ExerciciosServico exercicios, br.com.plataforma.catalogo.CatalogoServico catalogo) {
        this.catalogo = catalogo;
        this.taxonomia = taxonomia;
        this.acesso = acesso;
        this.contas = contas;
        this.estrutura = estrutura;
        this.exercicios = exercicios;
    }

    // --- o que entra na conta ------------------------------------------------------

    public enum Origem { AULA, SIMULADO }

    /**
     * Uma questão respondida (ou deixada em branco numa prova entregue), venha de onde vier.
     *
     * <p>{@code marcada}: nula quando ficou em branco. {@code quando}: o instante em que a resposta
     * passou a valer para o aluno — na aula, quando respondeu; no simulado, quando ele fechou.
     * {@code itemId} é da aula; {@code simuladoId}, {@code prova} e {@code numero}, do simulado.
     */
    record RespostaAvaliada(Integer alunoId, Integer questaoId, boolean correta, Origem origem, String marcada,
            Instant quando, Integer itemId, Integer simuladoId, String prova, Integer numero) {}

    /**
     * As respostas destes alunos, de todas as fontes.
     *
     * <p>{@code soEncerrados}: é a visão do aluno, que só vê o resultado do simulado depois que ele
     * fecha e o professor libera. O professor vê a prova entregue a qualquer momento. Questão em branco numa prova
     * entregue conta como erro; prova ainda em andamento conta só o que já foi marcado.
     */
    List<RespostaAvaliada> respostasDe(Collection<Integer> alunos, boolean soEncerrados, Instant agora) {
        var saida = new ArrayList<RespostaAvaliada>();
        if (alunos.isEmpty()) {
            return saida;
        }
        em.createQuery("select r from RespostaDeExercicio r where r.alunoId in :alunos", RespostaDeExercicio.class)
                .setParameter("alunos", alunos).getResultList()
                .forEach(r -> saida.add(new RespostaAvaliada(r.getAlunoId(), r.getQuestaoId(), r.isCorreta(), Origem.AULA,
                        r.marcada(), r.getRespondidoEm(), r.getItemId(), null, null, null)));

        var tentativas = em.createQuery("""
                select distinct t from Tentativa t left join fetch t.respostas
                 where t.aluno.id in :alunos and t.simulado.removidoEm is null""", Tentativa.class)
                .setParameter("alunos", alunos).getResultList();
        for (var t : tentativas) {
            Simulado s = t.getSimulado();
            var encerrado = SimuladosServico.situacao(s, agora) == Situacao.ENCERRADO;
            if (soEncerrados && !(encerrado && s.resultadoLiberado())) {
                continue;
            }
            var entregue = t.consolidar(agora) || encerrado;
            var certas = new HashSet<Integer>();
            var marcadas = new HashMap<Integer, String>();
            t.getRespostas().forEach(r -> {
                marcadas.put(r.getQuestaoId(), r.getAlternativaMarcada().name());
                if (r.isCorreta()) {
                    certas.add(r.getQuestaoId());
                }
            });
            var quando = encerrado ? s.getFechaEm() : t.getFinalizadoEm() != null ? t.getFinalizadoEm() : t.getIniciadoEm();
            for (var sq : s.getQuestoes()) {
                var id = sq.getQuestao().getId();
                if (entregue || marcadas.containsKey(id)) {
                    saida.add(new RespostaAvaliada(t.getAluno().getId(), id, certas.contains(id), Origem.SIMULADO,
                            marcadas.get(id), quando, null, s.getId(), s.getTitulo(), sq.getOrdem()));
                }
            }
        }
        return saida;
    }

    // --- a leitura por assunto -----------------------------------------------------

    public enum Nivel { ATENCAO, DESENVOLVENDO, BEM }

    /**
     * {@code percentual}: o acerto cru. {@code ajustado}: o mesmo, puxado para o desempenho geral
     * na proporção de quão poucas respostas existem — é ele que ordena e que define o {@code nivel}.
     */
    public record Linha(
            Integer id, String nome, int respostas, int acertos, double percentual, double ajustado,
            Nivel nivel, int daAula, int deSimulado) {}

    public record AssuntoNaDevolutiva(
            Integer id, String nome, int respostas, int acertos, double percentual, double ajustado,
            Nivel nivel, int daAula, int deSimulado, List<Linha> subassuntos) {}

    /**
     * {@code semAssunto}: respostas em questões sem etiqueta, que não entram em assunto nenhum.
     * {@code ondeRevisar}: os pontos mais fracos com os vídeos que os explicam; só para um aluno.
     */
    public record Devolutiva(
            int respostas, int acertos, Double percentual, int semAssunto, int questoesSemAssunto,
            List<AssuntoNaDevolutiva> assuntos, List<AnalyticsServico.Recomendacao> ondeRevisar) {}

    /** O acerto de {@code n} respostas, misturado com {@link #PESO_DO_GERAL} respostas no ritmo geral. */
    static double ajustar(int acertos, int n, double geral) {
        return AnalyticsServico.arredondar(100.0 * (acertos + PESO_DO_GERAL * geral) / (n + PESO_DO_GERAL));
    }

    static Nivel nivelDe(double ajustado) {
        return ajustado < 50 ? Nivel.ATENCAO : ajustado < 75 ? Nivel.DESENVOLVENDO : Nivel.BEM;
    }

    private static final class Conta {
        int respostas;
        int acertos;
        int daAula;
        int deSimulado;

        void somar(RespostaAvaliada r) {
            respostas++;
            acertos += r.correta() ? 1 : 0;
            if (r.origem() == Origem.AULA) {
                daAula++;
            } else {
                deSimulado++;
            }
        }
    }

    record Etiqueta(Integer assuntoId, String assunto, Integer subassuntoId, String subassunto) {}

    /** A primeira etiqueta de cada questão. O {@code left join} é obrigatório: ver {@code AnalyticsServico}. */
    Map<Integer, Etiqueta> etiquetasDas(Collection<Integer> questoes) {
        var saida = new HashMap<Integer, Etiqueta>();
        if (questoes.isEmpty()) {
            return saida;
        }
        em.createQuery("""
                select qa.questao.id, a.id, a.nome, sa.id, sa.nome from QuestaoAssunto qa
                  join qa.assunto a left join qa.subassunto sa
                 where qa.questao.id in :ids order by qa.id""", Object[].class)
                .setParameter("ids", questoes).getResultList()
                .forEach(l -> saida.putIfAbsent((Integer) l[0],
                        new Etiqueta((Integer) l[1], (String) l[2], (Integer) l[3], (String) l[4])));
        return saida;
    }

    private Devolutiva montar(List<RespostaAvaliada> respostas, Identidade paraQuem, Instant agora) {
        var etiquetas = etiquetasDas(respostas.stream().map(RespostaAvaliada::questaoId).collect(java.util.stream.Collectors.toSet()));
        var total = respostas.size();
        var acertos = (int) respostas.stream().filter(RespostaAvaliada::correta).count();
        // Sem resposta nenhuma não há ritmo geral: fica o meio do caminho.
        var geral = total == 0 ? 0.5 : (double) acertos / total;

        var porAssunto = new LinkedHashMap<Integer, Conta>();
        var porSub = new LinkedHashMap<Integer, Map<Integer, Conta>>();
        var nomes = new HashMap<Integer, String>();
        var nomesDosSubs = new HashMap<Integer, String>();
        var semAssunto = 0;
        var questoesSemAssunto = new HashSet<Integer>();
        for (var r : respostas) {
            var e = etiquetas.get(r.questaoId());
            if (e == null) {
                semAssunto++;
                questoesSemAssunto.add(r.questaoId());
                continue;
            }
            nomes.put(e.assuntoId(), e.assunto());
            porAssunto.computeIfAbsent(e.assuntoId(), k -> new Conta()).somar(r);
            if (e.subassuntoId() != null) {
                nomesDosSubs.put(e.subassuntoId(), e.subassunto());
                porSub.computeIfAbsent(e.assuntoId(), k -> new LinkedHashMap<>())
                        .computeIfAbsent(e.subassuntoId(), k -> new Conta()).somar(r);
            }
        }

        var assuntos = new ArrayList<AssuntoNaDevolutiva>();
        porAssunto.forEach((id, c) -> {
            var subs = porSub.getOrDefault(id, Map.of()).entrySet().stream()
                    .map(par -> linha(par.getKey(), nomesDosSubs.get(par.getKey()), par.getValue(), geral))
                    .sorted(Comparator.comparingDouble(Linha::ajustado)).toList();
            var ajustado = ajustar(c.acertos, c.respostas, geral);
            assuntos.add(new AssuntoNaDevolutiva(id, nomes.get(id), c.respostas, c.acertos,
                    AnalyticsServico.percentual(c.acertos, c.respostas), ajustado, nivelDe(ajustado), c.daAula,
                    c.deSimulado, subs));
        });
        assuntos.sort(Comparator.comparingDouble(AssuntoNaDevolutiva::ajustado));

        return new Devolutiva(total, acertos, total == 0 ? null : AnalyticsServico.percentual(acertos, total),
                semAssunto, questoesSemAssunto.size(), assuntos,
                paraQuem == null ? List.of() : ondeRevisar(paraQuem, assuntos, geral, agora));
    }

    private static Linha linha(Integer id, String nome, Conta c, double geral) {
        var ajustado = ajustar(c.acertos, c.respostas, geral);
        return new Linha(id, nome, c.respostas, c.acertos, AnalyticsServico.percentual(c.acertos, c.respostas),
                ajustado, nivelDe(ajustado), c.daAula, c.deSimulado);
    }

    /** Uma linha do curso do aluno, com o que há nela e como ele está nela. */
    private record LinhaDoCurso(Integer itemId, Integer moduloId, String modulo, String nome, Integer videoId,
            Integer materialId, Integer questaoId, boolean respondida, Boolean correta) {}

    /** Quantas linhas de cada tipo cabem numa recomendação: é para revisar, não para refazer o curso. */
    private static final int LINHAS_POR_TIPO = 4;

    private static boolean trata(List<br.com.plataforma.taxonomia.EtiquetaComId> etiquetas, Integer assuntoId, Integer subassuntoId, boolean exato) {
        return etiquetas.stream().anyMatch(e -> e.assuntoId().equals(assuntoId)
                && (subassuntoId == null || (exato ? subassuntoId.equals(e.subassuntoId()) : e.subassuntoId() == null)));
    }

    /** Quantos pontos levam material: a tela mostra um assunto por vez, então cabe quase tudo. */
    static final int PONTOS_PARA_REVISAR = 20;

    /**
     * Todo ponto em que o aluno errou, do pior para o melhor, com o que há para estudar nele. Vai
     * no sub-assunto quando o assunto tem; os erros em questão que só tem o assunto ficam num ponto
     * do próprio assunto. Onde não há erro, não há o que revisar.
     *
     * <p>Para cada ponto, primeiro o que há no curso do próprio aluno, com o endereço da linha:
     * os vídeos e os PDFs daquele assunto, as questões dele que ainda não respondeu e as que
     * respondeu e errou. O assunto de cada um é o do conteúdo (ver {@code AssuntoDasLinhas}). Depois,
     * os outros vídeos do acervo sobre o ponto, que podem aparecer bloqueados.
     */
    private List<AnalyticsServico.Recomendacao> ondeRevisar(Identidade ident, List<AssuntoNaDevolutiva> assuntos, double geral, Instant agora) {
        record Ponto(Integer assuntoId, Integer subassuntoId, String rotulo, int erros, double ajustado) {}
        var pontos = new ArrayList<Ponto>();
        for (var a : assuntos) {
            if (a.subassuntos().isEmpty()) {
                pontos.add(new Ponto(a.id(), null, a.nome(), a.respostas() - a.acertos(), a.ajustado()));
                continue;
            }
            for (var s : a.subassuntos()) {
                pontos.add(new Ponto(a.id(), s.id(), s.nome(), s.respostas() - s.acertos(), s.ajustado()));
            }
            // O que sobra do assunto depois dos sub-assuntos: as questões que só têm o assunto.
            var respostas = a.respostas() - a.subassuntos().stream().mapToInt(Linha::respostas).sum();
            var acertos = a.acertos() - a.subassuntos().stream().mapToInt(Linha::acertos).sum();
            if (respostas > 0) {
                pontos.add(new Ponto(a.id(), null, a.nome(), respostas - acertos, ajustar(acertos, respostas, geral)));
            }
        }
        var fracos = pontos.stream()
                .filter(p -> p.erros() > 0)
                .sorted(Comparator.comparingDouble(Ponto::ajustado))
                .limit(PONTOS_PARA_REVISAR)
                .toList();
        if (fracos.isEmpty()) {
            return List.of();
        }

        // O curso do aluno, uma vez só, e o assunto de tudo o que há nele: três consultas.
        var linhas = new ArrayList<LinhaDoCurso>();
        for (var turma : catalogo.conteudoDoAluno(ident, agora)) {
            for (var m : turma.modulos()) {
                for (var sub : m.submodulos()) {
                    for (var i : sub.itens()) {
                        var q = i.questao();
                        linhas.add(new LinhaDoCurso(i.id(), m.id(), m.nome(), i.nome(),
                                q == null ? i.videoId() : null,
                                q == null && i.videoId() == null && i.material() != null ? i.material().materialId() : null,
                                q == null ? null : q.questaoId(), q != null && q.respondida(), q == null ? null : q.correta()));
                    }
                }
            }
        }
        var dosVideos = taxonomia.etiquetasDosVideos(linhas.stream().map(LinhaDoCurso::videoId).filter(java.util.Objects::nonNull).distinct().toList());
        var dosMateriais = taxonomia.etiquetasDosMateriais(linhas.stream().map(LinhaDoCurso::materialId).filter(java.util.Objects::nonNull).distinct().toList());
        var dasQuestoes = taxonomia.etiquetasDasQuestoes(linhas.stream().map(LinhaDoCurso::questaoId).filter(java.util.Objects::nonNull).distinct().toList());
        java.util.function.Function<LinhaDoCurso, List<br.com.plataforma.taxonomia.EtiquetaComId>> etiquetasDa = l ->
                l.questaoId() != null ? dasQuestoes.getOrDefault(l.questaoId(), List.of())
                        : l.videoId() != null ? dosVideos.getOrDefault(l.videoId(), List.of())
                        : l.materialId() != null ? dosMateriais.getOrDefault(l.materialId(), List.of()) : List.of();
        java.util.function.Function<LinhaDoCurso, String> tipoDa = l ->
                l.videoId() != null ? "VIDEO" : l.materialId() != null ? "PDF"
                        : l.questaoId() == null ? null : !l.respondida() ? "QUESTAO" : Boolean.FALSE.equals(l.correta()) ? "ERRO" : null;

        return fracos.stream().map(p -> {
            // Primeiro quem é exatamente do sub-assunto; depois quem é do assunto, sem sub-assunto.
            var doPonto = new ArrayList<LinhaDoCurso>();
            for (var exato : new boolean[] {true, false}) {
                if (!exato && p.subassuntoId() == null) {
                    break;
                }
                linhas.stream().filter(l -> trata(etiquetasDa.apply(l), p.assuntoId(), p.subassuntoId(), exato))
                        .filter(l -> !doPonto.contains(l)).forEach(doPonto::add);
            }
            // O mesmo conteúdo pode estar em várias linhas do curso (a mesma aula em dois módulos, ou
            // em duas turmas do aluno): a recomendação o mostra uma vez só, na primeira linha em que
            // aparece. Na questão, vale a linha que ele já respondeu, que é a que diz se acertou.
            var unicas = new java.util.LinkedHashMap<String, LinhaDoCurso>();
            for (var l : doPonto) {
                var chave = l.questaoId() != null ? "q" + l.questaoId() : l.videoId() != null ? "v" + l.videoId() : "m" + l.materialId();
                unicas.merge(chave, l, (primeira, outra) -> primeira.questaoId() != null && !primeira.respondida() && outra.respondida() ? outra : primeira);
            }
            var noCurso = new ArrayList<AnalyticsServico.LinhaParaRevisar>();
            for (var tipo : List.of("VIDEO", "PDF", "QUESTAO", "ERRO")) {
                unicas.values().stream().filter(l -> tipo.equals(tipoDa.apply(l))).limit(LINHAS_POR_TIPO)
                        .forEach(l -> noCurso.add(new AnalyticsServico.LinhaParaRevisar(tipo, l.itemId(), l.moduloId(), l.modulo(), l.nome())));
            }

            // O que já está no curso dele aparece como linha; aqui fica o resto do acervo.
            var jaNoCurso = doPonto.stream().map(LinhaDoCurso::videoId).filter(java.util.Objects::nonNull).collect(java.util.stream.Collectors.toSet());
            var videos = taxonomia.videosQueExplicam(p.assuntoId(), p.subassuntoId(), 3 + jaNoCurso.size()).stream()
                    .filter(v -> !jaNoCurso.contains(v.getId())).limit(3).toList();
            var liberados = acesso.videosLiberados(ident, videos.stream().map(Video::getId).toList(), agora);
            return new AnalyticsServico.Recomendacao(p.rotulo(), p.erros(),
                    videos.stream().map(v -> AcessoServico.descrever(v, liberados.contains(v.getId()))).toList(), noCurso,
                    p.assuntoId(), p.subassuntoId());
        }).toList();
    }

    // --- as três visões ------------------------------------------------------------

    /** O aluno olhando para si: simulado só entra depois de o resultado sair, como ele o vê. */
    @Transactional
    public Devolutiva minha(Identidade ident, Instant agora) {
        if (!ident.eAluno()) {
            throw new RegraDeNegocio("Esta é a visão do aluno. Para um aluno específico, use o acompanhamento dele.");
        }
        // A questão de gabarito no fim ainda sem correção não entra: certa ou errada, ela contaria o segredo.
        var guardadas = exercicios.comCorrecaoGuardada(ident, agora);
        var respostas = respostasDe(List.of(ident.usuarioId()), true, agora).stream()
                .filter(r -> r.itemId() == null || !guardadas.contains(r.itemId())).toList();
        return montar(respostas, ident, agora);
    }

    /**
     * A devolutiva como o próprio aluno a vê, montada para quem vai escrever a análise dele: só o
     * que já fechou, e com o "onde revisar" do curso dele. A identidade é a do aluno, porque é o
     * curso dele que se percorre; quem pediu já foi conferido por quem chama.
     */
    Devolutiva comoOAlunoVe(Usuario aluno, List<RespostaAvaliada> respostas, Instant agora) {
        var ident = new Identidade(aluno.getId(), aluno.getNome(), aluno.getEmail(), Papel.ALUNO, Canal.PORTAL);
        return montar(respostas, ident, agora);
    }

    /** Só a leitura por assunto destas respostas, sem percorrer o curso de ninguém. */
    Devolutiva semMaterial(List<RespostaAvaliada> respostas, Instant agora) {
        return montar(respostas, null, agora);
    }

    /**
     * O professor olhando para um aluno, na tela: os assuntos como ele os vê (a prova entregue já
     * vale) e, em cada ponto de erro, o que há no curso <i>do aluno</i> para indicar.
     */
    @Transactional
    public Devolutiva doAlunoComMaterial(Identidade ident, String alunoRef, Instant agora) {
        ident.exigirOperador();
        var aluno = contas.resolverAluno(alunoRef);
        return comoOAlunoVe(aluno, respostasDe(List.of(aluno.getId()), false, agora), agora);
    }

    /** O professor olhando para um aluno: vale a prova entregue, mesmo com o simulado aberto. */
    @Transactional
    public Devolutiva doAluno(Identidade ident, String alunoRef, Instant agora) {
        ident.exigirOperador();
        var aluno = contas.resolverAluno(alunoRef);
        return montar(respostasDe(List.of(aluno.getId()), false, agora), null, agora);
    }

    /**
     * Uma questão da aula como a turma respondeu: {@code distribuicao} diz quantos marcaram cada letra
     * (ou cada item, na somatória). No verdadeiro ou falso todos julgam todos os itens, então ela diz
     * quantos <b>erraram</b> cada um.
     */
    public record QuestaoDaAula(
            Integer itemId, String item, String modulo, Integer questaoId, String resumo, String topico,
            String gabarito, int respostas, int acertos, double percentual, Map<String, Integer> distribuicao) {}

    /** {@code alunos}: quantos estão na turma; {@code responderam}: quantos têm ao menos uma resposta. */
    public record DevolutivaDaTurma(
            Integer turmaId, String turma, int alunos, int responderam, Devolutiva geral,
            List<QuestaoDaAula> questoesDaAula) {}

    /** A turma inteira: por assunto, e cada questão da aula com a alternativa que mais enganou. */
    @Transactional
    public DevolutivaDaTurma daTurma(Identidade ident, Turma turma, Instant agora) {
        ident.exigirOperador();
        Set<Integer> alunos = new HashSet<>();
        contas.alunosDaTurma(ident, turma).alunos().forEach(a -> alunos.add(a.id()));
        var respostas = respostasDe(alunos, false, agora);
        var responderam = (int) respostas.stream().map(RespostaAvaliada::alunoId).distinct().count();

        // As questões que a turma vê nas aulas, com o que os alunos dela marcaram.
        record Lugar(EstruturaServico.ItemNaArvore item, String modulo) {}
        var lugares = new ArrayList<Lugar>();
        for (var m : estrutura.arvoreDaTurma(turma, true, false, agora)) {
            for (var s : m.submodulos()) {
                s.itens().stream().filter(i -> i.questao() != null).forEach(i -> lugares.add(new Lugar(i, m.nome())));
            }
        }
        var marcadas = new HashMap<Integer, List<ExerciciosServico.Resposta>>();
        exercicios.respostasNosItens(lugares.stream().map(l -> l.item().id()).toList()).stream()
                .filter(r -> alunos.contains(r.alunoId()))
                .forEach(r -> marcadas.computeIfAbsent(r.itemId(), k -> new ArrayList<>()).add(r));
        var etiquetas = etiquetasDas(lugares.stream().map(l -> l.item().questao().questaoId()).collect(java.util.stream.Collectors.toSet()));

        var questoes = new ArrayList<QuestaoDaAula>();
        for (var l : lugares) {
            var doItem = marcadas.getOrDefault(l.item().id(), List.of());
            var acertos = (int) doItem.stream().filter(ExerciciosServico.Resposta::correta).count();
            var q = em.find(Questao.class, l.item().questao().questaoId());
            var distribuicao = new java.util.TreeMap<String, Integer>();
            if (q != null && q.isVerdadeiroFalso()) {
                q.getAlternativas().forEach(a -> distribuicao.put(q.rotulo(a.getLetra()), 0));
                doItem.stream().flatMap(r -> VerdadeiroFalso.diferentes(r.marcada(), q.getGabaritoVf()).stream())
                        .forEach(errado -> distribuicao.merge(q.rotulo(errado), 1, Integer::sum));
            } else {
                doItem.stream().flatMap(r -> Somatoria.eNumero(r.marcada())
                                ? Somatoria.itens(Integer.parseInt(r.marcada())).stream().map(i -> Somatoria.escrita(Somatoria.valor(i)))
                                : java.util.stream.Stream.of(r.marcada()))
                        .forEach(marcado -> distribuicao.merge(marcado, 1, Integer::sum));
            }
            var e = etiquetas.get(l.item().questao().questaoId());
            questoes.add(new QuestaoDaAula(l.item().id(), l.item().nome(), l.modulo(), l.item().questao().questaoId(),
                    l.item().questao().resumo(), e == null ? null : (e.subassunto() != null ? e.subassunto() : e.assunto()),
                    q == null ? null : q.gabaritoEscrito(), doItem.size(), acertos,
                    AnalyticsServico.percentual(acertos, doItem.size()), distribuicao));
        }
        // As mais erradas primeiro; as que ninguém respondeu ainda vão para o fim.
        questoes.sort(Comparator.comparing((QuestaoDaAula q) -> q.respostas() == 0)
                .thenComparingDouble(QuestaoDaAula::percentual));

        return new DevolutivaDaTurma(turma.getId(), turma.getNome(), alunos.size(), responderam,
                montar(respostas, null, agora), questoes);
    }
}
