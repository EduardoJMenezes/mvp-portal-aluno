"use client";

// Os itens de uma questão de somatória, na aula: o aluno marca os que acha corretos e a soma sai
// sozinha. Depois da resposta, cada item diz se foi julgado certo.

import { TextoFormatado } from "@/lib/texto";
import { alternarItem, emOrdem, entraNaSoma } from "@/lib/somatoria";

const Valor = ({ item, cor }: { item: string; cor: string }) => (
  <span aria-hidden="true" className={`mt-0.5 flex h-7 min-w-9 shrink-0 items-center justify-center rounded-md border px-1.5 text-sm font-semibold tabular-nums ${cor}`}>
    {item}
  </span>
);

const Soma = ({ rotulo, soma, className = "text-tinta" }: { rotulo: string; soma: string; className?: string }) => (
  <span className="text-[15px] text-tinta-2">
    {rotulo} <strong className={`text-lg tabular-nums ${className}`}>{soma || "00"}</strong>
  </span>
);

/** Antes de confirmar: marca quantos quiser. `soma` vazia: nenhum marcado. */
export function ItensParaMarcar({ nome, alternativas, soma, aoMudar, ocupado }: { nome: string; alternativas: Record<string, string>; soma: string; aoMudar: (soma: string) => void; ocupado: boolean }) {
  return (
    <>
      <fieldset className="mt-5 flex flex-col gap-2.5" disabled={ocupado}>
        <legend className="mb-2.5 text-[14px] text-suave">Marque todos os itens corretos. A soma sai sozinha.</legend>
        {emOrdem(alternativas).map(([item, texto]) => {
          const marcado = entraNaSoma(item, soma);
          return (
            <label
              key={item}
              className={`flex cursor-pointer items-start gap-3 rounded-cartao border px-4 py-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-acento ${
                marcado ? "border-acento bg-lilas" : "border-borda bg-papel hover:border-suave"
              }`}
            >
              <input type="checkbox" checked={marcado} onChange={() => aoMudar(alternarItem(item, soma))} aria-label={`Item ${item} de ${nome}`} className="sr-only" />
              <Valor item={item} cor={marcado ? "border-acento bg-acento text-white" : "border-borda-campo text-tinta-2"} />
              <TextoFormatado texto={texto} compacto className="min-w-0 flex-1 pt-0.5" />
            </label>
          );
        })}
      </fieldset>
      <p role="status" className="mt-4">
        <Soma rotulo="Soma:" soma={soma} />
      </p>
    </>
  );
}

/** Resposta registrada, correção ainda guardada (gabarito no fim): só o que ele marcou. */
export function ItensMarcados({ alternativas, soma }: { alternativas: Record<string, string>; soma: string }) {
  return (
    <>
      <ul className="mt-5 flex flex-col gap-2">
        {emOrdem(alternativas).map(([item, texto]) => {
          const marcado = entraNaSoma(item, soma);
          return (
            <li key={item} className={`flex items-start gap-3 rounded-cartao border px-4 py-3 ${marcado ? "border-acento bg-lilas" : "border-borda bg-papel"}`}>
              <Valor item={item} cor={marcado ? "border-acento bg-acento text-white" : "border-borda-campo text-tinta-2"} />
              <div className="min-w-0 flex-1">
                <TextoFormatado texto={texto} compacto />
                {marcado && <p className="mt-1 text-[13px] font-semibold text-acento-forte">Você marcou</p>}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-4">
        <Soma rotulo="Sua soma:" soma={soma} />
      </p>
    </>
  );
}

/**
 * A correção. Verde é item correto, vermelho é item julgado errado — e o texto diz qual dos dois
 * erros foi: marcar um incorreto ou deixar um correto de fora. `marcada` nula: prévia do professor.
 */
export function ItensCorrigidos({ alternativas, gabarito, marcada, comentarios }: { alternativas: Record<string, string>; gabarito: string; marcada: string | null; comentarios?: Record<string, string> }) {
  const itens = emOrdem(alternativas);
  const julgouBem = (item: string) => entraNaSoma(item, marcada) === entraNaSoma(item, gabarito);
  const certos = itens.filter(([item]) => julgouBem(item)).length;
  return (
    <>
      <ul className="mt-5 flex flex-col gap-2">
        {itens.map(([item, texto]) => {
          const correto = entraNaSoma(item, gabarito);
          const errou = marcada !== null && !julgouBem(item);
          const marcou = entraNaSoma(item, marcada);
          const leitura =
            marcada === null
              ? correto ? "Correto" : "Incorreto"
              : correto
                ? marcou ? "Correto, e você marcou" : "Correto, e você não marcou"
                : marcou ? "Incorreto, e você marcou" : "Incorreto, e você não marcou";
          return (
            <li key={item} className={`flex items-start gap-3 rounded-cartao border px-4 py-3 ${errou ? "border-erro-borda bg-erro-fundo" : correto ? "border-sucesso-borda bg-sucesso-fundo" : "border-borda bg-papel"}`}>
              <Valor item={item} cor={errou ? "border-erro bg-erro text-white" : correto ? "border-sucesso bg-sucesso text-white" : "border-borda-campo text-tinta-2"} />
              <div className="min-w-0 flex-1">
                <TextoFormatado texto={texto} compacto />
                <p className={`mt-1 text-[13px] font-semibold ${errou ? "text-erro" : correto ? "text-sucesso" : "text-suave"}`}>{leitura}</p>
                {/* Como na múltipla escolha: o comentário do que ele errou e o do que é correto. */}
                {(errou || correto || marcada === null) && comentarios?.[item] && (
                  <div className="mt-1.5 border-t border-current/10 pt-1.5 text-tinta-2">
                    <TextoFormatado texto={comentarios[item]} compacto />
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 flex flex-wrap items-baseline gap-x-5 gap-y-1">
        <Soma rotulo="Soma correta:" soma={gabarito} className="text-sucesso" />
        {marcada !== null && marcada !== gabarito && (
          <>
            <Soma rotulo="Sua soma:" soma={marcada} className="text-erro" />
            <span className="text-[14px] text-suave">
              Você acertou {certos} de {itens.length} itens; a questão só vale com todos.
            </span>
          </>
        )}
      </p>
    </>
  );
}
