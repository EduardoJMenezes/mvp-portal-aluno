package br.com.plataforma.contas;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

interface ConviteRepositorio extends JpaRepository<Convite, Integer> {

    List<Convite> findByEncerradoEmIsNullOrderByIdDesc();

    /** Com a linha travada: dois alunos ao mesmo tempo não passam do limite do link. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from Convite c where c.id = :id")
    Optional<Convite> travar(Integer id);
}
