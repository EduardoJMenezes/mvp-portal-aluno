package br.com.plataforma.portal;

import br.com.plataforma.comum.Identidade;
import br.com.plataforma.gamificacao.ConquistasServico;
import br.com.plataforma.gamificacao.GuardaRoupa;
import br.com.plataforma.sala.SalaServico;
import java.io.IOException;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** Os emblemas, o guarda-roupa e o boneco do aluno; e, para o professor, a arte dos emblemas. */
@RestController
@RequestMapping("/api")
public class ConquistasPortal {

    private final ConquistasServico conquistas;
    private final SalaServico sala;

    public ConquistasPortal(ConquistasServico conquistas, SalaServico sala) {
        this.conquistas = conquistas;
        this.sala = sala;
    }

    @GetMapping("/aluno/conquistas")
    public ConquistasServico.Conquistas minhas(@AuthenticationPrincipal Identidade ident) {
        return conquistas.doAluno(ident, Instant.now());
    }

    /** A comemoração aconteceu: os emblemas novos deixam de ser novos. */
    @PostMapping("/aluno/conquistas/vistas")
    public Ok vistas(@AuthenticationPrincipal Identidade ident) {
        conquistas.marcarVistos(ident, Instant.now());
        return new Ok(true);
    }

    public record Ok(boolean ok) {}

    public record AvatarIn(GuardaRoupa.Visual visual, List<String> vitrine) {}

    @PutMapping("/aluno/avatar")
    public ConquistasServico.Avatar vestir(@AuthenticationPrincipal Identidade ident, @RequestBody AvatarIn dados) {
        var salvo = conquistas.salvarAvatar(ident, dados.visual(), dados.vitrine(), Instant.now());
        sala.esquecerBoneco(ident.usuarioId());
        return salvo;
    }

    /**
     * A arte de um emblema. O endereço leva a versão ({@code ?v=}): arte nova, endereço novo, e o
     * navegador guarda a antiga para sempre.
     */
    @GetMapping("/emblemas/{codigo}/arte")
    public ResponseEntity<byte[]> arte(@PathVariable String codigo) {
        var arte = conquistas.arte(codigo);
        return ResponseEntity.ok()
                .header(HttpHeaders.CACHE_CONTROL, "private, max-age=31536000, immutable")
                .contentType(MediaType.parseMediaType(arte.tipo()))
                .body(arte.imagem());
    }

    @GetMapping("/admin/emblemas")
    public List<ConquistasServico.EmblemaDoCatalogo> catalogo(@AuthenticationPrincipal Identidade ident) {
        return conquistas.catalogo(ident);
    }

    public record ArteSalva(String codigo, Long arteVersao) {}

    @PostMapping(value = "/admin/emblemas/{codigo}/arte", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ArteSalva subirArte(@AuthenticationPrincipal Identidade ident, @PathVariable String codigo,
            @RequestPart("arquivo") MultipartFile arquivo) throws IOException {
        return new ArteSalva(codigo, conquistas.definirArte(ident, codigo, arquivo.getBytes(), Instant.now()));
    }

    @DeleteMapping("/admin/emblemas/{codigo}/arte")
    public ArteSalva tirarArte(@AuthenticationPrincipal Identidade ident, @PathVariable String codigo) {
        conquistas.removerArte(ident, codigo);
        return new ArteSalva(codigo, null);
    }
}
