package br.com.plataforma.materiais;

import static java.util.stream.Collectors.joining;

import br.com.plataforma.aulas.Aula;
import br.com.plataforma.aulas.AulasServico;
import br.com.plataforma.catalogo.Turma;
import br.com.plataforma.estrutura.Item;
import br.com.plataforma.comum.Identidade;
import br.com.plataforma.comum.NaoAutorizado;
import br.com.plataforma.comum.NaoEncontrado;
import br.com.plataforma.comum.RegraDeNegocio;
import br.com.plataforma.comum.Status;
import br.com.plataforma.contas.ContasServico;
import br.com.plataforma.contas.Pessoa;
import br.com.plataforma.contas.Usuario;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.locks.ReentrantLock;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Materiais em PDF e o que cada aluno risca em cima deles.
 *
 * <p>Três regras: quem alcança o material é o backend que decide (§11); a anotação é sempre a de
 * quem está pedindo, e não há como passar o id de outra pessoa; o arquivo sai em fatias, com
 * {@code substring} sobre a coluna sem compressão.
 */
@Service
public class MateriaisServico {

    public static final int LIMITE_DO_ARQUIVO = 60 * 1024 * 1024;
    public static final int LIMITE_DA_ANOTACAO = 200 * 1024;
    public static final String TIPO = "application/pdf";
    private static final int BLOCO = 4 << 20;

    private final MaterialRepositorio materiais;
    private final MaterialAnotacaoRepositorio anotacoes;
    private final ContasServico contas;
    private final br.com.plataforma.acervo.AcessoServico acesso;
    private final tools.jackson.databind.ObjectMapper json;

    /** Uma preparação por vez: a apostila grande ocupa disco e processador. */
    private final ReentrantLock preparacao = new ReentrantLock();

    @PersistenceContext
    private EntityManager em;

    public MateriaisServico(MaterialRepositorio materiais, MaterialAnotacaoRepositorio anotacoes,
            ContasServico contas, br.com.plataforma.acervo.AcessoServico acesso,
            tools.jackson.databind.ObjectMapper json) {
        this.materiais = materiais;
        this.anotacoes = anotacoes;
        this.contas = contas;
        this.acesso = acesso;
        this.json = json;
    }

    @Transactional(readOnly = true)
    public Material exigir(String referencia) {
        var texto = referencia == null ? "" : referencia.strip();
        var achado = texto.chars().allMatch(Character::isDigit) && !texto.isEmpty() && texto.length() <= 9
                ? materiais.findById(Integer.parseInt(texto)) : java.util.Optional.<Material>empty();
        return achado.orElseThrow(() -> {
            var disponiveis = materiais.findAllByOrderByIdAsc().stream()
                    .map(m -> "#%d %s".formatted(m.getId(), m.getTitulo())).collect(joining(", "));
            return new NaoEncontrado("Material '%s' não existe. Materiais: %s."
                    .formatted(referencia, disponiveis.isEmpty() ? "(nenhum)" : disponiveis));
        });
    }

    /** O material chega a quem pergunta? Publicado, e endereçado à turma ou à pessoa. */
    private boolean alcanca(Identidade ident, Material m) {
        if (m.getStatus() != Status.PUBLICADO) {
            return false;
        }
        if (!ident.emPrevia() && m.getAlunos().stream().anyMatch(a -> a.getId().equals(ident.usuarioId()))) {
            return true;
        }
        var minhas = contas.turmasDe(ident);
        return m.getTurmas().stream().anyMatch(t -> minhas.contains(t.getId()));
    }

    /**
     * Os materiais que chegam a quem pergunta por uma aula (decisão 0013): a aula ao vivo que o
     * alcança, com o PDF já liberado, e a linha do módulo que ele vê. Por aqui o material não
     * precisa estar publicado para a turma — anexar à aula já é a decisão do professor.
     */
    private java.util.Set<Integer> pelasAulas(Identidade ident, Instant agora) {
        var ids = new java.util.HashSet<Integer>();
        var minhas = contas.turmasDe(ident);
        em.createQuery("select a from Aula a where a.material is not null", Aula.class).getResultList().stream()
                .filter(a -> a.getMaterial() != null && AulasServico.materialLiberado(ident, a, minhas, agora))
                .forEach(a -> ids.add(a.getMaterial().getId()));
        var itens = em.createQuery("select i from Item i where i.material is not null", Item.class).getResultList()
                .stream().filter(i -> i.getMaterial() != null).toList();
        var liberados = acesso.itensLiberados(ident, itens.stream().map(Item::getId).toList(), agora);
        itens.stream().filter(i -> liberados.contains(i.getId())).forEach(i -> ids.add(i.getMaterial().getId()));
        return ids;
    }

    /** Onde cada material está anexado, para o professor não apagar achando que sobrou. */
    private Map<Integer, List<String>> usos() {
        var usos = new LinkedHashMap<Integer, List<String>>();
        em.createQuery("select a from Aula a where a.material is not null", Aula.class).getResultList().stream()
                .filter(a -> a.getMaterial() != null)
                .forEach(a -> usos.computeIfAbsent(a.getMaterial().getId(), k -> new java.util.ArrayList<>())
                        .add("Aula ao vivo: " + a.getTitulo()));
        em.createQuery("select i from Item i where i.material is not null", Item.class).getResultList().stream()
                .filter(i -> i.getMaterial() != null)
                .forEach(i -> usos.computeIfAbsent(i.getMaterial().getId(), k -> new java.util.ArrayList<>())
                        .add((i.getSubmodulo().getModulo() == null ? "" : i.getSubmodulo().getModulo().getNome() + " › ")
                                + i.getSubmodulo().getNome() + " › " + i.getNome()));
        return usos;
    }

    private void exigirAcesso(Identidade ident, Material m) {
        if (ident.eOperador() || alcanca(ident, m) || pelasAulas(ident, Instant.now()).contains(m.getId())) {
            return;
        }
        throw new NaoAutorizado("'%s' não está liberado para %s.".formatted(m.getTitulo(), ident.nome()));
    }

    public record Resumo(
            Integer materialId, String titulo, String arquivo, Integer tamanho, Status status,
            List<String> turmas, List<Pessoa> alunos, String criadoEm, String publicadoEm,
            Integer paginasAnotadas, String categoria, List<String> usos,
            boolean marcaDagua) {}

    private static Resumo resumo(Material m, Integer anotadas) {
        return resumo(m, anotadas, List.of());
    }

    private static Resumo resumo(Material m, Integer anotadas, List<String> usos) {
        return new Resumo(m.getId(), m.getTitulo(), m.getArquivoNome(), m.getTamanho(), m.getStatus(),
                m.getTurmas().stream().map(Turma::getNome).toList(),
                m.getAlunos().stream().map(Pessoa::de).toList(),
                m.getCriadoEm() == null ? null : m.getCriadoEm().toString(),
                m.getPublicadoEm() == null ? null : m.getPublicadoEm().toString(), anotadas, m.getCategoria(),
                usos, m.temMarcaDagua());
    }

    // --- leitura -------------------------------------------------------------

    /**
     * Operador vê todos, inclusive os rascunhos, e onde cada um está anexado; aluno, o que o
     * alcança — publicado para ele ou anexado a uma aula que ele vê.
     */
    @Transactional(readOnly = true)
    public List<Resumo> listar(Identidade ident) {
        var anotadas = new LinkedHashMap<Integer, Integer>();
        // As marcações são de quem as fez: na prévia, o professor vê o material limpo, como um aluno novo.
        (ident.emPrevia() ? List.<Object[]>of() : anotacoes.paginasPorMaterial(ident.usuarioId()))
                .forEach(l -> anotadas.put((Integer) l[0], ((Number) l[1]).intValue()));
        var pelasAulas = ident.eOperador() ? java.util.Set.<Integer>of() : pelasAulas(ident, Instant.now());
        var usos = ident.eOperador() ? usos() : Map.<Integer, List<String>>of();
        return materiais.findAllByOrderByCriadoEmDesc().stream()
                .filter(m -> ident.eOperador() || alcanca(ident, m) || pelasAulas.contains(m.getId()))
                .map(m -> resumo(m, anotadas.getOrDefault(m.getId(), 0), usos.getOrDefault(m.getId(), List.of())))
                .toList();
    }

    @Transactional(readOnly = true)
    public Resumo detalhar(Identidade ident, String referencia) {
        var m = exigir(referencia);
        exigirAcesso(ident, m);
        return resumo(m, null);
    }

    /**
     * O arquivo como <b>quem pediu</b> pode receber: o original ou, no material com marca d'água, a
     * cópia preparada mais o que vai escrito nela. É o único jeito de ler os bytes de um material.
     */
    public static final class Arquivo {

        private final Integer materialId;
        private final int tamanho;
        /** Nulo: sai o original. */
        private final MarcaDagua.Espaco espaco;
        private final List<String> marca;

        private Arquivo(Integer materialId, int tamanho, MarcaDagua.Espaco espaco, List<String> marca) {
            this.materialId = materialId;
            this.tamanho = tamanho;
            this.espaco = espaco;
            this.marca = marca;
        }

        public int tamanho() {
            return tamanho;
        }
    }

    /**
     * Confere o acesso e decide o que sai. Com a marca ligada, só o operador recebe o original; o
     * aluno recebe a cópia dele, e a prévia (ou {@code exemplo}) mostra a marca de um aluno
     * inventado. Se a cópia preparada faltar, não sai nada: nunca o original no lugar.
     */
    @Transactional(readOnly = true)
    public Arquivo abrirArquivo(Identidade ident, String referencia, boolean exemplo) {
        var m = exigir(referencia);
        exigirAcesso(ident, m);
        if (!m.temMarcaDagua() || (ident.eOperador() && !exemplo)) {
            return new Arquivo(m.getId(), m.getTamanho(), null, List.of());
        }
        var preparado = em.createNativeQuery(
                "SELECT tamanho, espaco_inicio, espaco_tamanho FROM material_marcas WHERE material_id = :id")
                .setParameter("id", m.getId()).getResultList();
        if (preparado.isEmpty()) {
            throw new RegraDeNegocio("'%s' não pode ser aberto agora. Avise a equipe do curso.".formatted(m.getTitulo()));
        }
        var linha = (Object[]) preparado.getFirst();
        List<String> marca;
        if (ident.eAluno() && !ident.emPrevia()) {
            var aluno = contas.buscar(ident.usuarioId()).orElseThrow();
            marca = MarcaDagua.linhas(aluno.getNome(), aluno.getCpf(), aluno.getEmail());
        } else {
            marca = MarcaDagua.EXEMPLO;
        }
        return new Arquivo(m.getId(), ((Number) linha[0]).intValue(),
                new MarcaDagua.Espaco(((Number) linha[1]).intValue(), ((Number) linha[2]).intValue()), marca);
    }

    /**
     * Uma faixa de bytes do PDF — o que o leitor pede para abrir uma página. {@code substring} sobre
     * a coluna sem compressão faz o Postgres ler só o pedaço. A faixa que encosta no espaço da marca
     * sai com os dados do aluno no lugar.
     */
    @Transactional(readOnly = true)
    public byte[] fatia(Arquivo arquivo, long inicio, int tamanho) {
        if (arquivo.espaco == null) {
            return fatia("SELECT substring(conteudo from :inicio for :tamanho) FROM materials WHERE id = :id",
                    arquivo.materialId, inicio, tamanho);
        }
        var bytes = fatia("SELECT substring(conteudo from :inicio for :tamanho) FROM material_marcas"
                + " WHERE material_id = :id", arquivo.materialId, inicio, tamanho);
        var espaco = arquivo.espaco;
        var de = Math.max(inicio, espaco.inicio());
        var ate = Math.min(inicio + bytes.length, (long) espaco.inicio() + espaco.tamanho());
        if (de < ate) {
            var desenho = MarcaDagua.desenhar(arquivo.marca, espaco.tamanho());
            System.arraycopy(desenho, (int) (de - espaco.inicio()), bytes, (int) (de - inicio), (int) (ate - de));
        }
        return bytes;
    }

    private byte[] fatia(String consulta, Integer materialId, long inicio, int tamanho) {
        if (tamanho <= 0) {
            return new byte[0];
        }
        var lido = em.createNativeQuery(consulta)
                .setParameter("inicio", (int) inicio + 1)
                .setParameter("tamanho", tamanho)
                .setParameter("id", materialId)
                .getResultList();
        return lido.isEmpty() || lido.getFirst() == null ? new byte[0] : (byte[]) lido.getFirst();
    }

    // --- a marca d'água ------------------------------------------------------

    public record Padrao(boolean marcaDagua) {}

    /** Com o que o material novo nasce. */
    @Transactional(readOnly = true)
    public Padrao padrao(Identidade ident) {
        ident.exigirOperador();
        var linha = em.createNativeQuery("SELECT marca_dagua FROM material_padrao").getResultList();
        return new Padrao(!linha.isEmpty() && (Boolean) linha.getFirst());
    }

    /** Vale para os próximos envios; o que já está na biblioteca muda um a um. */
    @Transactional
    public Padrao mudarPadrao(Identidade ident, boolean marcaDagua) {
        ident.exigirOperador();
        em.createNativeQuery("""
                INSERT INTO material_padrao (id, marca_dagua, alterado_por_id) VALUES (1, :marca, :quem)
                ON CONFLICT (id) DO UPDATE SET marca_dagua = excluded.marca_dagua,
                    alterado_por_id = excluded.alterado_por_id, alterado_em = now()""")
                .setParameter("marca", marcaDagua).setParameter("quem", ident.usuarioId()).executeUpdate();
        return new Padrao(marcaDagua);
    }

    /** Liga preparando a cópia agora, para a recusa (senha, defeito) aparecer para quem ligou. */
    private void mudarMarca(Material m, boolean ligada) {
        if (ligada == m.temMarcaDagua()) {
            return;
        }
        em.createNativeQuery("DELETE FROM material_marcas WHERE material_id = :id")
                .setParameter("id", m.getId()).executeUpdate();
        if (ligada) {
            preparacao.lock();
            try {
                prepararMarca(m);
            } finally {
                preparacao.unlock();
            }
        }
        m.mudarMarcaDagua(ligada);
    }

    /** Tudo em disco e em blocos: dois PDFs de 60 MB na memória derrubariam a API. */
    private void prepararMarca(Material m) {
        Path original = null;
        Path pronto = null;
        try {
            original = Files.createTempFile("material-", ".pdf");
            pronto = Files.createTempFile("material-", ".pdf");
            try (var saida = Files.newOutputStream(original)) {
                for (long lido = 0; lido < m.getTamanho(); lido += BLOCO) {
                    saida.write(fatia("SELECT substring(conteudo from :inicio for :tamanho) FROM materials"
                            + " WHERE id = :id", m.getId(), lido, BLOCO));
                }
            }
            var espaco = MarcaDagua.preparar(original, pronto);
            gravarPreparado(m.getId(), pronto, espaco);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        } finally {
            apagar(original);
            apagar(pronto);
        }
    }

    private void gravarPreparado(Integer materialId, Path pronto, MarcaDagua.Espaco espaco) {
        em.unwrap(org.hibernate.Session.class).doWork(conexao -> {
            try (var comando = conexao.prepareStatement("""
                    INSERT INTO material_marcas (material_id, conteudo, tamanho, espaco_inicio, espaco_tamanho)
                    VALUES (?, ?, ?, ?, ?)""");
                    var entrada = Files.newInputStream(pronto)) {
                var tamanho = Math.toIntExact(Files.size(pronto));
                comando.setInt(1, materialId);
                comando.setBinaryStream(2, entrada, tamanho);
                comando.setInt(3, tamanho);
                comando.setInt(4, espaco.inicio());
                comando.setInt(5, espaco.tamanho());
                comando.executeUpdate();
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
        });
    }

    private static void apagar(Path arquivo) {
        try {
            if (arquivo != null) {
                Files.deleteIfExists(arquivo);
            }
        } catch (IOException e) {
            arquivo.toFile().deleteOnExit();
        }
    }

    // --- o professor publicando ----------------------------------------------

    /**
     * Recebe o PDF e o guarda em rascunho: nenhum aluno vê antes de publicar. Sem dizer se leva
     * marca d'água, vale o padrão — e o PDF que não a aceita é recusado, em vez de entrar sem ela.
     */
    @Transactional
    public Resumo criar(Identidade ident, String titulo, byte[] conteudo, String arquivoNome,
            List<Turma> turmas, List<String> alunos, Boolean marcaDagua) {
        ident.exigirOperador();
        var limpo = titulo == null ? "" : titulo.strip();
        if (limpo.isEmpty()) {
            throw new RegraDeNegocio("O material precisa de um título.");
        }
        validarPdf(conteudo);
        var nome = arquivoNome == null ? "" : arquivoNome.strip();

        var id = ((Number) em.createNativeQuery("""
                INSERT INTO materials (titulo, arquivo_nome, tipo, tamanho, conteudo, status,
                                       criado_por_id, alterado_por_id, alterado_em)
                VALUES (:titulo, :nome, :tipo, :tamanho, :conteudo, 'RASCUNHO', :quem, :quem, now())
                RETURNING id""")
                .setParameter("titulo", limpo)
                .setParameter("nome", nome.isEmpty() ? null : nome.substring(0, Math.min(nome.length(), 200)))
                .setParameter("tipo", TIPO)
                .setParameter("tamanho", conteudo.length)
                .setParameter("conteudo", conteudo)
                .setParameter("quem", ident.usuarioId())
                .getSingleResult()).intValue();
        var m = materiais.findById(id).orElseThrow();
        enderecar(m, turmas, alunos);
        try {
            mudarMarca(m, marcaDagua == null ? padrao(ident).marcaDagua() : marcaDagua);
        } catch (RegraDeNegocio e) {
            throw new RegraDeNegocio(e.getMessage() + " Para enviar assim mesmo, use Materiais › Enviar material"
                    + " com a marca d'água desmarcada.");
        }
        return resumo(m, null);
    }

    /** Título, quem alcança, e publicar ou tirar do ar. */
    @Transactional
    public Resumo editar(Identidade ident, String referencia, String titulo, String status,
            List<Turma> turmas, List<String> alunos, String categoria, Boolean marcaDagua, Instant agora) {
        ident.exigirOperador();
        var m = exigir(referencia);
        if (marcaDagua != null) {
            mudarMarca(m, marcaDagua);
        }
        if (categoria != null) {
            m.mudarCategoria(br.com.plataforma.comum.Categoria.limpar(categoria));
        }
        if (titulo != null) {
            if (titulo.isBlank()) {
                throw new RegraDeNegocio("O material precisa de um título.");
            }
            m.mudarTitulo(titulo.strip());
        }
        if (turmas != null || alunos != null) {
            enderecar(m, turmas, alunos);
        }
        if (status != null) {
            var alvo = status.strip().toUpperCase(Locale.ROOT);
            if (!alvo.equals("RASCUNHO") && !alvo.equals("PUBLICADO")) {
                throw new RegraDeNegocio("Situação '%s' inválida. Use RASCUNHO ou PUBLICADO.".formatted(status));
            }
            if (alvo.equals("PUBLICADO") && m.getTurmas().isEmpty() && m.getAlunos().isEmpty()) {
                throw new RegraDeNegocio(("'%s' não chegaria a ninguém: escolha uma turma ou um aluno "
                        + "antes de publicar.").formatted(m.getTitulo()));
            }
            m.mudarStatus(Status.valueOf(alvo), agora);
        }
        m.tocar(ident);
        return resumo(m, null);
    }

    public record Removido(Integer materialId, String titulo, boolean reversivel) {}

    /** Remoção lógica: some da tela do aluno, e o que ele riscou continua guardado. */
    @Transactional
    public Removido remover(Identidade ident, String referencia) {
        ident.exigirOperador();
        var m = exigir(referencia);
        m.remover(ident);
        return new Removido(m.getId(), m.getTitulo(), true);
    }

    private static void validarPdf(byte[] conteudo) {
        if (conteudo == null || conteudo.length == 0) {
            throw new RegraDeNegocio("Arquivo vazio.");
        }
        if (conteudo.length > LIMITE_DO_ARQUIVO) {
            throw new RegraDeNegocio("O arquivo tem %.1f MB; o limite é %d MB."
                    .formatted(conteudo.length / 1024.0 / 1024, LIMITE_DO_ARQUIVO / 1024 / 1024));
        }
        var cabecalho = new String(conteudo, 0, Math.min(5, conteudo.length), java.nio.charset.StandardCharsets.ISO_8859_1);
        if (!cabecalho.startsWith("%PDF-")) {
            throw new RegraDeNegocio("Só entra PDF aqui.");
        }
    }

    /** Troca a lista de quem alcança. Vazia dos dois lados é ninguém — e aí não publica. */
    private void enderecar(Material m, List<Turma> turmas, List<String> alunos) {
        if (turmas != null) {
            var unicas = new LinkedHashMap<Integer, Turma>();
            turmas.forEach(t -> unicas.putIfAbsent(t.getId(), t));
            m.getTurmas().clear();
            m.getTurmas().addAll(unicas.values());
        }
        if (alunos != null) {
            var unicos = new LinkedHashMap<Integer, Usuario>();
            alunos.forEach(ref -> {
                var u = contas.resolverAluno(ref);
                unicos.putIfAbsent(u.getId(), u);
            });
            m.getAlunos().clear();
            m.getAlunos().addAll(unicos.values());
        }
        em.flush();
    }

    // --- o que o aluno risca -------------------------------------------------

    public record Anotacoes(Integer materialId, Map<String, Object> paginas) {}

    /** As páginas que <b>quem está pedindo</b> já riscou. Nunca as de outra pessoa. */
    @Transactional(readOnly = true)
    public Anotacoes anotacoes(Identidade ident, String referencia) {
        var m = exigir(referencia);
        exigirAcesso(ident, m);
        var paginas = new LinkedHashMap<String, Object>();
        if (ident.emPrevia()) {
            return new Anotacoes(m.getId(), paginas);
        }
        for (var linha : anotacoes.findByMaterialIdAndUsuarioIdOrderByPaginaAsc(m.getId(), ident.usuarioId())) {
            var tracos = linha.getDados() == null ? null : linha.getDados().get("tracos");
            if (tracos instanceof List<?> lista && !lista.isEmpty()) {
                paginas.put(String.valueOf(linha.getPagina()), linha.getDados());
            }
        }
        return new Anotacoes(m.getId(), paginas);
    }

    public record AnotacaoGravada(Integer materialId, int pagina, int tracos) {}

    /** Grava uma página. É o que o salvamento automático chama, e ele chama muito. */
    @Transactional
    public AnotacaoGravada salvarAnotacao(Identidade ident, String referencia, int pagina,
            Map<String, Object> dados, Instant agora) {
        ident.exigirQueGrave("marcar o PDF");
        var m = exigir(referencia);
        exigirAcesso(ident, m);
        if (pagina < 1) {
            throw new RegraDeNegocio("Página inválida.");
        }
        var tracos = dados == null ? null : dados.get("tracos");
        if (!(tracos instanceof List<?> lista)) {
            throw new RegraDeNegocio("A anotação vai como {\"v\": 1, \"tracos\": [...]}.");
        }
        if (json.writeValueAsBytes(lista).length > LIMITE_DA_ANOTACAO) {
            throw new RegraDeNegocio(("A anotação desta página passou de %d KB. Apague alguns traços "
                    + "antes de continuar.").formatted(LIMITE_DA_ANOTACAO / 1024));
        }
        var linha = anotacoes.findByMaterialIdAndUsuarioIdAndPagina(m.getId(), ident.usuarioId(), pagina)
                .orElseGet(() -> anotacoes.save(new MaterialAnotacao(m.getId(), ident.usuarioId(), pagina)));
        linha.gravar(Map.of("v", 1, "tracos", lista), agora);
        return new AnotacaoGravada(m.getId(), pagina, lista.size());
    }
}
