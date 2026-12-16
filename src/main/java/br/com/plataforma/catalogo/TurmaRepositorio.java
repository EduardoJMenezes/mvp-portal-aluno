package br.com.plataforma.catalogo;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

/** Sem {@code public}: fora de {@code catalogo} só se chega à turma pelo {@link CatalogoServico}. */
interface TurmaRepositorio extends JpaRepository<Turma, Integer> {

    List<Turma> findAllByOrderByNomeAsc();


    java.util.Optional<Turma> findFirstByNomeIgnoreCase(String nome);

    List<Turma> findByIdInOrderByNomeAsc(java.util.Collection<Integer> ids);

    /** Nativa porque a matrícula ainda não tem entidade: ela entra quando as contas forem portadas. */
    @Query(value = "SELECT count(*) FROM enrollments WHERE turma_id = :turmaId", nativeQuery = true)
    int contarAlunos(Integer turmaId);

    /** Os planos no ar que matriculam nesta turma: quem comprar entra nela. Nativa pelo mesmo motivo. */
    @Query(value = """
            SELECT p.nome FROM plano_turmas pt JOIN planos p ON p.id = pt.plano_id
             WHERE pt.turma_id = :turmaId AND p.ativo ORDER BY p.nome""", nativeQuery = true)
    List<String> planosAVendaCom(Integer turmaId);
}
