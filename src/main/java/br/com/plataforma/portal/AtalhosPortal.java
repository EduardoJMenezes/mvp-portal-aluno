package br.com.plataforma.portal;

import br.com.plataforma.atalhos.Atalhos;
import br.com.plataforma.comum.Identidade;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.net.URI;
import java.util.HashMap;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Os QR Codes da apostila: o professor pede o código de um capítulo ou de uma seção, e
 * {@code /q/<código>} leva o aluno até lá. Quem não entrou ainda passa pelo login e volta.
 */
@RestController
public class AtalhosPortal {

    private final Atalhos atalhos;
    /**
     * O endereço que vai impresso no QR ({@code PORTAL_ENDERECO_PUBLICO}). Vazio, o portal usa o
     * endereço em que o professor está — que hoje é o do Railway, e por isso o domínio próprio tem
     * de estar no ar antes de imprimir.
     */
    private final String enderecoPublico;

    public AtalhosPortal(Atalhos atalhos, @Value("${portal.endereco-publico:}") String enderecoPublico) {
        this.atalhos = atalhos;
        this.enderecoPublico = enderecoPublico.replaceAll("/+$", "");
    }

    public record AtalhoIn(@NotNull Integer modulo, Integer secao) {}

    @PostMapping("/api/admin/atalhos")
    public Map<String, Object> gerar(@AuthenticationPrincipal Identidade ident, @Valid @RequestBody AtalhoIn dados) {
        var codigo = atalhos.codigoPara(dados.modulo(), dados.secao(), ident.usuarioId());
        var resposta = new HashMap<String, Object>();
        resposta.put("codigo", codigo);
        resposta.put("endereco_publico", enderecoPublico.isEmpty() ? null : enderecoPublico);
        return resposta;
    }

    @GetMapping("/q/{codigo}")
    public ResponseEntity<Void> abrir(@PathVariable String codigo) {
        // Código que não leva a lugar nenhum (errado, ou capítulo removido) cai no curso do aluno.
        var destino = atalhos.destino(codigo).orElse("/curso/");
        return ResponseEntity.status(HttpStatus.FOUND).location(URI.create(destino)).build();
    }
}
