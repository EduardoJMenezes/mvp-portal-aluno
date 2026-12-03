package br.com.plataforma.comandos;

import br.com.plataforma.catalogo.CatalogoServico;
import br.com.plataforma.comum.Identidade;
import br.com.plataforma.comum.RegraDeNegocio;
import br.com.plataforma.estrutura.EstruturaServico;
import br.com.plataforma.exercicios.ExerciciosServico;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.util.ArrayList;
import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Comandos de estrutura do curso, chamados pelo adaptador MCP.
 *
 * <p>Cada método é uma transação inteira: é o que preserva o {@code with _sessao()} do Python.
 */
@RestController
@RequestMapping("/comandos")
public class EstruturaComandos {

    private final CatalogoServico catalogo;
    private final EstruturaServico estrutura;
    private final ExerciciosServico exercicios;

    public EstruturaComandos(CatalogoServico catalogo, EstruturaServico estrutura, ExerciciosServico exercicios) {
        this.catalogo = catalogo;
        this.estrutura = estrutura;
        this.exercicios = exercicios;
    }

    // --- criar_modulo --------------------------------------------------------

    /** Sem turma, o módulo nasce só na biblioteca (decisão 0011); atribua depois com atribuir_turmas. */
    public record CriarModulo(
            String turma,
            @NotBlank(message = "é obrigatório, ex.: 'K01 - Introdução à química orgânica'") String nome,
            List<String> submodulos,
            String categoria,
            String icone,
            List<String> ofensiva) {}

    public record ModuloCriado(
            Integer moduloId, String modulo, String turma, List<String> submodulos, List<String> ofensiva,
            String mensagem) {}

    @PostMapping("/criar_modulo")
    @Transactional
    public ModuloCriado criarModulo(
            @AuthenticationPrincipal Identidade ident, @Valid @RequestBody CriarModulo pedido) {
        var turma = catalogo.resolverTurmaOuBiblioteca(pedido.turma());
        // O ícone é conferido antes de criar: um nome errado não deixa módulo pela metade.
        var icone = br.com.plataforma.estrutura.IconeDoModulo.validar(pedido.icone());
        var modulo = estrutura.criarModulo(ident, turma, pedido.nome(), null);
        if (pedido.categoria() != null) {
            estrutura.editarModulo(ident, modulo, null, null, pedido.categoria());
        }
        if (icone != null) {
            estrutura.definirIcone(ident, modulo, icone);
        }

        var nomes = pedido.submodulos() == null || pedido.submodulos().isEmpty()
                ? EstruturaServico.SUBMODULOS_PADRAO
                : pedido.submodulos();
        // Quem conta para a ofensiva tem que ser um dos sub-módulos criados aqui: nome errado não
        // pode deixar o módulo pela metade nem sumir em silêncio.
        var daOfensiva = pedido.ofensiva() == null ? List.<String>of() : pedido.ofensiva();
        for (var nome : daOfensiva) {
            if (nomes.stream().noneMatch(n -> n.strip().equalsIgnoreCase(nome.strip()))) {
                throw new RegraDeNegocio("'%s' não está entre os sub-módulos do módulo (%s): a ofensiva só marca sub-módulo dele."
                        .formatted(nome, String.join(", ", nomes)));
            }
        }
        var criados = new ArrayList<String>();
        var marcados = new ArrayList<String>();
        for (int i = 0; i < nomes.size(); i++) {
            var nome = nomes.get(i);
            var conta = daOfensiva.stream().anyMatch(n -> n.strip().equalsIgnoreCase(nome.strip()));
            var sub = estrutura.criarSubmodulo(ident, modulo, nome, i + 1, conta);
            criados.add(sub.getNome());
            if (conta) {
                marcados.add(sub.getNome());
            }
        }

        return new ModuloCriado(modulo.getId(), modulo.getNome(), turma == null ? null : turma.getNome(), criados,
                marcados,
                turma == null ? "Módulo criado na biblioteca, sem turma: atribua com atribuir_turmas."
                        : "Módulo criado, ainda sem nenhum vídeo.");
    }

    // --- criar_submodulo -----------------------------------------------------

    public record CriarSubmodulo(
            @NotBlank(message = "é obrigatória: o nome ou o id da turma") String turma,
            @NotBlank(message = "é obrigatório: o nome ou o id do módulo") String modulo,
            @NotBlank(message = "é obrigatório, ex.: 'Questões da apostila'") String nome,
            Boolean contaParaOfensiva) {}

    public record SubmoduloCriado(
            Integer submoduloId, String submodulo, String modulo, String turma, boolean contaParaOfensiva) {}

    @PostMapping("/criar_submodulo")
    @Transactional
    public SubmoduloCriado criarSubmodulo(
            @AuthenticationPrincipal Identidade ident, @Valid @RequestBody CriarSubmodulo pedido) {
        var turma = catalogo.resolverTurmaOuBiblioteca(pedido.turma());
        var alvos = estrutura.alvos(turma, pedido.modulo(), null, null);
        var sub = estrutura.criarSubmodulo(ident, alvos.modulo(), pedido.nome(), null,
                Boolean.TRUE.equals(pedido.contaParaOfensiva()));
        return new SubmoduloCriado(sub.getId(), sub.getNome(), alvos.modulo().getNome(),
                turma == null ? null : turma.getNome(), sub.isContaParaOfensiva());
    }

    // --- definir_ofensiva ----------------------------------------------------

    public record DefinirOfensiva(
            @NotBlank(message = "é obrigatória: o nome ou o id da turma") String turma,
            @NotBlank(message = "é obrigatório: o nome ou o id do módulo") String modulo,
            @NotBlank(message = "é obrigatório, ex.: 'Aulas' ou 'Questões da apostila'") String submodulo,
            Boolean conta) {}

    public record OfensivaDefinida(
            Integer submoduloId, String submodulo, String modulo, boolean contaParaOfensiva,
            List<String> submodulosQueContam, String mensagem) {}

    @PostMapping("/definir_ofensiva")
    @Transactional
    public OfensivaDefinida definirOfensiva(
            @AuthenticationPrincipal Identidade ident, @Valid @RequestBody DefinirOfensiva pedido) {
        var turma = catalogo.resolverTurmaOuBiblioteca(pedido.turma());
        var alvos = estrutura.alvos(turma, pedido.modulo(), pedido.submodulo(), null);
        var conta = pedido.conta() == null || pedido.conta();
        var sub = estrutura.definirContaParaOfensiva(ident, alvos.submodulo(), conta);
        var queContam = estrutura.submodulosDo(alvos.modulo()).stream()
                .filter(br.com.plataforma.estrutura.SubModulo::isContaParaOfensiva)
                .map(br.com.plataforma.estrutura.SubModulo::getNome).toList();
        var mensagem = conta
                ? "'%s' entra na meta da semana: o aluno precisa terminar o que tem aqui no período do módulo na agenda."
                        .formatted(sub.getNome())
                : "'%s' saiu da meta da semana: continua no curso, mas não pesa na ofensiva.".formatted(sub.getNome());
        if (queContam.isEmpty()) {
            mensagem += " Nenhum sub-módulo de '%s' conta agora: o módulo não entra na ofensiva."
                    .formatted(alvos.modulo().getNome());
        }
        return new OfensivaDefinida(sub.getId(), sub.getNome(), alvos.modulo().getNome(), sub.isContaParaOfensiva(),
                queContam, mensagem);
    }

    // --- definir_gabarito_no_fim --------------------------------------------

    public record DefinirGabaritoNoFim(
            @NotBlank(message = "é obrigatória: o nome ou o id da turma") String turma,
            @NotBlank(message = "é obrigatório: o nome ou o id do módulo") String modulo,
            @NotBlank(message = "é obrigatório, ex.: 'Questões da apostila'") String submodulo,
            Boolean ativa) {}

    public record GabaritoNoFimDefinido(
            Integer submoduloId, String submodulo, String modulo, boolean gabaritoNoFim, int questoes,
            int alunosQueJaResponderam, String mensagem) {}

    @PostMapping("/definir_gabarito_no_fim")
    @Transactional
    public GabaritoNoFimDefinido definirGabaritoNoFim(
            @AuthenticationPrincipal Identidade ident, @Valid @RequestBody DefinirGabaritoNoFim pedido) {
        var turma = catalogo.resolverTurmaOuBiblioteca(pedido.turma());
        var alvos = estrutura.alvos(turma, pedido.modulo(), pedido.submodulo(), null);
        var ativa = pedido.ativa() == null || pedido.ativa();
        var sub = estrutura.definirGabaritoNoFim(ident, alvos.submodulo(), ativa);
        var questoes = estrutura.linhas(sub).stream().filter(i -> i.getQuestao() != null).map(i -> i.getId()).toList();
        var responderam = (int) exercicios.respostasNosItens(questoes).stream()
                .map(ExerciciosServico.Resposta::alunoId).distinct().count();
        String mensagem;
        if (!ativa) {
            mensagem = "Gabarito no fim desligado: cada questão volta a mostrar a correção logo depois da resposta.";
        } else if (questoes.isEmpty()) {
            mensagem = "Gabarito no fim ligado, mas o sub-módulo ainda não tem questão: ponha as questões com criar_questoes_como_itens.";
        } else {
            mensagem = ("Gabarito no fim ligado: o aluno responde as %d questões uma por uma e só vê a correção, de todas, "
                    + "depois da última.").formatted(questoes.size())
                    + (responderam > 0 ? " %d aluno(s) já tinham respondido alguma: essas respostas valem, e a correção volta a ficar guardada até eles terminarem."
                            .formatted(responderam) : "");
        }
        return new GabaritoNoFimDefinido(sub.getId(), sub.getNome(), alvos.modulo().getNome(), sub.isGabaritoNoFim(),
                questoes.size(), responderam, mensagem);
    }

    // --- editar_modulo -------------------------------------------------------

    public record EditarModulo(
            @NotBlank(message = "é obrigatória: o nome ou o id da turma") String turma,
            @NotBlank(message = "é obrigatório: o módulo a alterar") String modulo,
            String novoNome,
            Integer novaOrdem,
            String novaCategoria,
            /** Um nome do catálogo de ícones, ou "automatico". Escolher ícone tira a foto do módulo. */
            String novoIcone) {}

    public record ModuloEditado(String modulo, Integer ordem, String categoria, String turma, String icone) {}

    @PostMapping("/editar_modulo")
    @Transactional
    public ModuloEditado editarModulo(
            @AuthenticationPrincipal Identidade ident, @Valid @RequestBody EditarModulo pedido) {
        if (pedido.novoNome() == null && pedido.novaOrdem() == null && pedido.novaCategoria() == null
                && pedido.novoIcone() == null) {
            throw new RegraDeNegocio("Diga o que mudar: nome, ordem, categoria ou ícone.");
        }
        var turma = catalogo.resolverTurmaOuBiblioteca(pedido.turma());
        var alvos = estrutura.alvos(turma, pedido.modulo(), null, null);
        var modulo = estrutura.editarModulo(ident, alvos.modulo(), pedido.novoNome(), pedido.novaOrdem(),
                pedido.novaCategoria());
        if (pedido.novoIcone() != null) {
            modulo = estrutura.definirIcone(ident, modulo, pedido.novoIcone());
        }
        return new ModuloEditado(modulo.getNome(), modulo.getOrdem(), modulo.getCategoria(),
                turma == null ? null : turma.getNome(), modulo.getIcone());
    }

    // --- editar_item ---------------------------------------------------------

    public record EditarItem(
            @NotBlank(message = "é obrigatória: o nome ou o id da turma") String turma,
            @NotBlank(message = "é obrigatório: o módulo onde o item está") String modulo,
            @NotBlank(message = "é obrigatório: o sub-módulo onde o item está") String submodulo,
            @NotBlank(message = "é obrigatório, ex.: 'Q04'") String item,
            String novoNome,
            Integer novaOrdem,
            String moverParaSubmodulo) {}

    public record ItemEditado(String item, Integer ordem, String submodulo) {}

    @PostMapping("/editar_item")
    @Transactional
    public ItemEditado editarItem(
            @AuthenticationPrincipal Identidade ident, @Valid @RequestBody EditarItem pedido) {
        if (pedido.novoNome() == null && pedido.novaOrdem() == null && pedido.moverParaSubmodulo() == null) {
            throw new RegraDeNegocio("Diga o que mudar: nome, ordem ou mover_para_submodulo.");
        }
        var turma = catalogo.resolverTurmaOuBiblioteca(pedido.turma());
        var alvos = estrutura.alvos(turma, pedido.modulo(), pedido.submodulo(), pedido.item());

        var alvo = alvos.item();
        if (pedido.moverParaSubmodulo() != null) {
            alvo = estrutura.moverItem(ident, alvo,
                    estrutura.resolverSubmodulo(alvos.modulo(), pedido.moverParaSubmodulo()));
        }
        alvo = estrutura.editarItem(ident, alvo, pedido.novoNome(), pedido.novaOrdem());
        return new ItemEditado(alvo.getNome(), alvo.getOrdem(), alvo.getSubmodulo().getNome());
    }

    // --- remover_do_curso ----------------------------------------------------

    public record RemoverDoCurso(
            @NotBlank(message = "é obrigatória: o nome ou o id da turma") String turma,
            @NotBlank(message = "é obrigatório: o módulo alvo, ou onde está o alvo") String modulo,
            String submodulo,
            String item) {}

    /**
     * Remove o mais específico que vier: o item, o sub-módulo ou o módulo.
     *
     * <p>Nada é apagado: a remoção é lógica e reversível, e não cascateia — os filhos ficam
     * intactos e voltam junto se o pai for restaurado.
     */
    @PostMapping("/remover_do_curso")
    @Transactional
    public EstruturaServico.Removido removerDoCurso(
            @AuthenticationPrincipal Identidade ident, @Valid @RequestBody RemoverDoCurso pedido) {
        if (pedido.item() != null && pedido.submodulo() == null) {
            // Sem esta checagem, "remova a Q04" sem o sub-módulo removeria o módulo inteiro.
            throw new RegraDeNegocio("Para remover um item, diga também o sub-módulo dele.");
        }
        var turma = catalogo.resolverTurmaOuBiblioteca(pedido.turma());
        var a = estrutura.alvos(turma, pedido.modulo(), pedido.submodulo(), pedido.item());

        if (a.item() != null) {
            return estrutura.removerItem(ident, a.item());
        }
        if (a.submodulo() != null) {
            return estrutura.removerSubmodulo(ident, a.submodulo());
        }
        return estrutura.removerModulo(ident, a.modulo());
    }

    // --- listar_modulos ------------------------------------------------------

    public record ListarModulos(String turma) {}

    @PostMapping("/listar_modulos")
    @Transactional(readOnly = true)
    public List<EstruturaServico.ModuloNaArvore> listarModulos(
            @AuthenticationPrincipal Identidade ident, @RequestBody(required = false) ListarModulos pedido) {
        return catalogo.listarModulos(ident, pedido == null ? null : pedido.turma());
    }

    // --- biblioteca e atribuição às turmas (decisão 0011) ---------------------

    @PostMapping("/listar_biblioteca")
    @Transactional(readOnly = true)
    public List<EstruturaServico.ModuloDaBiblioteca> listarBiblioteca(@AuthenticationPrincipal Identidade ident) {
        ident.exigirOperador();
        return estrutura.biblioteca();
    }

    public record AtribuirTurmas(
            String turma,
            @NotBlank(message = "é obrigatório: o módulo (nome ou id)") String modulo,
            String submodulo,
            String item,
            @jakarta.validation.constraints.NotNull(message = "é obrigatória: a lista completa de turmas") List<String> turmas) {}

    public record TurmasAtribuidas(String modulo, String item, List<String> turmas, String mensagem) {}

    /**
     * Sem item, troca as turmas que recebem o módulo. Com item, deixa a aula só para aquelas
     * turmas — e lista vazia devolve a aula a toda turma do módulo.
     */
    @PostMapping("/atribuir_turmas")
    @Transactional
    public TurmasAtribuidas atribuirTurmas(@AuthenticationPrincipal Identidade ident,
            @Valid @RequestBody AtribuirTurmas pedido) {
        if (pedido.item() != null && pedido.submodulo() == null) {
            throw new RegraDeNegocio("Para uma aula, diga também o sub-módulo dela.");
        }
        var contexto = catalogo.resolverTurmaOuBiblioteca(pedido.turma());
        var a = estrutura.alvos(contexto, pedido.modulo(), pedido.submodulo(), pedido.item());
        var turmas = catalogo.resolverTurmas(pedido.turmas());
        var nomes = turmas.stream().map(br.com.plataforma.catalogo.Turma::getNome).toList();
        if (a.item() != null) {
            estrutura.restringirItem(ident, a.item(), turmas);
            return new TurmasAtribuidas(a.modulo().getNome(), a.item().getNome(), nomes, nomes.isEmpty()
                    ? "A aula volta a aparecer para toda turma do módulo."
                    : "A aula aparece só para " + String.join(", ", nomes) + ".");
        }
        estrutura.atribuirModulo(ident, a.modulo(), turmas);
        return new TurmasAtribuidas(a.modulo().getNome(), null, nomes, nomes.isEmpty()
                ? "O módulo ficou só na biblioteca: nenhuma turma o recebe."
                : "O módulo aparece para " + String.join(", ", nomes) + ".");
    }

    public record CopiarModulos(
            @NotBlank(message = "é obrigatória: a turma de onde os módulos vêm") String de,
            @NotBlank(message = "é obrigatória: a turma que recebe os módulos") String para) {}

    @PostMapping("/copiar_modulos")
    @Transactional
    public EstruturaServico.ModulosCopiados copiarModulos(@AuthenticationPrincipal Identidade ident,
            @Valid @RequestBody CopiarModulos pedido) {
        return estrutura.copiarModulos(ident, catalogo.resolverTurma(pedido.de()), catalogo.resolverTurma(pedido.para()));
    }
}
