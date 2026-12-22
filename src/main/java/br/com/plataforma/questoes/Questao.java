package br.com.plataforma.questoes;

import br.com.plataforma.acervo.Video;
import br.com.plataforma.comum.Rastreavel;
import br.com.plataforma.comum.Status;
import org.hibernate.annotations.NotFound;
import org.hibernate.annotations.NotFoundAction;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import java.util.ArrayList;
import java.util.List;
import org.hibernate.annotations.SQLRestriction;

/**
 * Questão do acervo: enunciado, alternativas (de A a D, ou até a E) e gabarito.
 *
 * <p>Ou de somatória: no lugar das alternativas, itens que valem 01, 02, 04…, e no lugar da letra a
 * soma dos corretos ({@link Somatoria}). Ela já nasce de um tipo ou do outro, e não muda.
 *
 * <p>Entra numa prova ({@code exam_questions}) ou vira linha de aula ({@code items.questao_id}),
 * onde o aluno responde e vê o gabarito na hora. A resolução — o texto e o vídeo — é da questão,
 * e vai com ela para onde ela for.
 *
 * <p>A figura que ainda não chegou vira {@code imagemPendente}, e nem o simulado nem a linha de
 * aula publicam enquanto ela não for anexada.
 */
@Entity
@Table(name = "questions")
@SQLRestriction("removido_em IS NULL")
public class Questao extends Rastreavel {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @Column(nullable = false)
    private String enunciado;

    /** Nulo na somatória. */
    @Enumerated(EnumType.STRING)
    @Column
    private Letra gabarito;

    /** A soma dos itens corretos; nula na múltipla escolha. */
    @Column(name = "gabarito_soma")
    private Integer gabaritoSoma;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Dificuldade dificuldade;

    @Column(name = "imagem_pendente", nullable = false)
    private boolean imagemPendente;

    @Column(name = "resolucao_comentada")
    private String resolucaoComentada;

    @ManyToOne
    @NotFound(action = NotFoundAction.IGNORE)
    @JoinColumn(name = "video_id")
    private Video video;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Status status;

    @Column(name = "rascunho_id")
    private Integer rascunhoId;

    @Column(name = "criado_por_id", nullable = false)
    private Integer criadoPorId;

    @OneToMany(mappedBy = "questao", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("letra")
    private List<Alternativa> alternativas = new ArrayList<>();

    @OneToMany(mappedBy = "questao", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<QuestaoAssunto> assuntos = new ArrayList<>();

    /** O mínimo de uma questão; a apostila às vezes para na D. */
    public static final List<Letra> OBRIGATORIAS = List.of(Letra.A, Letra.B, Letra.C, Letra.D);

    protected Questao() {}

    Questao(String enunciado, Letra gabarito, Integer gabaritoSoma, Dificuldade dificuldade, String resolucaoComentada,
            Status status, Integer rascunhoId, Integer criadoPorId) {
        this.enunciado = enunciado;
        this.gabarito = gabarito;
        this.gabaritoSoma = gabaritoSoma;
        this.dificuldade = dificuldade;
        this.resolucaoComentada = resolucaoComentada;
        this.status = status;
        this.rascunhoId = rascunhoId;
        this.criadoPorId = criadoPorId;
    }

    public Integer getId() {
        return id;
    }

    public String getEnunciado() {
        return enunciado;
    }

    /** A letra correta. Nula na somatória: quem escreve o gabarito para alguém usa {@link #gabaritoEscrito()}. */
    public Letra getGabarito() {
        return gabarito;
    }

    public Integer getGabaritoSoma() {
        return gabaritoSoma;
    }

    public boolean isSomatoria() {
        return gabaritoSoma != null;
    }

    /** O gabarito como se lê: "C", ou a soma "15". */
    public String gabaritoEscrito() {
        return isSomatoria() ? Somatoria.escrita(gabaritoSoma) : gabarito.name();
    }

    /** Como a alternativa se chama nesta questão: "C", ou "04" na somatória. */
    public String rotulo(Letra letra) {
        return isSomatoria() ? Somatoria.escrita(Somatoria.valor(letra)) : letra.name();
    }

    /** As alternativas (ou os itens) pelo rótulo, na ordem. */
    public java.util.Map<String, String> alternativasPorRotulo() {
        var saida = new java.util.LinkedHashMap<String, String>();
        alternativas.stream().sorted(java.util.Comparator.comparing(Alternativa::getLetra))
                .forEach(a -> saida.put(rotulo(a.getLetra()), a.getTexto()));
        return saida;
    }

    /** O comentário de cada alternativa (ou item) que tem um, pelo rótulo. */
    public java.util.Map<String, String> comentariosPorRotulo() {
        var saida = new java.util.LinkedHashMap<String, String>();
        comentarios().forEach((letra, texto) -> saida.put(rotulo(letra), texto));
        return saida;
    }

    /**
     * O que o professor escreveu para o erro de quem respondeu isto ("B", ou a soma "11"); nulo se
     * não escreveu. Na somatória o erro está em cada item julgado errado: marcado sem ser correto,
     * ou correto e deixado de fora.
     */
    public String comentarioDaMarcada(String marcada) {
        if (marcada == null) {
            return null;
        }
        if (!isSomatoria()) {
            return comentarios().get(Letra.valueOf(marcada));
        }
        var comentados = comentarios();
        var texto = Somatoria.itens(Integer.parseInt(marcada) ^ gabaritoSoma).stream().filter(comentados::containsKey)
                .map(l -> rotulo(l) + ": " + comentados.get(l)).collect(java.util.stream.Collectors.joining(" "));
        return texto.isEmpty() ? null : texto;
    }

    /** O comentário da alternativa correta. A somatória não tem uma só: vem nulo. */
    public String comentarioDaCorreta() {
        return isSomatoria() ? null : comentarios().get(gabarito);
    }

    public Dificuldade getDificuldade() {
        return dificuldade;
    }

    public boolean isImagemPendente() {
        return imagemPendente;
    }

    public String getResolucaoComentada() {
        return resolucaoComentada;
    }

    public Video getVideo() {
        return video;
    }

    public Status getStatus() {
        return status;
    }

    public Integer getRascunhoId() {
        return rascunhoId;
    }

    public Integer getCriadoPorId() {
        return criadoPorId;
    }

    public List<Alternativa> getAlternativas() {
        return alternativas;
    }

    /** Uma questão publicada pode perder alternativas, mas nunca fica com menos que isto. */
    public static final int MINIMO_DEPOIS_DE_PUBLICADA = 2;

    /**
     * Pronta para o aluno responder. A questão nasce com A a D pelo menos (a E é opcional): é o que
     * acusa a que veio pela metade da importação. Depois de publicada ela pode ser corrigida e
     * perder alternativas — uma "C" errada sai, e ficam A, B, D e E —, e continua valendo enquanto
     * tiver duas e o gabarito entre elas.
     */
    public boolean completa() {
        if (isSomatoria()) {
            return alternativas.size() >= Somatoria.MINIMO_DE_ITENS
                    && Somatoria.itens(gabaritoSoma).stream().allMatch(this::tem);
        }
        if (status == Status.PUBLICADO) {
            return alternativas.size() >= MINIMO_DEPOIS_DE_PUBLICADA && tem(gabarito);
        }
        return OBRIGATORIAS.stream().allMatch(this::tem);
    }

    public boolean tem(Letra letra) {
        return alternativas.stream().anyMatch(a -> a.getLetra() == letra);
    }

    public List<QuestaoAssunto> getAssuntos() {
        return assuntos;
    }

    void mudarEnunciado(String enunciado) {
        this.enunciado = enunciado;
    }

    void mudarGabarito(Letra gabarito) {
        this.gabarito = gabarito;
    }

    void mudarGabaritoSoma(int soma) {
        this.gabaritoSoma = soma;
    }

    void mudarDificuldade(Dificuldade dificuldade) {
        this.dificuldade = dificuldade;
    }

    void mudarResolucaoComentada(String texto) {
        this.resolucaoComentada = texto;
    }

    void mudarVideo(Video video) {
        this.video = video;
    }

    void marcarImagemPendente(boolean pendente) {
        this.imagemPendente = pendente;
    }

    void publicar() {
        this.status = Status.PUBLICADO;
    }

    /**
     * Atualiza no lugar, cria só a letra que falta e tira a que não veio — é assim que a E sai.
     *
     * <p>Não é {@code clear()} + {@code add()} de propósito: o Hibernate inseriria antes de
     * apagar, e o unique {@code (questao_id, letra)} estouraria no meio do flush.
     */
    /** O comentário de cada alternativa que tem um, na ordem das letras. */
    public java.util.Map<Letra, String> comentarios() {
        var saida = new java.util.EnumMap<Letra, String>(Letra.class);
        alternativas.stream().filter(a -> a.getComentario() != null).forEach(a -> saida.put(a.getLetra(), a.getComentario()));
        return saida;
    }

    /** Só as letras informadas mudam; texto vazio tira o comentário. */
    void comentarAlternativas(java.util.Map<Letra, String> comentarios) {
        comentarios.forEach((letra, texto) -> {
            var alvo = alternativas.stream().filter(a -> a.getLetra() == letra).findFirst()
                    .orElseThrow(() -> new br.com.plataforma.comum.RegraDeNegocio(
                            "A questão não tem a alternativa %s para comentar.".formatted(rotulo(letra))));
            alvo.comentar(texto == null || texto.isBlank() ? null : texto.strip());
        });
    }

    void ajustarAlternativas(java.util.Map<Letra, String> novas) {
        alternativas.removeIf(a -> !novas.containsKey(a.getLetra()));
        var atuais = new java.util.EnumMap<Letra, Alternativa>(Letra.class);
        alternativas.forEach(a -> atuais.put(a.getLetra(), a));
        novas.forEach((letra, texto) -> {
            var existente = atuais.get(letra);
            if (existente != null) {
                existente.mudarTexto(texto);
            } else {
                alternativas.add(new Alternativa(this, letra, texto));
            }
        });
    }
}
