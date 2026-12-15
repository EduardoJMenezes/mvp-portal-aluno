"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { Aviso, Botao, Campo, Cartao, Pagina } from "@/components/ui";
import { api } from "@/lib/api";
import { mudarPreferencias, retorno, usePreferencias } from "@/lib/feedback";
import { inicioDe, useSessao, useUsuario } from "@/lib/sessao";

export default function PaginaDaConta() {
  return (
    <Suspense>
      <Conta />
    </Suspense>
  );
}

const PAPEL: Record<string, string> = { ADMIN: "Administrador", GERENCIADOR: "Gerenciador", ALUNO: "Aluno" };

function Conta() {
  const usuario = useUsuario();
  const { entrou, sair } = useSessao();
  const router = useRouter();
  const pedidoPeloEndereco = useSearchParams().get("trocar") === "1";
  const obrigatoria = usuario.trocar_senha || pedidoPeloEndereco;

  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function trocar(e: FormEvent) {
    e.preventDefault();
    setErro("");
    setSucesso(false);
    if (nova.length < 10) return setErro("A nova senha precisa de pelo menos 10 caracteres.");
    if (nova !== confirmacao) return setErro("A confirmação não bate com a nova senha.");
    setEnviando(true);
    try {
      const { usuario: atualizado } = await api.trocarSenha(atual, nova);
      entrou(atualizado);
      setAtual("");
      setNova("");
      setConfirmacao("");
      setSucesso(true);
      if (usuario.trocar_senha) router.replace(inicioDe(atualizado));
    } catch (ex) {
      setErro(ex instanceof Error ? ex.message : "Não foi possível trocar a senha.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Pagina titulo="Minha conta" estreita>
      {obrigatoria && usuario.trocar_senha && (
        <Aviso tom="atencao" titulo="Troque a senha temporária para continuar">
          Esta senha foi criada pelo professor. Escolha uma sua para liberar o portal.
        </Aviso>
      )}

      <Cartao className="p-6">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-suave">Nome</dt>
            <dd className="mt-0.5 text-[15px] text-tinta">{usuario.nome}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-suave">E-mail</dt>
            <dd className="mt-0.5 break-all text-[15px] text-tinta">{usuario.email}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-suave">Papel</dt>
            <dd className="mt-0.5 text-[15px] text-tinta">{PAPEL[usuario.papel]}</dd>
          </div>
          {usuario.turmas.length > 0 && (
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-suave">Turmas</dt>
              <dd className="mt-0.5 text-[15px] text-tinta">{usuario.turmas.join(", ")}</dd>
            </div>
          )}
        </dl>
      </Cartao>

      <SonsEAnimacoes />

      <Cartao className="p-6">
        <h2 className="text-lg font-semibold text-tinta">Trocar senha</h2>
        <p className="mt-1 text-[15px] text-suave">Pelo menos 10 caracteres. Uma frase curta é mais fácil de lembrar e mais difícil de adivinhar. Trocar a senha encerra as outras sessões.</p>
        <form onSubmit={trocar} className="mt-5 flex flex-col gap-4">
          <Campo rotulo={usuario.trocar_senha ? "Senha temporária" : "Senha atual"}>
            {(id) => <input id={id} type="password" autoComplete="current-password" required value={atual} onChange={(e) => setAtual(e.target.value)} className="campo" />}
          </Campo>
          <Campo rotulo="Nova senha">
            {(id) => <input id={id} type="password" autoComplete="new-password" required minLength={10} maxLength={72} value={nova} onChange={(e) => setNova(e.target.value)} className="campo" />}
          </Campo>
          <Campo rotulo="Confirme a nova senha">
            {(id) => <input id={id} type="password" autoComplete="new-password" required value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} className="campo" />}
          </Campo>
          {erro && <Aviso tom="erro">{erro}</Aviso>}
          {sucesso && <Aviso tom="sucesso">Senha trocada. As outras sessões desta conta foram encerradas.</Aviso>}
          <div className="flex flex-wrap gap-2">
            <Botao type="submit" variante="primario" disabled={!atual || !nova || !confirmacao} ocupado={enviando}>
              {enviando ? "Salvando…" : "Trocar senha"}
            </Botao>
            <Botao onClick={() => sair()}>Sair</Botao>
          </div>
        </form>
      </Cartao>
    </Pagina>
  );
}

/** As duas chaves do retorno do portal. Valem neste aparelho (ver lib/feedback.ts). */
function SonsEAnimacoes() {
  const preferencias = usePreferencias();
  return (
    <Cartao className="p-6">
      <h2 className="text-lg font-semibold text-tinta">Sons e animações</h2>
      <p className="mt-1 text-[15px] text-suave">Valem neste aparelho. No celular, o som vem junto com uma vibração curta.</p>
      <div className="mt-4 flex flex-col divide-y divide-borda">
        <Chave
          rotulo="Sons"
          detalhe="Um toque curto ao acertar, ao errar e ao terminar uma aula."
          ligada={preferencias.sons}
          aoMudar={(sons) => {
            mudarPreferencias({ sons });
            if (sons) retorno.acerto();
          }}
        />
        <Chave
          rotulo="Animações"
          detalhe="Transições entre telas e as comemorações. Desligadas, tudo aparece direto."
          ligada={preferencias.animacoes}
          aoMudar={(animacoes) => mudarPreferencias({ animacoes })}
        />
      </div>
    </Cartao>
  );
}

function Chave({ rotulo, detalhe, ligada, aoMudar }: { rotulo: string; detalhe: string; ligada: boolean; aoMudar: (ligada: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-3">
      <span className="min-w-0">
        <span className="block font-medium text-tinta">{rotulo}</span>
        <span className="block text-[14px] text-suave">{detalhe}</span>
      </span>
      <input type="checkbox" role="switch" aria-label={rotulo} checked={ligada} onChange={(e) => aoMudar(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden="true"
        className="relative h-7 w-12 shrink-0 rounded-full bg-borda-campo/60 transition-colors duration-200 peer-checked:bg-acento peer-focus-visible:ring-2 peer-focus-visible:ring-acento peer-focus-visible:ring-offset-2 after:absolute after:left-1 after:top-1 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform after:duration-200 after:ease-mola peer-checked:after:translate-x-5"
      />
    </label>
  );
}
