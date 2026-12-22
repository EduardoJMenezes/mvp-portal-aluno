package br.com.plataforma.portal;

import br.com.plataforma.comum.Canal;
import br.com.plataforma.comum.Identidade;
import br.com.plataforma.contas.ContasServico;
import br.com.plataforma.contas.Usuario;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.UriUtils;

/**
 * Identidade de quem chega pela API do portal.
 *
 * <p>Duas credenciais, a mesma porta:
 *
 * <ul>
 *   <li><b>Cookie {@code sessao}</b> — o portal no navegador. httpOnly (o JavaScript não lê),
 *       SameSite=Strict (outro site não o faz viajar) e só em {@code /api}.
 *   <li><b>{@code Authorization: Bearer}</b> — o token do MCP (Claude Code, scripts) ou uma sessão
 *       do portal em JWT, como os testes usam.
 * </ul>
 *
 * <p>O token do MCP abre a API com o canal MCP, não o do portal: é assim que a sessão do Claude
 * Code envia a figura recortada de uma questão, e continua barrada onde a regra pede um humano no
 * navegador — aprovar e descartar rascunho, cadastrar aluno, redefinir senha, emitir token.
 */
public class FiltroDaSessao extends OncePerRequestFilter {

    public static final String COOKIE = "sessao";
    /** A autoridade que {@code Seguranca} exige em {@code /api/admin/**}: só o operador a recebe. */
    public static final String OPERADOR = "OPERADOR";
    static final Set<String> PUBLICAS = Set.of(
            "/api/login", "/api/logout", "/api/sessao/config", "/api/demo/entrar", "/api/saude",
            // o Zoom não tem sessão: quem prova a origem é a assinatura, conferida no WebhookDoZoom
            "/api/zoom/webhook",
            // o Asaas prova a origem pelo token do webhook, conferido no WebhookDoAsaas
            "/api/asaas/webhook");
    /** Com senha temporária, a sessão só alcança o que leva a trocá-la. */
    static final Set<String> LIVRES_COM_SENHA_TEMPORARIA = Set.of("/api/eu", "/api/conta/senha", "/api/logout");
    private static final Set<String> METODOS_SEGUROS = Set.of("GET", "HEAD", "OPTIONS");

    private final Sessoes sessoes;
    private final ContasServico contas;
    private final ConfigDoPortal config;

    public FiltroDaSessao(Sessoes sessoes, ContasServico contas, ConfigDoPortal config) {
        this.sessoes = sessoes;
        this.contas = contas;
        this.config = config;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest pedido) {
        var caminho = caminho(pedido);
        // O link de envio é a própria credencial: a página abre sem sessão (EnvioProxy).
        return !caminho.startsWith("/api/") || PUBLICAS.contains(caminho) || caminho.startsWith("/api/importacoes/")
                || caminho.startsWith("/api/vendas/")
                // o link de cadastro e o de acesso também são a própria credencial (ConvitesPortal)
                || caminho.startsWith("/api/cadastro/")
                || "OPTIONS".equalsIgnoreCase(pedido.getMethod());
    }

    @Override
    protected void doFilterInternal(HttpServletRequest pedido, HttpServletResponse resposta, FilterChain cadeia)
            throws ServletException, IOException {
        var autorizacao = pedido.getHeader("Authorization");
        String valor = null;
        var peloCookie = false;
        if (autorizacao != null && autorizacao.regionMatches(true, 0, "bearer ", 0, 7)) {
            valor = autorizacao.substring(7).strip();
        } else if (pedido.getCookies() != null) {
            for (var c : pedido.getCookies()) {
                if (COOKIE.equals(c.getName())) {
                    valor = c.getValue();
                    peloCookie = true;
                }
            }
        }
        if (valor == null || valor.isEmpty()) {
            Respostas.erro(resposta, 401, "Faça login para continuar.");
            return;
        }

        var agora = Instant.now();
        var dados = sessoes.ler(valor, agora);
        Identidade ident;
        if (dados.isEmpty()) {
            if (peloCookie) {
                Respostas.erro(resposta, 401, "Sessão expirada. Entre de novo.");
                return;
            }
            var operador = contas.operadorPorToken(valor, agora);
            if (operador.isEmpty()) {
                Respostas.erro(resposta, 401, "Sessão expirada ou inválida.");
                return;
            }
            ident = identidade(operador.get(), Canal.MCP);
        } else {
            if (peloCookie && !METODOS_SEGUROS.contains(pedido.getMethod()) && !origemConfiavel(pedido)) {
                Respostas.erro(resposta, 403, "Pedido de outra origem recusado.");
                return;
            }
            var usuario = contas.buscar(dados.get().usuarioId()).orElse(null);
            if (usuario == null) {
                Respostas.erro(resposta, 401, "Esta conta não existe mais.");
                return;
            }
            if (usuario.getSenhaAlteradaEm() != null
                    && dados.get().emitidaEm().getEpochSecond() < usuario.getSenhaAlteradaEm().getEpochSecond()) {
                Respostas.erro(resposta, 401, "A senha mudou. Entre de novo.");
                return;
            }
            if (usuario.isSenhaTemporaria() && !LIVRES_COM_SENHA_TEMPORARIA.contains(caminho(pedido))) {
                Respostas.erro(resposta, 403, "Troque a senha temporária para continuar.");
                return;
            }
            ident = identidade(usuario, Canal.PORTAL);
            // O aluno que usa a plataforma não cai: a sessão ganha os 30 dias de novo (Sessoes).
            if (peloCookie && sessoes.renovar(dados.get(), usuario, agora)) {
                resposta.addHeader(org.springframework.http.HttpHeaders.SET_COOKIE, AutenticacaoPortal.cookieDaSessao(
                        sessoes.criar(usuario, agora), sessoes.validadeDe(usuario).toSeconds(), config).toString());
            }
        }

        if (caminho(pedido).startsWith("/api/admin/") && !ident.eOperador()) {
            Respostas.erro(resposta, 403, "Área restrita a ADMIN/GERENCIADOR.");
            return;
        }

        // A prévia do aluno (PreviaPortal): nas rotas do aluno, o operador do portal passa a ser um
        // aluno da turma escolhida. Para aluno e para o token do MCP, o cookie não vale nada.
        var previa = ident.canal() == Canal.PORTAL && ident.eOperador() && caminho(pedido).startsWith("/api/aluno/")
                ? PreviaPortal.turmaDoCookie(pedido) : java.util.Optional.<Integer>empty();
        if (previa.isPresent()) {
            // Segunda tranca, além da de cada serviço: na prévia, só leitura.
            if (!METODOS_SEGUROS.contains(pedido.getMethod())) {
                Respostas.erro(resposta, 403, "Na prévia do aluno nada é gravado. Volte ao modo professor para editar.");
                return;
            }
            ident = ident.emPreviaDa(previa.get());
        }

        var contexto = SecurityContextHolder.createEmptyContext();
        contexto.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(ident, null,
                ident.eOperador() ? List.of(new SimpleGrantedAuthority(OPERADOR)) : List.of()));
        SecurityContextHolder.setContext(contexto);
        cadeia.doFilter(pedido, resposta);
    }

    /**
     * O caminho como o roteador o enxerga: decodificado. A URI crua não serve para decidir acesso —
     * {@code /api/%61dmin/turmas} não começa com {@code /api/admin/} e mesmo assim cai no handler de
     * admin, porque o Spring casa a rota pelo caminho decodificado.
     */
    static String caminho(HttpServletRequest pedido) {
        var cru = pedido.getRequestURI();
        try {
            return UriUtils.decode(cru, StandardCharsets.UTF_8);
        } catch (IllegalArgumentException e) {
            return cru;
        }
    }

    private static Identidade identidade(Usuario u, Canal canal) {
        return new Identidade(u.getId(), u.getNome(), u.getEmail(), u.getPapel(), canal);
    }

    /**
     * Escrita vinda do cookie precisa partir deste site. O SameSite=Strict já barra o cookie em
     * pedido de outro site; conferir a origem é a segunda tranca.
     */
    private boolean origemConfiavel(HttpServletRequest pedido) {
        var origem = pedido.getHeader("Origin");
        if (origem == null || origem.isBlank()) {
            return true; // navegador não manda Origin em todo pedido do mesmo site
        }
        try {
            var host = URI.create(origem).getAuthority();
            return host != null && host.equalsIgnoreCase(pedido.getHeader("Host"))
                    || config.corsOrigins().contains(origem);
        } catch (IllegalArgumentException e) {
            return false;
        }
    }
}
