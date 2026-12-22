"use client";

import { useId, useState, type FormEvent } from "react";
import { Modal, useSaida } from "@/components/Camadas";
import { Aviso, Botao, Campo } from "@/components/ui";
import { api, type AlunoImportado, type Turma } from "@/lib/api";
import { cpfValido, mascaraCpf } from "@/lib/cpf";

/** A senha gerada de novo, que aparece uma vez. */
export type Segredo = { titulo: string; valor: string; para: string };

/**
 * O único cadastro de aluno da equipe: serve para conta nova e para quem já tem conta (que só entra
 * na turma). A turma é opcional. Quem ainda não tem senha sai daqui com o link de acesso dele.
 */
export function CadastrarAluno({
  turmas,
  marcadas = [],
  aoCadastrar,
  aoFechar,
}: {
  turmas: Turma[];
  /** As turmas que já vêm marcadas: a do filtro, quando há. */
  marcadas?: number[];
  aoCadastrar: (aluno: AlunoImportado) => void;
  aoFechar: () => void;
}) {
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [cpf, setCpf] = useState("");
  const [escolhidas, setEscolhidas] = useState<number[]>(marcadas);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const saida = useSaida(aoFechar);
  const idDoFormulario = useId();

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!cpfValido(cpf.replace(/\D/g, ""))) return setErro("CPF inválido. Confira os números.");
    setSalvando(true);
    setErro("");
    try {
      const [r] = await api.importarAlunos([{ nome: nome.trim(), email: email.trim(), cpf }], escolhidas);
      if (r.situacao === "ERRO") return setErro(r.motivo ?? "Não foi possível cadastrar.");
      aoCadastrar(r);
      saida.fechar();
    } catch (ex) {
      setErro((ex as Error).message);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Modal
      {...saida}
      aoFechar={() => !salvando && saida.fechar()}
      fechaClicandoFora={false}
      tamanho="medio"
      titulo="Cadastrar aluno"
      legenda="Se ele já tem conta com este e-mail, só entra na turma marcada."
      rodape={
        <div className="flex flex-wrap justify-end gap-2">
          <Botao onClick={saida.fechar} disabled={salvando}>Cancelar</Botao>
          <Botao type="submit" form={idDoFormulario} variante="primario" disabled={!email.trim() || !nome.trim() || !cpf} ocupado={salvando}>
            {salvando ? "Cadastrando…" : "Cadastrar"}
          </Botao>
        </div>
      }
    >
      <form id={idDoFormulario} onSubmit={enviar} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2" data-foco-inicial>
          <Campo rotulo="Nome completo" className="sm:col-span-2">{(id) => <input id={id} required maxLength={120} value={nome} onChange={(e) => setNome(e.target.value)} className="campo" autoComplete="off" />}</Campo>
          <Campo rotulo="E-mail">{(id) => <input id={id} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="campo" autoComplete="off" />}</Campo>
          <Campo rotulo="CPF">{(id) => <input id={id} inputMode="numeric" required placeholder="000.000.000-00" value={cpf} onChange={(e) => setCpf(mascaraCpf(e.target.value))} className="campo tabular-nums" autoComplete="off" />}</Campo>
        </div>
        {turmas.length > 0 && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-semibold text-tinta">Turmas <span className="font-normal text-suave">(opcional)</span></legend>
            {turmas.map((t) => (
              <label key={t.id} className="flex items-center gap-2 text-[15px] text-tinta">
                <input
                  type="checkbox"
                  checked={escolhidas.includes(t.id)}
                  onChange={(e) => setEscolhidas((atual) => (e.target.checked ? [...atual, t.id] : atual.filter((x) => x !== t.id)))}
                  className="size-4 accent-acento"
                />
                {t.nome}
              </label>
            ))}
          </fieldset>
        )}
        {erro && <Aviso tom="erro">{erro}</Aviso>}
      </form>
    </Modal>
  );
}

/**
 * O vínculo aluno-turma, pela linha do aluno: pôr numa turma, tirar de uma, ou mudar de uma para
 * outra num passo só (sem o aluno ficar no meio do caminho sem turma). `de`: a turma de onde
 * ele sai, quando a tela já está numa turma.
 */
export function TurmaDoAluno({
  modo,
  aluno,
  turmas,
  de,
  aoTerminar,
  aoFechar,
}: {
  modo: "adicionar" | "tirar" | "mudar";
  aluno: { id: number; nome: string; email: string; turmas: string[] };
  turmas: Turma[];
  de?: number;
  aoTerminar: () => void;
  aoFechar: () => void;
}) {
  const dele = turmas.filter((t) => aluno.turmas.includes(t.nome));
  const outras = turmas.filter((t) => !aluno.turmas.includes(t.nome));
  const opcoes = modo === "tirar" ? dele : outras;
  const [origem, setOrigem] = useState<number | null>(de ?? dele[0]?.id ?? null);
  const [turma, setTurma] = useState<number | null>(opcoes[0]?.id ?? null);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const saida = useSaida(aoFechar);
  const nomeDe = (id: number | null) => turmas.find((t) => t.id === id)?.nome ?? "";

  async function confirmar() {
    if (turma == null) return;
    setSalvando(true);
    setErro("");
    try {
      if (modo === "adicionar") await api.matricular(turma, aluno.email);
      else if (modo === "tirar") await api.desmatricular(turma, aluno.id);
      else if (origem != null) await api.mudarDeTurma(origem, aluno.id, turma);
      aoTerminar();
      saida.fechar();
    } catch (ex) {
      setErro((ex as Error).message);
    } finally {
      setSalvando(false);
    }
  }

  const titulo = {
    adicionar: `Adicionar ${aluno.nome} a uma turma`,
    tirar: `Tirar ${aluno.nome} de uma turma`,
    mudar: `Mudar ${aluno.nome} de turma`,
  }[modo];
  const legenda = {
    adicionar: "Ele passa a ver o curso e os simulados da turma na hora.",
    tirar: "Ele perde o acesso ao curso e aos simulados da turma na hora. A conta continua, e o que ele já fez fica no histórico.",
    mudar: "Ele sai de uma turma e entra na outra de uma vez. As outras turmas dele não mudam, e o que já fez fica no histórico.",
  }[modo];
  const rotulo = { adicionar: "Adicionar", tirar: "Tirar da turma", mudar: "Mudar de turma" }[modo];
  const semOpcao =
    modo === "adicionar" ? "Ele já está em todas as turmas." : modo === "tirar" ? "Ele não está em nenhuma turma." : dele.length === 0 ? "Ele não está em nenhuma turma: use \"Adicionar a uma turma\"." : "Ele já está em todas as turmas: não há para onde mudar.";
  const podeMudar = modo !== "mudar" || (dele.length > 0 && outras.length > 0);

  return (
    <Modal
      {...saida}
      aoFechar={() => !salvando && saida.fechar()}
      tamanho="pequeno"
      titulo={titulo}
      legenda={legenda}
      rodape={
        <div className="flex flex-wrap justify-end gap-2">
          <Botao onClick={saida.fechar} disabled={salvando}>Cancelar</Botao>
          <Botao variante={modo === "tirar" ? "perigo" : "primario"} disabled={turma == null || !podeMudar} ocupado={salvando} onClick={() => confirmar()}>
            {rotulo}
          </Botao>
        </div>
      }
    >
      {opcoes.length === 0 || !podeMudar ? (
        <Aviso tom="info">{semOpcao}</Aviso>
      ) : (
        <div className="flex flex-col gap-4">
          {modo === "mudar" &&
            (de != null || dele.length === 1 ? (
              <p className="text-[15px] text-tinta-2">
                Sai de <strong className="font-semibold text-tinta">{nomeDe(origem)}</strong>
              </p>
            ) : (
              <Campo rotulo="Sai de">
                {(id) => (
                  <select id={id} value={origem ?? ""} onChange={(e) => setOrigem(Number(e.target.value))} className="campo">
                    {dele.map((t) => (
                      <option key={t.id} value={t.id}>{t.nome}</option>
                    ))}
                  </select>
                )}
              </Campo>
            ))}
          <Campo rotulo={modo === "mudar" ? "Vai para" : "Turma"}>
            {(id) => (
              <select id={id} value={turma ?? ""} onChange={(e) => setTurma(Number(e.target.value))} className="campo">
                {opcoes.map((t) => (
                  <option key={t.id} value={t.id}>{t.nome}</option>
                ))}
              </select>
            )}
          </Campo>
        </div>
      )}
      {erro && <Aviso tom="erro" className="mt-3">{erro}</Aviso>}
    </Modal>
  );
}
