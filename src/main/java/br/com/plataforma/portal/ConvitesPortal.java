package br.com.plataforma.portal;

import br.com.plataforma.comum.Identidade;
import br.com.plataforma.contas.ContasServico;
import br.com.plataforma.contas.ConvitesServico;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Link de cadastro, importação e link de acesso. {@code /api/admin/**} é da equipe;
 * {@code /api/cadastro/**} é público: a credencial é o próprio link.
 */
@RestController
public class ConvitesPortal {

    private final ConvitesServico convites;
    private final ContasServico contas;
    private final AutenticacaoPortal autenticacao;

    public ConvitesPortal(ConvitesServico convites, ContasServico contas, AutenticacaoPortal autenticacao) {
        this.convites = convites;
        this.contas = contas;
        this.autenticacao = autenticacao;
    }

    // --- equipe --------------------------------------------------------------

    @GetMapping("/api/admin/convites")
    public List<ConvitesServico.ConviteNaLista> listar(@AuthenticationPrincipal Identidade ident) {
        return convites.listar(ident, Instant.now());
    }

    /** {@code dias} e {@code limite} vazios: sem prazo, sem limite. */
    public record ConviteIn(@NotNull Integer turma, Integer dias, Integer limite) {}

    @PostMapping("/api/admin/convites")
    public ConvitesServico.ConviteNaLista criar(@AuthenticationPrincipal Identidade ident,
            @Valid @RequestBody ConviteIn d) {
        return convites.criar(ident, d.turma(), d.dias(), d.limite(), Instant.now());
    }

    @DeleteMapping("/api/admin/convites/{id}")
    public Map<String, Object> encerrar(@AuthenticationPrincipal Identidade ident, @PathVariable Integer id) {
        convites.encerrar(ident, id, Instant.now());
        return Map.of("encerrado", true);
    }

    public record ImportacaoIn(@NotNull List<ConvitesServico.Linha> alunos, List<Integer> turmas) {}

    @PostMapping("/api/admin/alunos/importacao")
    public List<ConvitesServico.Importado> importar(@AuthenticationPrincipal Identidade ident,
            @Valid @RequestBody ImportacaoIn d) {
        return convites.importar(ident, d.alunos(), d.turmas(), Instant.now());
    }

    @PostMapping("/api/admin/alunos/{aluno}/acesso")
    public ConvitesServico.Acesso linkDeAcesso(@AuthenticationPrincipal Identidade ident, @PathVariable Integer aluno) {
        return convites.linkDeAcesso(ident, aluno, Instant.now());
    }

    // --- público -------------------------------------------------------------

    @GetMapping("/api/cadastro/{token}")
    public Map<String, Object> turma(@PathVariable String token) {
        return Map.of("turma", convites.turmaDoLink(token, Instant.now()));
    }

    /** {@code jaTenhoConta}: a senha é a da conta que existe, e o nome não é usado. */
    public record CadastroIn(@Size(max = 120) String nome, @NotBlank @Email @Size(max = 180) String email,
            @NotBlank @Size(max = 20) String cpf,
            @NotBlank @Size(max = 200) String senha, boolean jaTenhoConta) {}

    /** Cadastra (ou confere a conta) e já deixa o aluno logado, dentro da turma. */
    @PostMapping("/api/cadastro/{token}")
    public Map<String, Object> cadastrar(@PathVariable String token, @Valid @RequestBody CadastroIn d,
            HttpServletRequest pedido, HttpServletResponse resposta) {
        var agora = Instant.now();
        // Antes de tudo o link: sem um válido, esta rota não responde sobre e-mail nem confere senha.
        convites.turmaDoLink(token, agora);
        if (d.jaTenhoConta()) {
            // Fora da transação da matrícula: a senha errada precisa ficar contada (trava de tentativas).
            var usuario = contas.entrar(d.email(), d.senha(), AutenticacaoPortal.ip(pedido), agora);
            convites.entrarNaTurma(token, usuario.getId(), d.cpf(), agora);
            autenticacao.abrirSessao(resposta, usuario);
            return Map.of("entrou", true);
        }
        if (convites.temConta(d.email())) {
            return Map.of("entrou", false);
        }
        var usuario = convites.cadastrar(token, d.nome(), d.email(), d.cpf(), d.senha(), agora);
        autenticacao.abrirSessao(resposta, usuario);
        return Map.of("entrou", true);
    }

    @GetMapping("/api/cadastro/acesso/{token}")
    public ConvitesServico.DonoDoAcesso acesso(@PathVariable String token) {
        return convites.donoDoAcesso(token, Instant.now());
    }

    public record SenhaIn(@NotBlank @Size(max = 200) String senha) {}

    @PostMapping("/api/cadastro/acesso/{token}")
    public Map<String, Object> criarSenha(@PathVariable String token, @Valid @RequestBody SenhaIn d,
            HttpServletResponse resposta) {
        var usuario = convites.criarSenha(token, d.senha(), Instant.now());
        autenticacao.abrirSessao(resposta, usuario);
        return Map.of("entrou", true);
    }
}
