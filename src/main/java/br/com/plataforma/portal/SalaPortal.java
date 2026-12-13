package br.com.plataforma.portal;

import br.com.plataforma.comum.Identidade;
import br.com.plataforma.sala.SalaServico;
import br.com.plataforma.sala.SessoesDaSala;
import java.time.Instant;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * A sala de estudo. O portal pergunta a sala de tempos em tempos, e a pergunta é também o sinal
 * de vida de quem está nela: com uma instância só, isso basta e dispensa conexão aberta.
 */
@RestController
@RequestMapping("/api")
public class SalaPortal {

    private final SalaServico sala;

    public SalaPortal(SalaServico sala) {
        this.sala = sala;
    }

    @GetMapping("/sala")
    public SalaServico.Sala agora(@AuthenticationPrincipal Identidade ident,
            @RequestParam(defaultValue = "false") boolean presente,
            @RequestParam(required = false) SalaServico.Atividade atividade,
            @RequestParam(required = false) Integer modulo,
            @RequestParam(defaultValue = "false") boolean ausente) {
        return sala.agora(ident, presente, atividade, modulo, ausente, Instant.now());
    }

    public record Ok(boolean ok) {}

    @PostMapping("/sala/sair")
    public Ok sair(@AuthenticationPrincipal Identidade ident) {
        sala.sair(ident, Instant.now());
        return new Ok(true);
    }

    /** Entrar na sala, ou mais uma sessão: tempo, objetivo e lugar. */
    public record SessaoIn(int minutos, String objetivo, int lugar, SalaServico.Atividade atividade, Integer modulo) {}

    @PostMapping("/sala/sessao")
    public SessoesDaSala.Sessao comecar(@AuthenticationPrincipal Identidade ident, @RequestBody SessaoIn dados) {
        return sala.comecarSessao(ident, dados.minutos(), dados.objetivo(), dados.lugar(), dados.atividade(),
                dados.modulo(), Instant.now());
    }

    @PostMapping("/sala/sessao/desistir")
    public Ok desistir(@AuthenticationPrincipal Identidade ident) {
        sala.desistir(ident, Instant.now());
        return new Ok(true);
    }

    @GetMapping("/sala/ranking")
    public SessoesDaSala.Ranking ranking(@AuthenticationPrincipal Identidade ident,
            @RequestParam(defaultValue = "SEMANA") SessoesDaSala.Periodo periodo) {
        return sala.ranking(ident, periodo, Instant.now());
    }

    public record TextoIn(String texto) {}

    @PostMapping("/sala/mensagens")
    public SalaServico.Mensagem escrever(@AuthenticationPrincipal Identidade ident, @RequestBody TextoIn dados) {
        return sala.escrever(ident, dados.texto(), Instant.now());
    }

    public record ReacaoIn(String reacao) {}

    @PostMapping("/sala/mensagens/{mensagem}/reacoes")
    public Ok reagir(@AuthenticationPrincipal Identidade ident, @PathVariable int mensagem, @RequestBody ReacaoIn dados) {
        sala.reagir(ident, mensagem, dados.reacao(), Instant.now());
        return new Ok(true);
    }

    @PostMapping("/sala/mensagens/{mensagem}/denuncia")
    public Ok denunciar(@AuthenticationPrincipal Identidade ident, @PathVariable int mensagem) {
        sala.denunciar(ident, mensagem, Instant.now());
        return new Ok(true);
    }

    // --- a equipe ----------------------------------------------------------------------------

    @GetMapping("/admin/sala")
    public SalaServico.PainelDaModeracao moderacao(@AuthenticationPrincipal Identidade ident) {
        return sala.moderacao(ident, Instant.now());
    }

    @DeleteMapping("/admin/sala/mensagens/{mensagem}")
    public Ok remover(@AuthenticationPrincipal Identidade ident, @PathVariable int mensagem) {
        sala.remover(ident, mensagem, Instant.now());
        return new Ok(true);
    }

    @PostMapping("/admin/sala/mensagens/{mensagem}/devolver")
    public Ok devolver(@AuthenticationPrincipal Identidade ident, @PathVariable int mensagem) {
        sala.devolver(ident, mensagem, Instant.now());
        return new Ok(true);
    }

    /** {@code horas} nulo: até a equipe liberar. */
    public record SilencioIn(int usuarioId, Integer horas, String motivo) {}

    @PostMapping("/admin/sala/silenciados")
    public Ok silenciar(@AuthenticationPrincipal Identidade ident, @RequestBody SilencioIn dados) {
        sala.silenciar(ident, dados.usuarioId(), dados.horas(), dados.motivo(), Instant.now());
        return new Ok(true);
    }

    @DeleteMapping("/admin/sala/silenciados/{usuario}")
    public Ok liberar(@AuthenticationPrincipal Identidade ident, @PathVariable int usuario) {
        sala.liberar(ident, usuario);
        return new Ok(true);
    }
}
