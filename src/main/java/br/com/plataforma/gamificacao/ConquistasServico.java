package br.com.plataforma.gamificacao;

import br.com.plataforma.comum.Identidade;
import br.com.plataforma.comum.NaoEncontrado;
import br.com.plataforma.comum.RegraDeNegocio;
import br.com.plataforma.gamificacao.CatalogoDeEmblemas.Nivel;
import br.com.plataforma.gamificacao.CatalogoDeEmblemas.Tipo;
import br.com.plataforma.gamificacao.GuardaRoupa.Edicao;
import br.com.plataforma.gamificacao.GuardaRoupa.Visual;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.sql.Timestamp;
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
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

/**
 * Os emblemas e o avatar do aluno. As regras estão em {@link CatalogoDeEmblemas},
 * {@link CalculoDosEmblemas} e {@link GuardaRoupa}; aqui se lê o banco e se grava o que ele
 * ganhou.
 *
 * <p>Emblema ganho fica gravado ({@code emblemas_do_aluno}) e só sobe de nível: conteúdo novo
 * posto depois no capítulo, ou uma semana perdida, não tiram nada de ninguém.
 */
@Service
public class ConquistasServico {

    /** Quantos emblemas o aluno expõe na mesa da sala. */
    static final int TAMANHO_DA_VITRINE = 3;

    @PersistenceContext
    private EntityManager em;

    private final JdbcTemplate jdbc;
    private final OfensivaServico ofensiva;
    private final ObjectMapper json;

    public ConquistasServico(JdbcTemplate jdbc, OfensivaServico ofensiva, ObjectMapper json) {
        this.jdbc = jdbc;
        this.ofensiva = ofensiva;
        this.json = json;
    }

    /**
     * Um emblema ganho. {@code moduloId} e {@code icone}: o desenho do capítulo quando ainda não
     * há arte; {@code arteVersao}: a arte que o professor subiu (nulo: sem arte).
     */
    public record Emblema(String codigo, Tipo tipo, String nome, String descricao, Nivel nivel,
            Instant conquistadoEm, boolean novo, Integer moduloId, String icone, String camada, Long arteVersao) {}

    /** Um emblema ainda por ganhar, com o caminho até ele. */
    public record Meta(String codigo, Tipo tipo, String nome, String comoGanhar, int feitas, int total,
            Integer moduloId, String icone, String camada, Long arteVersao) {}

    public record EdicaoDaPeca(Edicao edicao, boolean liberada, String comoGanhar) {}

    public record PecaDoAluno(String id, GuardaRoupa.Lugar lugar, String nome, int semanas, boolean liberada,
            List<EdicaoDaPeca> edicoes) {}

    public record Avatar(Visual visual, List<String> vitrine) {}

    /** A tela de conquistas: o que ele tem, o que vem, o guarda-roupa e o avatar. */
    public record Conquistas(int cumpridas, int recorde, List<Emblema> emblemas, List<Meta> proximos,
            List<PecaDoAluno> guardaRoupa, Avatar avatar, String proximaPeca) {}

    // --- conquistas do aluno ---------------------------------------------------------------

    @Transactional
    public Conquistas doAluno(Identidade ident, Instant agora) {
        if (!ident.eAluno()) {
            throw new RegraDeNegocio("Conquistas são do aluno. Para ver como fica, use a prévia do aluno.");
        }
        var aluno = ident.usuarioId();
        var ofensivaDele = ofensiva.calcular(Set.of(aluno), agora).get(aluno);
        int cumpridas = ofensivaDele == null ? 0 : ofensivaDele.cumpridas();
        int recorde = ofensivaDele == null ? 0 : ofensivaDele.recorde();

        var capitulos = ident.emPrevia() ? List.<CapituloLido>of() : capitulos(aluno);
        var linhasDe = capitulos.stream().flatMap(c -> c.capitulo().linhas().stream())
                .map(l -> new OfensivaServico.Linha(l.id(), 0, l.questao(), l.criadaEm(), false)).toList();
        var concluidas = ofensiva.concluidos(Set.of(aluno), linhasDe).getOrDefault(aluno, Map.of());
        var acertos = acertos(aluno, linhasDe.stream().filter(OfensivaServico.Linha::questao).map(OfensivaServico.Linha::id).toList());
        var calculo = CalculoDosEmblemas.calcular(capitulos.stream().map(CapituloLido::capitulo).toList(),
                concluidas, acertos, cumpridas, recorde);

        var gravados = ident.emPrevia() ? Map.<String, Gravado>of() : gravar(aluno, calculo.emblemas(), agora);
        var artes = versoesDasArtes();
        var porModulo = capitulos.stream().collect(Collectors.toMap(c -> c.capitulo().moduloId(), c -> c, (a, b) -> a));

        var emblemas = new ArrayList<Emblema>();
        gravados.forEach((codigo, g) -> emblemas.add(emblema(codigo, g.nivel(), g.em(), g.visto() == null, porModulo, artes)));
        emblemas.sort(Comparator.comparing(Emblema::conquistadoEm).reversed());

        var proximos = metas(calculo, gravados.keySet(), porModulo, artes, cumpridas, recorde);
        return new Conquistas(cumpridas, recorde, emblemas, proximos, guardaRoupa(cumpridas, recorde),
                avatar(aluno), proximaPeca(cumpridas));
    }

    /** O aluno viu os emblemas novos: a comemoração não se repete. */
    @Transactional
    public void marcarVistos(Identidade ident, Instant agora) {
        ident.exigirQueGrave("marcar emblemas como vistos");
        jdbc.update("UPDATE emblemas_do_aluno SET visto_em = ? WHERE usuario_id = ? AND visto_em IS NULL",
                Timestamp.from(agora), ident.usuarioId());
    }

    private record CapituloLido(CalculoDosEmblemas.Capitulo capitulo, String icone) {}

    private record Gravado(Nivel nivel, Instant em, Instant visto) {}

    /** Grava o que subiu e devolve tudo o que ele tem (o que já tinha e não está mais na conta também). */
    private Map<String, Gravado> gravar(int aluno, Map<String, Nivel> agoraTem, Instant agora) {
        var tinha = new LinkedHashMap<String, Gravado>();
        jdbc.query("SELECT codigo, nivel, conquistado_em, visto_em FROM emblemas_do_aluno WHERE usuario_id = ?",
                rs -> {
                    var visto = rs.getTimestamp("visto_em");
                    tinha.put(rs.getString("codigo"), new Gravado(Nivel.valueOf(rs.getString("nivel")),
                            rs.getTimestamp("conquistado_em").toInstant(), visto == null ? null : visto.toInstant()));
                }, aluno);
        agoraTem.forEach((codigo, nivel) -> {
            var antes = tinha.get(codigo);
            if (antes == null) {
                jdbc.update("""
                        INSERT INTO emblemas_do_aluno (usuario_id, codigo, nivel, conquistado_em, atualizado_em)
                        VALUES (?, ?, ?, ?, ?) ON CONFLICT (usuario_id, codigo) DO NOTHING""",
                        aluno, codigo, nivel.name(), Timestamp.from(agora), Timestamp.from(agora));
                tinha.put(codigo, new Gravado(nivel, agora, null));
            } else if (nivel.acimaDe(antes.nivel())) {
                // Subiu de nível: comemora de novo.
                jdbc.update("""
                        UPDATE emblemas_do_aluno SET nivel = ?, atualizado_em = ?, visto_em = NULL
                         WHERE usuario_id = ? AND codigo = ?""",
                        nivel.name(), Timestamp.from(agora), aluno, codigo);
                tinha.put(codigo, new Gravado(nivel, antes.em(), null));
            }
        });
        return tinha;
    }

    private Emblema emblema(String codigo, Nivel nivel, Instant em, boolean novo, Map<Integer, CapituloLido> porModulo,
            Map<String, Long> artes) {
        var arte = artes.get(codigo);
        if (codigo.startsWith("CAP-")) {
            var moduloId = Integer.parseInt(codigo.substring(4));
            var lido = porModulo.get(moduloId);
            var nome = lido != null ? lido.capitulo().nome() : nomeDoModulo(moduloId);
            var camada = CatalogoDeEmblemas.camadaDo(nome).map(CatalogoDeEmblemas.Camada::letra).orElse(null);
            return new Emblema(codigo, Tipo.CAPITULO, nome, descricaoDoCapitulo(nivel), nivel, em, novo, moduloId,
                    lido == null ? iconeDoModulo(moduloId) : lido.icone(), camada, arte);
        }
        var camada = CatalogoDeEmblemas.CAMADAS.stream().filter(c -> c.codigo().equals(codigo)).findFirst();
        if (camada.isPresent()) {
            var c = camada.get();
            return new Emblema(codigo, Tipo.CAMADA, c.nome(), "Fechou os %d capítulos da camada %s. %s."
                    .formatted(c.capitulos(), c.letra(), c.conteudo()), nivel, em, novo, null, null, c.letra(), arte);
        }
        var marco = CatalogoDeEmblemas.MARCOS.stream().filter(m -> m.codigo().equals(codigo)).findFirst().orElseThrow();
        return new Emblema(codigo, Tipo.OFENSIVA, marco.nome(), marco.descricao(), nivel, em, novo, null, null, null, arte);
    }

    static String descricaoDoCapitulo(Nivel nivel) {
        return switch (nivel) {
            case BRONZE -> "Fechou o capítulo.";
            case PRATA -> "Fechou o capítulo no prazo.";
            case OURO -> "Fechou no prazo e acertou %d%% ou mais das questões."
                    .formatted(Math.round(CatalogoDeEmblemas.ACERTO_DO_OURO * 100));
            case UNICO -> "";
        };
    }

    /** O que vem: capítulos em andamento, camadas e o próximo marco da ofensiva. */
    private List<Meta> metas(CalculoDosEmblemas.Resultado calculo, Set<String> tem, Map<Integer, CapituloLido> porModulo,
            Map<String, Long> artes, int cumpridas, int recorde) {
        var metas = new ArrayList<Meta>();
        for (var a : calculo.capitulos()) {
            var codigo = CatalogoDeEmblemas.codigoDoModulo(a.moduloId());
            if (tem.contains(codigo)) {
                continue;
            }
            var camada = CatalogoDeEmblemas.camadaDo(a.nome()).map(CatalogoDeEmblemas.Camada::letra).orElse(null);
            metas.add(new Meta(codigo, Tipo.CAPITULO, a.nome(),
                    "Termine o que conta do capítulo. No prazo da agenda vale prata; acertando %d%% das questões, ouro."
                            .formatted(Math.round(CatalogoDeEmblemas.ACERTO_DO_OURO * 100)),
                    a.feitas(), a.total(), a.moduloId(), porModulo.get(a.moduloId()).icone(), camada, artes.get(codigo)));
        }
        metas.sort(Comparator.comparingDouble((Meta m) -> -(double) m.feitas() / Math.max(1, m.total())));

        var fechadosPorCamada = new HashMap<String, Integer>();
        tem.stream().filter(c -> c.startsWith("CAP-")).forEach(c -> {
            var lido = porModulo.get(Integer.parseInt(c.substring(4)));
            if (lido != null) {
                CatalogoDeEmblemas.camadaDo(lido.capitulo().nome())
                        .ifPresent(k -> fechadosPorCamada.merge(k.letra(), 1, Integer::sum));
            }
        });
        var letrasDoAluno = porModulo.values().stream()
                .map(l -> CatalogoDeEmblemas.camadaDo(l.capitulo().nome()))
                .flatMap(java.util.Optional::stream).map(CatalogoDeEmblemas.Camada::letra).collect(Collectors.toSet());
        for (var c : CatalogoDeEmblemas.CAMADAS) {
            if (!tem.contains(c.codigo()) && letrasDoAluno.contains(c.letra())) {
                metas.add(new Meta(c.codigo(), Tipo.CAMADA, c.nome(),
                        "Feche os %d capítulos da camada %s.".formatted(c.capitulos(), c.letra()),
                        Math.min(c.capitulos(), fechadosPorCamada.getOrDefault(c.letra(), 0)), c.capitulos(),
                        null, null, c.letra(), artes.get(c.codigo())));
            }
        }
        CatalogoDeEmblemas.MARCOS.stream().filter(m -> !tem.contains(m.codigo())).findFirst().ifPresent(m -> metas.add(
                new Meta(m.codigo(), Tipo.OFENSIVA, m.nome(), m.seguidas()
                        ? "Cumpra %d semanas seguidas da ofensiva.".formatted(m.semanas())
                        : "Cumpra a meta de uma semana da ofensiva.",
                        Math.min(m.semanas(), m.seguidas() ? recorde : cumpridas), m.semanas(), null, null, null,
                        artes.get(m.codigo()))));
        return metas;
    }

    // --- guarda-roupa e avatar ---------------------------------------------------------------

    static List<PecaDoAluno> guardaRoupa(int cumpridas, int recorde) {
        return GuardaRoupa.PECAS.stream().map(p -> new PecaDoAluno(p.id(), p.lugar(), p.nome(), p.semanas(),
                p.liberada(Edicao.PADRAO, cumpridas, recorde), List.of(
                        new EdicaoDaPeca(Edicao.VETERANO, p.liberada(Edicao.VETERANO, cumpridas, recorde),
                                "%d semanas cumpridas no total.".formatted(p.semanasDoVeterano())),
                        new EdicaoDaPeca(Edicao.CHAMA, p.liberada(Edicao.CHAMA, cumpridas, recorde),
                                "Recorde de %d semanas seguidas na ofensiva.".formatted(p.recordeDaChama())))))
                .toList();
    }

    /** "Na próxima semana cumprida: Jaleco." Nulo quando a trilha acabou. */
    static String proximaPeca(int cumpridas) {
        return GuardaRoupa.PECAS.stream().filter(p -> p.semanas() > cumpridas).findFirst()
                .map(p -> p.nome() + (p.semanas() == cumpridas + 1 ? " na próxima semana cumprida"
                        : " com %d semanas cumpridas".formatted(p.semanas())))
                .orElse(null);
    }

    public Avatar avatar(int usuarioId) {
        var linhas = jdbc.query("SELECT visual::text, vitrine::text FROM avatares WHERE usuario_id = ?",
                (rs, i) -> new Avatar(lerVisual(rs.getString(1)), lerVitrine(rs.getString(2))), usuarioId);
        return linhas.isEmpty() ? new Avatar(Visual.INICIAL, List.of()) : linhas.getFirst();
    }

    @Transactional
    public Avatar salvarAvatar(Identidade ident, Visual visual, List<String> vitrine, Instant agora) {
        ident.exigirQueGrave("vestir o avatar");
        if (!ident.eAluno()) {
            throw new RegraDeNegocio("O avatar da sala é do aluno.");
        }
        var aluno = ident.usuarioId();
        var ofensivaDele = ofensiva.calcular(Set.of(aluno), agora).get(aluno);
        GuardaRoupa.validar(visual, ofensivaDele == null ? 0 : ofensivaDele.cumpridas(),
                ofensivaDele == null ? 0 : ofensivaDele.recorde());
        var expostos = vitrine == null ? List.<String>of() : vitrine.stream().distinct().toList();
        if (expostos.size() > TAMANHO_DA_VITRINE) {
            throw new RegraDeNegocio("A mesa expõe até %d emblemas.".formatted(TAMANHO_DA_VITRINE));
        }
        if (!expostos.isEmpty()) {
            var tem = new HashSet<>(jdbc.queryForList(
                    "SELECT codigo FROM emblemas_do_aluno WHERE usuario_id = ?", String.class, aluno));
            var falta = expostos.stream().filter(c -> !tem.contains(c)).toList();
            if (!falta.isEmpty()) {
                throw new RegraDeNegocio("Você ainda não tem: %s.".formatted(String.join(", ", falta)));
            }
        }
        jdbc.update("""
                INSERT INTO avatares (usuario_id, visual, vitrine, atualizado_em) VALUES (?, ?::jsonb, ?::jsonb, ?)
                ON CONFLICT (usuario_id) DO UPDATE SET visual = EXCLUDED.visual, vitrine = EXCLUDED.vitrine,
                                                       atualizado_em = EXCLUDED.atualizado_em""",
                aluno, json.writeValueAsString(visual), json.writeValueAsString(expostos), Timestamp.from(agora));
        return new Avatar(visual, expostos);
    }

    /** O emblema exposto na mesa, como a sala o desenha. */
    public record NaVitrine(String codigo, Tipo tipo, String nome, Nivel nivel, Integer moduloId, String icone,
            String camada, Long arteVersao) {}

    public record NaSala(Visual visual, List<NaVitrine> vitrine) {}

    /** O avatar e a vitrine de cada um, para a sala, numa leitura para todos. */
    @Transactional(readOnly = true)
    public Map<Integer, NaSala> naSala(Collection<Integer> usuarios) {
        var resultado = new HashMap<Integer, NaSala>();
        if (usuarios.isEmpty()) {
            return resultado;
        }
        var ids = usuarios.stream().map(String::valueOf).collect(Collectors.joining(","));
        var niveis = new HashMap<Integer, Map<String, Nivel>>();
        jdbc.query("SELECT usuario_id, codigo, nivel FROM emblemas_do_aluno WHERE usuario_id = ANY (?::int[])",
                rs -> {
                    niveis.computeIfAbsent(rs.getInt(1), u -> new HashMap<>())
                            .put(rs.getString(2), Nivel.valueOf(rs.getString(3)));
                }, "{" + ids + "}");
        var artes = versoesDasArtes();
        jdbc.query("SELECT usuario_id, visual::text, vitrine::text FROM avatares WHERE usuario_id = ANY (?::int[])",
                rs -> {
                    var id = rs.getInt(1);
                    var dele = niveis.getOrDefault(id, Map.of());
                    var vitrine = lerVitrine(rs.getString(3)).stream().filter(dele::containsKey)
                            .map(c -> naVitrine(c, dele.get(c), artes)).toList();
                    resultado.put(id, new NaSala(lerVisual(rs.getString(2)), vitrine));
                }, "{" + ids + "}");
        usuarios.forEach(u -> resultado.putIfAbsent(u, new NaSala(Visual.INICIAL, List.of())));
        return resultado;
    }

    private NaVitrine naVitrine(String codigo, Nivel nivel, Map<String, Long> artes) {
        var e = emblema(codigo, nivel, Instant.EPOCH, false, Map.of(), artes);
        return new NaVitrine(codigo, e.tipo(), e.nome(), nivel, e.moduloId(), e.icone(), e.camada(), e.arteVersao());
    }

    private Visual lerVisual(String texto) {
        try {
            var v = json.readValue(texto, Visual.class);
            return v.roupa() == null || v.pele() == null ? Visual.INICIAL : v;
        } catch (RuntimeException e) {
            return Visual.INICIAL;
        }
    }

    private List<String> lerVitrine(String texto) {
        try {
            return List.of(json.readValue(texto, String[].class));
        } catch (RuntimeException e) {
            return List.of();
        }
    }

    // --- arte dos emblemas -----------------------------------------------------------------

    public record Arte(String tipo, byte[] imagem) {}

    /** Um emblema, para a tela do professor que sobe as artes. */
    public record EmblemaDoCatalogo(String codigo, Tipo tipo, String nome, String descricao, Integer moduloId,
            String icone, String camada, Long arteVersao) {}

    /** Todos os emblemas que existem: um por módulo vivo (o capítulo), as camadas e os marcos. */
    @Transactional(readOnly = true)
    public List<EmblemaDoCatalogo> catalogo(Identidade ident) {
        ident.exigirOperador();
        var artes = versoesDasArtes();
        var lista = new ArrayList<EmblemaDoCatalogo>();
        jdbc.query("SELECT id, nome, icone FROM modules WHERE removido_em IS NULL ORDER BY nome", rs -> {
            var nome = rs.getString(2);
            var codigo = CatalogoDeEmblemas.codigoDoModulo(rs.getInt(1));
            lista.add(new EmblemaDoCatalogo(codigo, Tipo.CAPITULO, nome,
                    "Bronze: fechou. Prata: no prazo. Ouro: no prazo e 80% de acerto.", rs.getInt(1), rs.getString(3),
                    CatalogoDeEmblemas.camadaDo(nome).map(CatalogoDeEmblemas.Camada::letra).orElse(null), artes.get(codigo)));
        });
        CatalogoDeEmblemas.CAMADAS.forEach(c -> lista.add(new EmblemaDoCatalogo(c.codigo(), Tipo.CAMADA, c.nome(),
                "Camada %s: %s.".formatted(c.letra(), c.conteudo()), null, null, c.letra(), artes.get(c.codigo()))));
        CatalogoDeEmblemas.MARCOS.forEach(m -> lista.add(new EmblemaDoCatalogo(m.codigo(), Tipo.OFENSIVA, m.nome(),
                m.descricao(), null, null, null, artes.get(m.codigo()))));
        return lista;
    }

    private static final int LIMITE_DA_ARTE = 1024 * 1024;

    @Transactional
    public Long definirArte(Identidade ident, String codigo, byte[] imagem, Instant agora) {
        ident.exigirOperador();
        if (!CatalogoDeEmblemas.codigoValido(codigo)) {
            throw new NaoEncontrado("Emblema '%s' não existe.".formatted(codigo));
        }
        if (imagem.length > LIMITE_DA_ARTE) {
            throw new RegraDeNegocio("A imagem tem %d KB; o limite é %d KB. Envie uma imagem menor."
                    .formatted(imagem.length / 1024, LIMITE_DA_ARTE / 1024));
        }
        var tipo = br.com.plataforma.questoes.FigurasServico.tipoDaImagem(imagem);
        jdbc.update("""
                INSERT INTO emblemas_arte (codigo, imagem, tipo, atualizado_em, por_id) VALUES (?, ?, ?, ?, ?)
                ON CONFLICT (codigo) DO UPDATE SET imagem = EXCLUDED.imagem, tipo = EXCLUDED.tipo,
                                                   atualizado_em = EXCLUDED.atualizado_em, por_id = EXCLUDED.por_id""",
                codigo, imagem, tipo, Timestamp.from(agora), ident.usuarioId());
        return agora.toEpochMilli();
    }

    @Transactional
    public void removerArte(Identidade ident, String codigo) {
        ident.exigirOperador();
        jdbc.update("DELETE FROM emblemas_arte WHERE codigo = ?", codigo);
    }

    /** A arte de um emblema. Não é segredo de ninguém: qualquer sessão a vê (é o que a sala mostra). */
    @Transactional(readOnly = true)
    public Arte arte(String codigo) {
        var linhas = jdbc.query("SELECT tipo, imagem FROM emblemas_arte WHERE codigo = ?",
                (rs, i) -> new Arte(rs.getString(1), rs.getBytes(2)), codigo);
        if (linhas.isEmpty()) {
            throw new NaoEncontrado("Este emblema não tem arte.");
        }
        return linhas.getFirst();
    }

    private Map<String, Long> versoesDasArtes() {
        var mapa = new HashMap<String, Long>();
        jdbc.query("SELECT codigo, atualizado_em FROM emblemas_arte",
                rs -> {
                    mapa.put(rs.getString(1), rs.getTimestamp(2).toInstant().toEpochMilli());
                });
        return mapa;
    }

    // --- leitura dos capítulos ---------------------------------------------------------------

    /**
     * Os módulos das turmas do aluno, cada um com as linhas que fecham o capítulo: as dos
     * sub-módulos que contam para a ofensiva ou, sem nenhum marcado, todas as publicadas.
     */
    private List<CapituloLido> capitulos(int aluno) {
        var turmas = ofensiva.matriculas(Set.of(aluno)).stream().map(OfensivaServico.Matricula::turmaId)
                .collect(Collectors.toSet());
        if (turmas.isEmpty()) {
            return List.of();
        }
        record Mod(int id, String nome, String icone) {}
        var modulos = new LinkedHashMap<Integer, Mod>();
        var turmasDoModulo = new HashMap<Integer, Set<Integer>>();
        @SuppressWarnings("unchecked")
        List<Object[]> lidos = em.createNativeQuery("""
                SELECT m.id, m.nome, m.icone, mc.turma_id
                  FROM modules m JOIN module_classes mc ON mc.modulo_id = m.id
                 WHERE m.removido_em IS NULL AND mc.turma_id IN (:turmas)
                 ORDER BY m.ordem, m.id""").setParameter("turmas", turmas).getResultList();
        for (var l : lidos) {
            var id = ((Number) l[0]).intValue();
            modulos.putIfAbsent(id, new Mod(id, (String) l[1], (String) l[2]));
            turmasDoModulo.computeIfAbsent(id, i -> new HashSet<>()).add(((Number) l[3]).intValue());
        }
        if (modulos.isEmpty()) {
            return List.of();
        }

        record LinhaLida(int id, int moduloId, boolean questao, Instant criada, boolean conta, boolean videoaula) {}
        @SuppressWarnings("unchecked")
        List<Object[]> brutas = em.createNativeQuery("""
                SELECT i.id, s.modulo_id, i.questao_id IS NOT NULL, i.criado_em, s.conta_para_ofensiva,
                       i.video_id IS NOT NULL AND i.questao_id IS NULL
                  FROM items i
                  JOIN submodules s ON s.id = i.submodulo_id AND s.removido_em IS NULL
                  LEFT JOIN questions q ON q.id = i.questao_id
                 WHERE i.removido_em IS NULL AND i.status = 'PUBLICADO' AND s.modulo_id IN (:modulos)
                   AND (i.video_id IS NOT NULL OR i.material_id IS NOT NULL OR i.questao_id IS NOT NULL)
                   AND (i.questao_id IS NULL OR q.status = 'PUBLICADO')""")
                .setParameter("modulos", modulos.keySet()).getResultList();
        var linhas = brutas.stream().map(l -> new LinhaLida(((Number) l[0]).intValue(), ((Number) l[1]).intValue(),
                (Boolean) l[2], OfensivaServico.instante(l[3]), (Boolean) l[4], (Boolean) l[5])).toList();
        var presenciais = ofensiva.semVideoaula(turmas);
        var restricoes = ofensiva.restricoes(linhas.stream().map(LinhaLida::id).toList());

        // O prazo do capítulo: o fim do último período dele na agenda das turmas do aluno.
        var prazos = new HashMap<Integer, Instant>();
        for (var e : ofensiva.eventos(turmas)) {
            var prazo = new CalculoDaOfensiva.Periodo(e.moduloId(), e.modulo(), e.inicio(), e.fim(), List.of()).prazo();
            prazos.merge(e.moduloId(), prazo, (a, b) -> a.isAfter(b) ? a : b);
        }

        var capitulos = new ArrayList<CapituloLido>();
        for (var m : modulos.values()) {
            var turmasDele = new HashSet<>(turmasDoModulo.get(m.id()));
            turmasDele.retainAll(turmas);
            var visiveis = linhas.stream()
                    .filter(l -> l.moduloId() == m.id())
                    .filter(l -> turmasDele.stream().anyMatch(t ->
                            (!restricoes.containsKey(l.id()) || restricoes.get(l.id()).contains(t))
                                    && (!l.videoaula() || !presenciais.contains(t))))
                    .toList();
            var contam = visiveis.stream().filter(LinhaLida::conta).toList();
            var doCapitulo = (contam.isEmpty() ? visiveis : contam).stream()
                    .map(l -> new CalculoDosEmblemas.Linha(l.id(), l.questao(), l.criada())).toList();
            capitulos.add(new CapituloLido(new CalculoDosEmblemas.Capitulo(m.id(), m.nome(), doCapitulo,
                    prazos.get(m.id())), m.icone()));
        }
        return capitulos;
    }

    private Map<Integer, Boolean> acertos(int aluno, List<Integer> questoes) {
        if (questoes.isEmpty()) {
            return Map.of();
        }
        var mapa = new HashMap<Integer, Boolean>();
        @SuppressWarnings("unchecked")
        List<Object[]> linhas = em.createNativeQuery("""
                SELECT item_id, correta FROM item_answers WHERE aluno_id = :aluno AND item_id IN (:itens)""")
                .setParameter("aluno", aluno).setParameter("itens", questoes).getResultList();
        for (var l : linhas) {
            mapa.put(((Number) l[0]).intValue(), Boolean.TRUE.equals(l[1]));
        }
        return mapa;
    }

    private String nomeDoModulo(int moduloId) {
        var nomes = jdbc.queryForList("SELECT nome FROM modules WHERE id = ?", String.class, moduloId);
        return nomes.isEmpty() ? "Capítulo" : nomes.getFirst();
    }

    private String iconeDoModulo(int moduloId) {
        var icones = jdbc.queryForList("SELECT icone FROM modules WHERE id = ?", String.class, moduloId);
        return icones.isEmpty() ? null : icones.getFirst();
    }
}
