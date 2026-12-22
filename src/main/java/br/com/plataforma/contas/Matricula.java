package br.com.plataforma.contas;

import br.com.plataforma.catalogo.Turma;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/** O aluno na turma. É daqui que sai a segregação: aluno só alcança o que a turma dele tem. */
@Entity
@Table(name = "enrollments")
public class Matricula {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @Column(name = "usuario_id", nullable = false)
    private Integer usuarioId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "turma_id", nullable = false)
    private Turma turma;

    /** O pedido que deu esta matrícula; vazio na feita à mão, que venda nenhuma remove. */
    @Column(name = "pedido_id")
    private Integer pedidoId;

    /** O link de cadastro por onde o aluno entrou; vazio nas outras matrículas. */
    @Column(name = "convite_id")
    private Integer conviteId;

    protected Matricula() {}

    static Matricula peloConvite(Integer usuarioId, Turma turma, Integer conviteId) {
        var m = new Matricula(usuarioId, turma);
        m.conviteId = conviteId;
        return m;
    }

    Matricula(Integer usuarioId, Turma turma) {
        this(usuarioId, turma, null);
    }

    Matricula(Integer usuarioId, Turma turma, Integer pedidoId) {
        this.usuarioId = usuarioId;
        this.turma = turma;
        this.pedidoId = pedidoId;
    }

    /**
     * A mesma matrícula, noutra turma. O pedido que a deu vai junto: o acesso que a compra paga
     * passa a ser a turma nova, e um reembolso tira o aluno de lá.
     */
    void mudarPara(Turma turma) {
        this.turma = turma;
    }

    public Integer getId() {
        return id;
    }

    public Integer getUsuarioId() {
        return usuarioId;
    }

    public Turma getTurma() {
        return turma;
    }
}
