package br.com.plataforma.agenda;

import br.com.plataforma.aulas.AulasServico;
import br.com.plataforma.catalogo.Turma;
import br.com.plataforma.comum.Categoria;
import br.com.plataforma.comum.Identidade;
import br.com.plataforma.comum.NaoEncontrado;
import br.com.plataforma.comum.RegraDeNegocio;
import br.com.plataforma.comum.Relogio;
import br.com.plataforma.contas.ContasServico;
import br.com.plataforma.estrutura.EstruturaServico;
import br.com.plataforma.simulados.SimuladosServico;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * A agenda (decisão 0012): eventos por turma, que ligam ao conteúdo. O aluno vê os eventos das
 * turmas dele até o fim da semana atual; o que vem depois não aparece. A liberação do conteúdo ligado é do
 * {@link LiberacaoServico}.
 */
@Service
public class AgendaServico {

    /** O que o evento pode abrir. {@code NENHUMA} tira a ligação. */
    public enum TipoDeLigacao { AULA, MODULO, AULA_AO_VIVO, SIMULADO, NENHUMA }

    public record Ligacao(TipoDeLigacao tipo, Integer id) {}

    /** Para onde o clique leva. {@code moduloId} vem junto da aula, que abre dentro do módulo. */
    public record Destino(TipoDeLigacao tipo, Integer id, Integer moduloId, String nome) {}

    public record Resumo(
            Integer eventoId, String titulo, String descricao, String inicioEm, String fimEm, String categoria,
            List<String> turmas, Destino destino, boolean liberado, Origem origem, boolean ajustado) {}

    /**
     * De onde o evento vem. A aula ao vivo e o simulado entram na agenda sozinhos, sem
     * {@code eventoId}: mudam na tela deles.
     */
    public enum Origem { AGENDA, CRONOGRAMA, AULA_AO_VIVO, SIMULADO }

    /** Nulo é "não mexa", menos o fim: quem muda o início diz o fim junto (nulo = sem fim). */
    public record Dados(
            String titulo, String descricao, Instant inicioEm, Instant fimEm, String categoria, List<Turma> turmas,
            Ligacao ligacao) {}

    private final EventoRepositorio eventos;
    private final EstruturaServico estrutura;
    private final AulasServico aulas;
    private final SimuladosServico simulados;
    private final ContasServico contas;

    @PersistenceContext
    private EntityManager em;

    public AgendaServico(EventoRepositorio eventos, EstruturaServico estrutura, AulasServico aulas,
            SimuladosServico simulados, ContasServico contas) {
        this.eventos = eventos;
        this.estrutura = estrutura;
        this.aulas = aulas;
        this.simulados = simulados;
        this.contas = contas;
    }

    // --- leitura -----------------------------------------------------------------

    /** O professor vê tudo; com turma, só os eventos dela. */
    @Transactional(readOnly = true)
    public List<Resumo> listar(Identidade ident, Turma turma, Instant agora) {
        ident.exigirOperador();
        var lista = eventos.findAllByOrderByInicioEmAscIdAsc().stream()
                .filter(e -> turma == null || e.getTurmas().stream().anyMatch(t -> t.getId().equals(turma.getId())))
                .map(e -> resumo(e, agora))
                .toList();
        return comAulasEProvas(lista, turma == null ? null : List.of(turma.getId()), null, null, agora);
    }

    /** Os eventos das turmas do aluno, até o fim do domingo desta semana (horário de Brasília). */
    @Transactional(readOnly = true)
    public List<Resumo> doAluno(Identidade ident, Instant agora) {
        var turmas = contas.turmasDe(ident);
        if (turmas.isEmpty()) {
            return List.of();
        }
        var fimDaSemana = CronogramaServico.segundaDe(agora.atZone(Relogio.BRASILIA).toLocalDate()).plusWeeks(1)
                .atStartOfDay(Relogio.BRASILIA).toInstant();
        return comAulasEProvas(eventos.dasTurmasAte(turmas, fimDaSemana).stream().map(e -> resumo(e, agora)).toList(),
                turmas, ident.emPrevia() ? null : ident.usuarioId(), fimDaSemana, agora);
    }

    /**
     * Junta as aulas ao vivo e os simulados publicados que nenhum evento da lista já abre.
     * {@code turmas} nulo é todas; {@code aluno} alcança também a aula marcada só para ele.
     */
    @SuppressWarnings("unchecked")
    private List<Resumo> comAulasEProvas(List<Resumo> daAgenda, List<Integer> turmas, Integer aluno, Instant ate,
            Instant agora) {
        var linhas = (List<Object[]>) em.createNativeQuery("""
                SELECT 'AULA_AO_VIVO', a.id, a.titulo, a.descricao, a.inicio_em,
                       a.inicio_em + a.minutos * interval '1 minute', a.categoria,
                       (SELECT string_agg(c.nome, '|' ORDER BY c.nome) FROM live_class_classes x
                          JOIN classes c ON c.id = x.turma_id AND c.removido_em IS NULL WHERE x.aula_id = a.id)
                  FROM live_classes a
                 WHERE a.removido_em IS NULL AND a.status = 'PUBLICADO' AND a.inicio_em < :ate
                   AND (:todas OR EXISTS (SELECT 1 FROM live_class_classes x WHERE x.aula_id = a.id AND x.turma_id IN (:turmas))
                        OR EXISTS (SELECT 1 FROM live_class_students x WHERE x.aula_id = a.id AND x.usuario_id = :aluno))
                UNION ALL
                SELECT 'SIMULADO', s.id, s.titulo, NULL, s.abre_em, s.fecha_em, s.categoria,
                       (SELECT string_agg(c.nome, '|' ORDER BY c.nome) FROM exam_classes x
                          JOIN classes c ON c.id = x.turma_id AND c.removido_em IS NULL WHERE x.simulado_id = s.id)
                  FROM exams s
                 WHERE s.removido_em IS NULL AND s.status = 'PUBLICADO' AND s.abre_em < :ate
                   AND (:todas OR EXISTS (SELECT 1 FROM exam_classes x WHERE x.simulado_id = s.id AND x.turma_id IN (:turmas)))""")
                .setParameter("ate", ate == null ? Instant.parse("9999-01-01T00:00:00Z") : ate)
                .setParameter("todas", turmas == null).setParameter("turmas", turmas == null ? List.of(-1) : turmas)
                .setParameter("aluno", aluno == null ? -1 : aluno).getResultList();
        var lista = new ArrayList<>(daAgenda);
        for (var l : linhas) {
            var tipo = TipoDeLigacao.valueOf((String) l[0]);
            var id = ((Number) l[1]).intValue();
            if (daAgenda.stream().anyMatch(e -> e.destino() != null && e.destino().tipo() == tipo && e.destino().id() == id)) {
                continue;
            }
            var inicio = LiberacaoServico.instante(l[4]);
            lista.add(new Resumo(null, (String) l[2], (String) l[3], Relogio.iso(inicio),
                    l[5] == null ? null : Relogio.iso(LiberacaoServico.instante(l[5])), (String) l[6],
                    l[7] == null ? List.of() : List.of(((String) l[7]).split("\\|")),
                    new Destino(tipo, id, null, (String) l[2]), !agora.isBefore(inicio), Origem.valueOf(tipo.name()), false));
        }
        lista.sort(Comparator.comparing(e -> java.time.OffsetDateTime.parse(e.inicioEm()).toInstant()));
        return lista;
    }

    @Transactional(readOnly = true)
    public Evento exigir(String referencia) {
        var texto = referencia == null ? "" : referencia.strip();
        var achado = !texto.isEmpty() && texto.length() <= 9 && texto.chars().allMatch(Character::isDigit)
                ? eventos.findById(Integer.parseInt(texto)) : java.util.Optional.<Evento>empty();
        return achado.orElseThrow(() -> new NaoEncontrado("Evento '%s' não existe na agenda.".formatted(referencia)));
    }

    private Resumo resumo(Evento e, Instant agora) {
        var destino = destino(e);
        // O evento do cronograma leva o nome que o módulo tem hoje, a não ser que o tenham mudado à mão.
        var titulo = e.eDoCronograma() && !e.isAjustado() && destino != null ? destino.nome() : e.getTitulo();
        return new Resumo(e.getId(), titulo, e.getDescricao(), Relogio.iso(e.getInicioEm()),
                e.getFimEm() == null ? null : Relogio.iso(e.getFimEm()), e.getCategoria(),
                e.getTurmas().stream().map(Turma::getNome).toList(), destino, !agora.isBefore(e.getInicioEm()),
                e.eDoCronograma() ? Origem.CRONOGRAMA : Origem.AGENDA, e.isAjustado());
    }

    /** O conteúdo ligado, com o nome de hoje. Removido depois, o evento fica sem destino. */
    private Destino destino(Evento e) {
        try {
            if (e.getItemId() != null) {
                return estrutura.item(e.getItemId()).map(i -> new Destino(TipoDeLigacao.AULA, i.getId(),
                        i.getSubmodulo().getModulo() == null ? null : i.getSubmodulo().getModulo().getId(), i.getNome()))
                        .orElse(null);
            }
            if (e.getModuloId() != null) {
                return estrutura.modulo(e.getModuloId())
                        .map(m -> new Destino(TipoDeLigacao.MODULO, m.getId(), m.getId(), m.getNome())).orElse(null);
            }
            if (e.getAulaId() != null) {
                var a = aulas.exigir(String.valueOf(e.getAulaId()));
                return new Destino(TipoDeLigacao.AULA_AO_VIVO, a.getId(), null, a.getTitulo());
            }
            if (e.getSimuladoId() != null) {
                var s = simulados.resolver(String.valueOf(e.getSimuladoId()));
                return new Destino(TipoDeLigacao.SIMULADO, s.getId(), null, s.getTitulo());
            }
        } catch (NaoEncontrado removido) {
            return null;
        }
        return null;
    }

    // --- escrita -------------------------------------------------------------------

    @Transactional
    public Resumo criar(Identidade ident, Dados d, Instant agora) {
        ident.exigirOperador();
        if (d.inicioEm() == null) {
            throw new RegraDeNegocio("O evento precisa de dia e hora.");
        }
        var e = new Evento(ident.usuarioId());
        aplicar(e, d);
        if (e.getTitulo() == null) {
            throw new RegraDeNegocio("O evento precisa de um título, ex.: 'Aula 2 - Estequiometria'.");
        }
        if (e.getTurmas().isEmpty()) {
            throw new RegraDeNegocio("Diga para que turmas o evento vale.");
        }
        e.tocar(ident);
        return resumo(eventos.save(e), agora);
    }

    @Transactional
    public Resumo editar(Identidade ident, String referencia, Dados d, Instant agora) {
        ident.exigirOperador();
        var e = exigir(referencia);
        if (e.eDoCronograma()) {
            exigirSoAjuste(e, d);
            e.ajustar();
        }
        aplicar(e, d);
        if (e.getTurmas().isEmpty()) {
            throw new RegraDeNegocio("Diga para que turmas o evento vale.");
        }
        e.tocar(ident);
        return resumo(eventos.save(e), agora);
    }

    /** O evento do cronograma é de uma turma e de um assunto: aqui se muda só o horário e o texto. */
    private void exigirSoAjuste(Evento e, Dados d) {
        var mesmasTurmas = d.turmas() == null || (d.turmas().size() == 1
                && d.turmas().getFirst().getId().equals(e.getTurmas().getFirst().getId()));
        var l = d.ligacao();
        var mesmoConteudo = l == null || (e.getModuloId() == null
                ? l.tipo() == null || l.tipo() == TipoDeLigacao.NENHUMA
                : l.tipo() == TipoDeLigacao.MODULO && e.getModuloId().equals(l.id()));
        if (!mesmasTurmas || !mesmoConteudo) {
            throw new RegraDeNegocio("Esta aula vem do cronograma: aqui muda só o horário dela em %s. O assunto da semana se troca no cronograma."
                    .formatted(e.getTurmas().getFirst().getNome()));
        }
    }

    public record Removido(Integer eventoId, String titulo, boolean reversivel) {}

    @Transactional
    public Removido remover(Identidade ident, String referencia) {
        ident.exigirOperador();
        var e = exigir(referencia);
        if (e.eDoCronograma()) {
            e.ajustar();
        }
        e.remover(ident);
        eventos.save(e);
        return new Removido(e.getId(), e.getTitulo(), true);
    }

    private void aplicar(Evento e, Dados d) {
        if (d.titulo() != null) {
            var titulo = d.titulo().strip();
            if (titulo.isEmpty() || titulo.length() > 200) {
                throw new RegraDeNegocio("O título do evento vai de 1 a 200 letras.");
            }
            e.mudarTitulo(titulo);
        }
        if (d.descricao() != null) {
            e.mudarDescricao(d.descricao().isBlank() ? null : d.descricao().strip());
        }
        if (d.inicioEm() != null) {
            if (d.fimEm() != null && d.fimEm().isBefore(d.inicioEm())) {
                throw new RegraDeNegocio("O fim do evento precisa vir depois do início.");
            }
            e.mudarHorario(d.inicioEm(), d.fimEm());
        }
        if (d.categoria() != null) {
            e.mudarCategoria(Categoria.limpar(d.categoria()));
        }
        if (d.turmas() != null) {
            var unicas = new LinkedHashMap<Integer, Turma>();
            d.turmas().forEach(t -> unicas.putIfAbsent(t.getId(), t));
            e.getTurmas().clear();
            e.getTurmas().addAll(unicas.values());
        }
        if (d.ligacao() != null) {
            ligar(e, d.ligacao());
        }
    }

    /** Confere que o conteúdo existe antes de ligar: evento apontando para o nada não serve. */
    private void ligar(Evento e, Ligacao l) {
        var tipo = l.tipo() == null ? TipoDeLigacao.NENHUMA : l.tipo();
        if (tipo != TipoDeLigacao.NENHUMA && l.id() == null) {
            throw new RegraDeNegocio("Diga qual %s o evento abre.".formatted(tipo.name().toLowerCase(Locale.ROOT)));
        }
        switch (tipo) {
            case AULA -> {
                estrutura.item(l.id()).orElseThrow(() -> new NaoEncontrado("Aula %d não existe.".formatted(l.id())));
                e.ligar(null, l.id(), null, null);
            }
            case MODULO -> {
                estrutura.modulo(l.id()).orElseThrow(() -> new NaoEncontrado("Módulo %d não existe.".formatted(l.id())));
                e.ligar(l.id(), null, null, null);
            }
            case AULA_AO_VIVO -> e.ligar(null, null, aulas.exigir(String.valueOf(l.id())).getId(), null);
            case SIMULADO -> e.ligar(null, null, null, simulados.resolver(String.valueOf(l.id())).getId());
            case NENHUMA -> e.ligar(null, null, null, null);
        }
    }
}
