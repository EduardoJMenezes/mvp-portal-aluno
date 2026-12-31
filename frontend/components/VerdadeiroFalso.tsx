"use client";

// Os itens de uma questão de verdadeiro ou falso, na aula: o aluno julga cada um, e só confirma
// com todos julgados. Depois da resposta, cada item diz se foi julgado certo.

import { emOrdem } from "@/lib/somatoria";
import { TextoFormatado } from "@/lib/texto";
import { julgamentoDo, julgar, sequenciaEscrita, type Julgamento } from "@/lib/verdadeiroFalso";

const NOME: Record<Julgamento, string> = { V: "Verdadeiro", F: "Falso" };

/** Os dois botões de um item: V e F. Serve ao aluno e ao formulário do professor. */
export function BotoesVF({ grupo, item, valor, aoJulgar, certo = false }: { grupo: string; item: string; valor: Julgamento | ""; aoJulgar: (valor: Julgamento) => void; certo?: boolean }) {
  return (
    <span role="radiogroup" aria-label={`Item ${item}`} className="flex shrink-0 gap-1.5">
      {(["V", "F"] as const).map((v) => (
        <label
          key={v}
          className={`flex size-11 cursor-pointer items-center justify-center rounded-md border text-[15px] font-semibold transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-acento ${
            valor === v ? (certo ? "border-sucesso bg-sucesso text-white" : "border-acento bg-acento text-white") : "border-borda-campo bg-papel text-tinta-2 hover:border-suave"
          }`}
        >
          <input type="radio" name={`${grupo}-${item}`} value={v} checked={valor === v} onChange={() => aoJulgar(v)} className="sr-only" />
          <span aria-hidden="true">{v}</span>
          <span className="sr-only">{NOME[v]}</span>
        </label>
      ))}
    </span>
  );
}

const Letra = ({ valor, cor }: { valor: string; cor: string }) => (
  <span aria-hidden="true" className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border text-sm font-semibold ${cor}`}>
    {valor}
  </span>
);

/** Antes de confirmar. `sequencia` pode ter item em branco. */
export function ItensParaJulgar({ nome, alternativas, sequencia, aoMudar, ocupado }: { nome: string; alternativas: Record<string, string>; sequencia: string; aoMudar: (sequencia: string) => void; ocupado: boolean }) {
  const itens = emOrdem(alternativas);
  const faltam = itens.filter(([item]) => !julgamentoDo(item, sequencia)).length;
  return (
    <>
      <fieldset className="mt-5 flex flex-col gap-2.5" disabled={ocupado}>
        <legend className="mb-2.5 text-[14px] text-suave">Julgue cada item: V para verdadeiro, F para falso.</legend>
        {itens.map(([item, texto]) => {
          const valor = julgamentoDo(item, sequencia);
          return (
            <div key={item} className={`flex items-start gap-3 rounded-cartao border px-4 py-3 ${valor ? "border-acento bg-lilas" : "border-borda bg-papel"}`}>
              <BotoesVF grupo={nome} item={item} valor={valor} aoJulgar={(v) => aoMudar(julgar(item, v, sequencia))} />
              <TextoFormatado texto={texto} compacto className="min-w-0 flex-1 pt-2" />
            </div>
          );
        })}
      </fieldset>
      <p role="status" className="mt-4 text-[14px] text-suave">
        {faltam === 0 ? "Todos os itens julgados." : faltam === 1 ? "Falta julgar 1 item." : `Falta julgar ${faltam} itens.`}
      </p>
    </>
  );
}

/** Resposta registrada, correção ainda guardada (gabarito no fim): só como ele julgou. */
export function ItensJulgados({ alternativas, sequencia }: { alternativas: Record<string, string>; sequencia: string }) {
  return (
    <ul className="mt-5 flex flex-col gap-2">
      {emOrdem(alternativas).map(([item, texto]) => {
        const valor = julgamentoDo(item, sequencia);
        return (
          <li key={item} className="flex items-start gap-3 rounded-cartao border border-borda bg-papel px-4 py-3">
            <Letra valor={valor} cor="border-acento bg-acento text-white" />
            <div className="min-w-0 flex-1">
              <TextoFormatado texto={texto} compacto />
              {valor && <p className="mt-1 text-[13px] font-semibold text-acento-forte">Você marcou {NOME[valor].toLowerCase()}</p>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * A correção. A letra é sempre o gabarito do item; verde é item julgado certo, vermelho é julgado
 * errado, e o texto diz o que ele marcou. `marcada` nula: prévia do professor.
 */
export function JulgamentoCorrigido({ alternativas, gabarito, marcada, comentarios }: { alternativas: Record<string, string>; gabarito: string; marcada: string | null; comentarios?: Record<string, string> }) {
  const itens = emOrdem(alternativas);
  const certos = itens.filter(([item]) => julgamentoDo(item, marcada) === julgamentoDo(item, gabarito)).length;
  return (
    <>
      <ul className="mt-5 flex flex-col gap-2">
        {itens.map(([item, texto]) => {
          const certa = julgamentoDo(item, gabarito);
          const dele = julgamentoDo(item, marcada);
          const errou = marcada !== null && dele !== certa;
          const acertou = marcada !== null && !errou;
          const nome = certa ? NOME[certa] : "";
          return (
            <li key={item} className={`flex items-start gap-3 rounded-cartao border px-4 py-3 ${errou ? "border-erro-borda bg-erro-fundo" : acertou ? "border-sucesso-borda bg-sucesso-fundo" : "border-borda bg-papel"}`}>
              <Letra valor={certa} cor={errou ? "border-erro bg-erro text-white" : acertou ? "border-sucesso bg-sucesso text-white" : "border-borda-campo text-tinta-2"} />
              <div className="min-w-0 flex-1">
                <TextoFormatado texto={texto} compacto />
                <p className={`mt-1 text-[13px] font-semibold ${errou ? "text-erro" : acertou ? "text-sucesso" : "text-suave"}`}>
                  {marcada === null ? nome : errou ? `${nome}, e você marcou ${dele ? NOME[dele].toLowerCase() : "nada"}` : `${nome}, e você acertou`}
                </p>
                {comentarios?.[item] && (
                  <div className="mt-1.5 border-t border-current/10 pt-1.5 text-tinta-2">
                    <TextoFormatado texto={comentarios[item]} compacto />
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 flex flex-wrap items-baseline gap-x-5 gap-y-1 text-[15px] text-tinta-2">
        <span>Gabarito: <strong className="text-sucesso">{sequenciaEscrita(gabarito)}</strong></span>
        {marcada !== null && marcada !== gabarito && (
          <>
            <span>Sua resposta: <strong className="text-erro">{sequenciaEscrita(marcada)}</strong></span>
            <span className="text-[14px] text-suave">Você acertou {certos} de {itens.length} itens; a questão só vale com todos.</span>
          </>
        )}
      </p>
    </>
  );
}
