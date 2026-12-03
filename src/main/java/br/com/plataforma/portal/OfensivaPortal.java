package br.com.plataforma.portal;

import br.com.plataforma.comum.Identidade;
import br.com.plataforma.gamificacao.OfensivaServico;
import java.time.Instant;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** A ofensiva semanal do aluno e o top 5 do curso, para o cartão "Sua semana" da home. */
@RestController
@RequestMapping("/api")
public class OfensivaPortal {

    private final OfensivaServico ofensiva;

    public OfensivaPortal(OfensivaServico ofensiva) {
        this.ofensiva = ofensiva;
    }

    @GetMapping("/aluno/ofensiva")
    public OfensivaServico.Ofensiva minha(@AuthenticationPrincipal Identidade ident) {
        return ofensiva.doAluno(ident, Instant.now());
    }
}
