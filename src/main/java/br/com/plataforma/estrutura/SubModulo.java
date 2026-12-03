package br.com.plataforma.estrutura;

import br.com.plataforma.comum.Nomeavel;
import br.com.plataforma.comum.Rastreavel;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import org.hibernate.annotations.NotFound;
import org.hibernate.annotations.NotFoundAction;
import org.hibernate.annotations.SQLRestriction;

/** A seção dentro do módulo: "Aulas", "Questões da apostila". */
@Entity
@Table(name = "submodules")
@SQLRestriction("removido_em IS NULL")
public class SubModulo extends Rastreavel implements Nomeavel {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    // Remover o módulo não leva os sub-módulos junto: módulo removido chega aqui como null.
    @ManyToOne
    @NotFound(action = NotFoundAction.IGNORE)
    @JoinColumn(name = "modulo_id") // NOT NULL no banco; "nullable" aqui faria o join descartar o sub-módulo
    private Modulo modulo;

    @Column(nullable = false)
    private String nome;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private TipoSubModulo tipo;

    @Column(nullable = false)
    private Integer ordem;

    /** As questões daqui só mostram a correção quando o aluno responde a última (V19). */
    @Column(name = "gabarito_no_fim", nullable = false)
    private boolean gabaritoNoFim;

    /** O que tem aqui entra na meta da semana da ofensiva (V22). Nasce desligado. */
    @Column(name = "conta_para_ofensiva", nullable = false)
    private boolean contaParaOfensiva;

    protected SubModulo() {}

    SubModulo(Modulo modulo, String nome, TipoSubModulo tipo, int ordem) {
        this.modulo = modulo;
        this.nome = nome;
        this.tipo = tipo;
        this.ordem = ordem;
    }

    @Override
    public Integer getId() {
        return id;
    }

    @Override
    public String getNome() {
        return nome;
    }

    public TipoSubModulo getTipo() {
        return tipo;
    }

    public Integer getOrdem() {
        return ordem;
    }

    public Modulo getModulo() {
        return modulo;
    }

    public boolean isGabaritoNoFim() {
        return gabaritoNoFim;
    }

    void definirGabaritoNoFim(boolean noFim) {
        this.gabaritoNoFim = noFim;
    }

    public boolean isContaParaOfensiva() {
        return contaParaOfensiva;
    }

    void definirContaParaOfensiva(boolean conta) {
        this.contaParaOfensiva = conta;
    }

    void renomear(String nome) {
        this.nome = nome;
    }

    void reordenar(int ordem) {
        this.ordem = ordem;
    }
}
