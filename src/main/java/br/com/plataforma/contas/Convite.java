package br.com.plataforma.contas;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/** O link de cadastro de uma turma: quem o abre cria a própria conta e já entra nela. */
@Entity
@Table(name = "convites")
class Convite {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @Column(name = "turma_id", nullable = false)
    private Integer turmaId;

    @Column(name = "expira_em")
    private Instant expiraEm;

    private Integer limite;

    @Column(nullable = false)
    private int usos;

    @Column(name = "encerrado_em")
    private Instant encerradoEm;

    @Column(name = "criado_em", nullable = false)
    private Instant criadoEm;

    @Column(name = "criado_por_id", nullable = false)
    private Integer criadoPorId;

    protected Convite() {}

    Convite(Integer turmaId, Instant expiraEm, Integer limite, Integer criadoPorId, Instant agora) {
        this.turmaId = turmaId;
        this.expiraEm = expiraEm;
        this.limite = limite;
        this.criadoPorId = criadoPorId;
        this.criadoEm = agora;
    }

    boolean aberto(Instant agora) {
        return encerradoEm == null && (expiraEm == null || agora.isBefore(expiraEm)) && (limite == null || usos < limite);
    }

    void usar() {
        usos++;
    }

    void encerrar(Instant agora) {
        if (encerradoEm == null) {
            encerradoEm = agora;
        }
    }

    Integer getId() {
        return id;
    }

    Integer getTurmaId() {
        return turmaId;
    }

    Instant getExpiraEm() {
        return expiraEm;
    }

    Integer getLimite() {
        return limite;
    }

    int getUsos() {
        return usos;
    }

    Instant getCriadoEm() {
        return criadoEm;
    }
}
