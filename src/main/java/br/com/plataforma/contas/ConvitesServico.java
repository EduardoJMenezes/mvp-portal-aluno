package br.com.plataforma.contas;

import br.com.plataforma.catalogo.CatalogoServico;
import br.com.plataforma.catalogo.Turma;
import br.com.plataforma.comum.Identidade;
import br.com.plataforma.comum.NaoEncontrado;
import br.com.plataforma.comum.Papel;
import br.com.plataforma.comum.RegraDeNegocio;
import br.com.plataforma.portal.ConfigDoPortal;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * A entrada do aluno quando o pagamento acontece fora daqui: o link de cadastro da turma, a
 * importação da lista de quem pagou e o link em que cada um cria a própria senha.
 *
 * <p>Nenhum link fica no banco. Os dois são assinados com o segredo do portal:
 *
 * <ul>
 *   <li><b>da turma</b> ({@code <id>.<assinatura>}): vale enquanto o {@link Convite} estiver aberto.
 *   <li><b>de acesso</b> ({@code <aluno>.<prazo>.<assinatura>}): é de um aluno só, e a assinatura leva
 *       o hash da senha atual. Criou a senha, o hash muda e o link morre: serve uma vez.
 * </ul>
 */
@Service
public class ConvitesServico {

    public static final Duration VALIDADE_DO_ACESSO = Duration.ofDays(30);
    public static final int MAXIMO_POR_IMPORTACAO = 1000;
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    private static final int NOME_MAXIMO = 120;
    private static final int EMAIL_MAXIMO = 180;

    private final ConviteRepositorio convites;
    private final UsuarioRepositorio usuarios;
    private final MatriculaRepositorio matriculas;
    private final CatalogoServico catalogo;
    private final byte[] segredo;

    public ConvitesServico(ConviteRepositorio convites, UsuarioRepositorio usuarios, MatriculaRepositorio matriculas,
            CatalogoServico catalogo, ConfigDoPortal config) {
        this.convites = convites;
        this.usuarios = usuarios;
        this.matriculas = matriculas;
        this.catalogo = catalogo;
        this.segredo = config.jwtSecret().getBytes(StandardCharsets.UTF_8);
    }

    // --- o link da turma, do lado da equipe ----------------------------------

    public record Entrou(String nome, String email) {}

    public record ConviteNaLista(Integer id, Integer turmaId, String turma, String token, boolean aberto, int usos,
            Integer limite, String expiraEm, String criadoEm, List<Entrou> entraram) {}

    /** Os links que não foram encerrados, com quem entrou por cada um. */
    @Transactional(readOnly = true)
    public List<ConviteNaLista> listar(Identidade ident, Instant agora) {
        exigirEquipe(ident, "Ver os links de cadastro");
        var saida = new ArrayList<ConviteNaLista>();
        for (var c : convites.findByEncerradoEmIsNullOrderByIdDesc()) {
            turmaDe(c).ifPresent(t -> saida.add(naLista(c, t, agora)));
        }
        return saida;
    }

    @Transactional
    public ConviteNaLista criar(Identidade ident, Integer turmaId, Integer dias, Integer limite, Instant agora) {
        exigirEquipe(ident, "Criar link de cadastro");
        if (dias != null && (dias < 1 || dias > 365)) {
            throw new RegraDeNegocio("O prazo do link vai de 1 a 365 dias.");
        }
        if (limite != null && limite < 1) {
            throw new RegraDeNegocio("O limite de alunos começa em 1.");
        }
        var turma = catalogo.resolverTurma(String.valueOf(turmaId));
        var convite = convites.save(new Convite(turma.getId(), dias == null ? null : agora.plus(Duration.ofDays(dias)),
                limite, ident.usuarioId(), agora));
        return naLista(convite, turma, agora);
    }

    /** Ninguém mais entra por ele. Quem já entrou continua na turma. */
    @Transactional
    public void encerrar(Identidade ident, Integer id, Instant agora) {
        exigirEquipe(ident, "Encerrar link de cadastro");
        convites.findById(id).orElseThrow(() -> new NaoEncontrado("Este link não existe mais.")).encerrar(agora);
    }

    private ConviteNaLista naLista(Convite c, Turma t, Instant agora) {
        return new ConviteNaLista(c.getId(), t.getId(), t.getNome(), tokenDaTurma(c.getId()), c.aberto(agora), c.getUsos(),
                c.getLimite(), c.getExpiraEm() == null ? null : c.getExpiraEm().toString(), c.getCriadoEm().toString(),
                matriculas.alunosDoConvite(c.getId()).stream().map(u -> new Entrou(u.getNome(), u.getEmail())).toList());
    }

    // --- o link da turma, do lado do aluno -----------------------------------

    /** O nome da turma de um link aberto; qualquer outro caso é o mesmo "não vale mais". */
    @Transactional(readOnly = true)
    public String turmaDoLink(String token, Instant agora) {
        return convites.findById(idDoToken(token)).filter(c -> c.aberto(agora)).flatMap(this::turmaDe)
                .map(Turma::getNome).orElseThrow(ConvitesServico::naoValeMais);
    }

    @Transactional(readOnly = true)
    public boolean temConta(String email) {
        return usuarios.findFirstByEmailIgnoreCase(conta(email)).isPresent();
    }

    /** Conta nova, com a senha que o próprio aluno escolheu, já na turma do link. */
    @Transactional
    public Usuario cadastrar(String token, String nome, String email, String cpf, String senha, Instant agora) {
        var convite = aberto(token, agora);
        var limpo = nome == null ? "" : nome.strip();
        if (limpo.isEmpty()) {
            throw new RegraDeNegocio("Informe seu nome.");
        }
        var conta = conta(email);
        if (!EMAIL.matcher(conta).matches()) {
            throw new RegraDeNegocio("Confira o e-mail: ele será o seu login.");
        }
        if (usuarios.findFirstByEmailIgnoreCase(conta).isPresent()) {
            throw new RegraDeNegocio("Já existe uma conta com este e-mail. Entre com a senha dela.");
        }
        var usuario = new Usuario(limpo, conta, "", Papel.ALUNO, false);
        var problema = porCpf(usuario, Cpf.digitos(cpf));
        if (problema != null) {
            throw new RegraDeNegocio(problema);
        }
        ContasServico.validarNovaSenha(senha, usuario);
        usuario.definirSenha(Senhas.hash(senha), false, agora);
        usuarios.save(usuario);
        entrar(usuario, convite);
        return usuario;
    }

    /** Quem já tem conta (e acabou de provar a senha) entra na turma do link. */
    @Transactional
    public void entrarNaTurma(String token, Integer usuarioId, String cpf, Instant agora) {
        var usuario = usuarios.findById(usuarioId).orElseThrow(() -> new NaoEncontrado("Esta conta não existe mais."));
        if (usuario.getPapel() != Papel.ALUNO) {
            throw new RegraDeNegocio("Esta conta é da equipe, não de um aluno.");
        }
        var problema = porCpf(usuario, Cpf.digitos(cpf));
        if (problema != null) {
            throw new RegraDeNegocio(problema);
        }
        entrar(usuario, aberto(token, agora));
    }

    /**
     * Grava o CPF em quem ainda não tem, e devolve o que está errado (nulo: tudo certo). O CPF que já
     * está na conta nunca é trocado: um diferente é outra pessoa, ou digitação errada.
     */
    private String porCpf(Usuario usuario, String cpf) {
        if (cpf.isEmpty()) {
            return "Falta o CPF.";
        }
        if (!Cpf.valido(cpf)) {
            return "CPF inválido.";
        }
        if (usuario.getCpf() != null) {
            return usuario.getCpf().equals(cpf) ? null : "A conta deste e-mail tem outro CPF.";
        }
        if (usuarios.findFirstByCpf(cpf).isPresent()) {
            return "Este CPF já está em outra conta, com outro e-mail.";
        }
        usuario.setCpf(cpf);
        return null;
    }

    private void entrar(Usuario usuario, Convite convite) {
        var turma = turmaDe(convite).orElseThrow(ConvitesServico::naoValeMais);
        if (matriculas.findByUsuarioIdAndTurma(usuario.getId(), turma).isEmpty()) {
            matriculas.save(Matricula.peloConvite(usuario.getId(), turma, convite.getId()));
            convite.usar();
        }
    }

    private Convite aberto(String token, Instant agora) {
        return convites.travar(idDoToken(token)).filter(c -> c.aberto(agora)).orElseThrow(ConvitesServico::naoValeMais);
    }

    private Optional<Turma> turmaDe(Convite c) {
        try {
            var turma = catalogo.resolverTurma(String.valueOf(c.getTurmaId()));
            // A busca também casa por nome ("2027"): só vale a turma que é mesmo a do link.
            return Optional.of(turma).filter(t -> t.getId().equals(c.getTurmaId()));
        } catch (NaoEncontrado | RegraDeNegocio e) {
            return Optional.empty();
        }
    }

    private static NaoEncontrado naoValeMais() {
        return new NaoEncontrado("Este link de cadastro não vale mais. Peça um novo à equipe do curso.");
    }

    // --- importar a lista ----------------------------------------------------

    public record Linha(String nome, String email, String cpf) {}

    /** NOVO: conta criada. JA_TINHA_CONTA: só entrou na turma. JA_ESTAVA: nada a fazer. ERRO: ficou de fora. */
    public enum Situacao { NOVO, JA_TINHA_CONTA, JA_ESTAVA, ERRO }

    /** {@code acesso}: o token do link em que ele cria a senha; vazio para quem já tem a dele. */
    public record Importado(String nome, String email, Situacao situacao, String motivo, String acesso) {}

    /**
     * Cadastra e matricula a lista inteira. Linha com problema não derruba as outras: volta com o
     * motivo. Importar a mesma lista de novo não duplica ninguém, e é assim que se atualiza a turma.
     */
    @Transactional
    public List<Importado> importar(Identidade ident, List<Linha> linhas, List<Integer> turmaIds, Instant agora) {
        exigirEquipe(ident, "Importar alunos");
        if (linhas == null || linhas.isEmpty()) {
            throw new RegraDeNegocio("A lista está vazia.");
        }
        if (linhas.size() > MAXIMO_POR_IMPORTACAO) {
            throw new RegraDeNegocio("Importe até %d alunos por vez.".formatted(MAXIMO_POR_IMPORTACAO));
        }
        var turmas = catalogo.resolverTurmas((turmaIds == null ? List.<Integer>of() : turmaIds).stream()
                .map(String::valueOf).toList());
        // Uma senha sorteada que ninguém vê, a mesma para o lote: cada bcrypt custa perto de 100 ms, e
        // mil deles travariam o pedido. Ninguém entra com ela; a de verdade o aluno cria pelo link.
        var senhaDeNinguem = Senhas.hash(Senhas.temporaria());
        var vistos = new HashSet<String>();
        var saida = new ArrayList<Importado>();
        for (var linha : linhas) {
            var nome = linha.nome() == null ? "" : linha.nome().strip();
            var conta = conta(linha.email());
            if (!EMAIL.matcher(conta).matches() || conta.length() > EMAIL_MAXIMO) {
                saida.add(new Importado(nome, conta, Situacao.ERRO, "E-mail inválido.", null));
                continue;
            }
            if (!vistos.add(conta)) {
                saida.add(new Importado(nome, conta, Situacao.ERRO, "E-mail repetido na lista.", null));
                continue;
            }
            var cpf = Cpf.digitos(linha.cpf());
            if (!cpf.isEmpty() && !vistos.add(cpf)) {
                saida.add(new Importado(nome, conta, Situacao.ERRO, "CPF repetido na lista.", null));
                continue;
            }
            saida.add(importar(nome, conta, cpf, turmas, senhaDeNinguem, agora));
        }
        return saida;
    }

    private Importado importar(String nome, String conta, String cpf, List<Turma> turmas, String senhaDeNinguem,
            Instant agora) {
        var usuario = usuarios.findFirstByEmailIgnoreCase(conta).orElse(null);
        var novo = usuario == null;
        if (nome.isEmpty()) {
            return new Importado(nome, conta, Situacao.ERRO, "Falta o nome.", null);
        }
        if (nome.length() > NOME_MAXIMO) {
            return new Importado(nome, conta, Situacao.ERRO, "Nome comprido demais.", null);
        }
        if (novo) {
            usuario = new Usuario(nome, conta, senhaDeNinguem, Papel.ALUNO, true);
        } else if (usuario.getPapel() != Papel.ALUNO) {
            return new Importado(usuario.getNome(), conta, Situacao.ERRO, "É uma conta da equipe.", null);
        }
        var problema = porCpf(usuario, cpf);
        if (problema != null) {
            return new Importado(nome, conta, Situacao.ERRO, problema, null);
        }
        usuarios.save(usuario);
        var entrou = false;
        for (var turma : turmas) {
            if (matriculas.findByUsuarioIdAndTurma(usuario.getId(), turma).isEmpty()) {
                matriculas.save(new Matricula(usuario.getId(), turma));
                entrou = true;
            }
        }
        var situacao = novo ? Situacao.NOVO : entrou ? Situacao.JA_TINHA_CONTA : Situacao.JA_ESTAVA;
        return new Importado(usuario.getNome(), conta, situacao, null,
                usuario.isSenhaTemporaria() ? tokenDeAcesso(usuario, agora) : null);
    }

    // --- o link em que o aluno cria a senha ----------------------------------

    public record Acesso(String nome, String email, String token) {}

    /** Para quem ainda não entrou ou esqueceu a senha. A senha atual vale até ele criar a nova. */
    @Transactional(readOnly = true)
    public Acesso linkDeAcesso(Identidade ident, Integer alunoId, Instant agora) {
        exigirEquipe(ident, "Gerar link de acesso");
        var usuario = usuarios.findById(alunoId).filter(u -> u.getPapel() == Papel.ALUNO)
                .orElseThrow(() -> new NaoEncontrado("Este aluno não existe mais."));
        return new Acesso(usuario.getNome(), usuario.getEmail(), tokenDeAcesso(usuario, agora));
    }

    public record DonoDoAcesso(String nome, String email) {}

    @Transactional(readOnly = true)
    public DonoDoAcesso donoDoAcesso(String token, Instant agora) {
        var usuario = doAcesso(token, agora);
        return new DonoDoAcesso(usuario.getNome(), usuario.getEmail());
    }

    @Transactional
    public Usuario criarSenha(String token, String senha, Instant agora) {
        var usuario = doAcesso(token, agora);
        ContasServico.validarNovaSenha(senha, usuario);
        usuario.definirSenha(Senhas.hash(senha), false, agora);
        return usuario;
    }

    private Usuario doAcesso(String token, Instant agora) {
        var partes = (token == null ? "" : token).split("\\.");
        if (partes.length == 3 && numero(partes[0]) && partes[1].matches("\\d{1,12}")
                && agora.getEpochSecond() < Long.parseLong(partes[1])) {
            var usuario = usuarios.findById(Integer.parseInt(partes[0])).filter(u -> u.getPapel() == Papel.ALUNO);
            if (usuario.isPresent() && iguais(partes[2], assinaturaDoAcesso(usuario.get(), partes[1]))) {
                return usuario.get();
            }
        }
        throw new NaoEncontrado("Este link de acesso já foi usado ou venceu. Se você já criou a senha, é só entrar; "
                + "se não, peça um link novo à equipe do curso.");
    }

    private String tokenDeAcesso(Usuario u, Instant agora) {
        var prazo = String.valueOf(agora.plus(VALIDADE_DO_ACESSO).getEpochSecond());
        return u.getId() + "." + prazo + "." + assinaturaDoAcesso(u, prazo);
    }

    private String assinaturaDoAcesso(Usuario u, String prazo) {
        return assinar("acesso:" + u.getId() + ":" + prazo + ":" + u.getSenhaHash());
    }

    // --- assinatura ----------------------------------------------------------

    private String tokenDaTurma(Integer id) {
        return id + "." + assinar("convite:" + id);
    }

    private Integer idDoToken(String token) {
        var partes = (token == null ? "" : token).split("\\.");
        if (partes.length != 2 || !numero(partes[0]) || !iguais(partes[1], assinar("convite:" + partes[0]))) {
            throw naoValeMais();
        }
        return Integer.valueOf(partes[0]);
    }

    /** Os 16 primeiros bytes (128 bits) do HMAC: ninguém adivinha, e o link cabe numa mensagem. */
    private String assinar(String texto) {
        try {
            var mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(segredo, "HmacSHA256"));
            var inteiro = mac.doFinal(texto.getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(Arrays.copyOf(inteiro, 16));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("JVM sem HmacSHA256", e);
        }
    }

    private static boolean iguais(String a, String b) {
        return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8));
    }

    private static boolean numero(String texto) {
        return texto.matches("[1-9]\\d{0,8}");
    }

    private static String conta(String email) {
        return email == null ? "" : email.strip().toLowerCase(Locale.ROOT);
    }

    private static void exigirEquipe(Identidade ident, String acao) {
        ident.exigirOperador();
        ident.exigirHumanoNoPortal(acao);
    }
}
