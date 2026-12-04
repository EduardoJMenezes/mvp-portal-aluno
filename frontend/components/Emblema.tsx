"use client";

import { Flame, Layers } from "lucide-react";
import type { DesenhoDoEmblema, NivelDoEmblema } from "@/lib/api";
import { iconeDoModulo, partesDoNome } from "@/lib/icones";

// O emblema é uma medalha: a moldura diz o nível (bronze, prata, ouro) e o miolo é a arte que o
// professor subiu ou, sem ela, o ícone do capítulo, a letra da camada ou a chama da ofensiva.

export const MOLDURA: Record<NivelDoEmblema, { anel: string; fundo: string; rotulo: string }> = {
  BRONZE: { anel: "#b87333", fundo: "#fbefe4", rotulo: "Bronze" },
  PRATA: { anel: "#9aa6b2", fundo: "#f1f4f7", rotulo: "Prata" },
  OURO: { anel: "#e0a800", fundo: "#fff7d6", rotulo: "Ouro" },
  UNICO: { anel: "#e8590c", fundo: "#fff1e6", rotulo: "" },
};

const LADO = { pino: 18, pequeno: 44, normal: 72, grande: 104 };

/** O que vai no meio da medalha. */
function Miolo({ emblema, lado }: { emblema: DesenhoDoEmblema; lado: number }) {
  if (emblema.arte_versao) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={`/api/emblemas/${emblema.codigo}/arte?v=${emblema.arte_versao}`} alt="" className="size-full rounded-full object-cover" loading="lazy" decoding="async" />
    );
  }
  const pequeno = lado < 30;
  if (emblema.tipo === "OFENSIVA") {
    const semanas = emblema.codigo.split("-")[1];
    return (
      <span className="flex flex-col items-center leading-none text-[#e8590c]">
        <Flame style={{ width: lado * 0.42, height: lado * 0.42 }} fill="#fab005" strokeWidth={2} />
        {!pequeno && <span className="font-titulo font-bold tabular-nums" style={{ fontSize: lado * 0.2 }}>{semanas}</span>}
      </span>
    );
  }
  if (emblema.tipo === "CAMADA") {
    return (
      <span className="flex flex-col items-center leading-none text-acento-forte">
        {!pequeno && <Layers style={{ width: lado * 0.22, height: lado * 0.22 }} strokeWidth={2} />}
        <span className="font-titulo font-extrabold" style={{ fontSize: lado * (pequeno ? 0.55 : 0.36) }}>{emblema.camada}</span>
      </span>
    );
  }
  const Icone = iconeDoModulo({ nome: emblema.nome, icone: emblema.icone });
  const codigo = partesDoNome(emblema.nome).codigo;
  return (
    <span className="flex flex-col items-center leading-none text-acento">
      <Icone style={{ width: lado * (codigo && !pequeno ? 0.36 : 0.5), height: lado * (codigo && !pequeno ? 0.36 : 0.5) }} strokeWidth={1.8} />
      {codigo && !pequeno && <span className="mt-0.5 font-titulo font-bold text-tinta" style={{ fontSize: lado * 0.17 }}>{codigo}</span>}
    </span>
  );
}

/**
 * A medalha. `bloqueado`: ainda por ganhar (cinza, anel tracejado). O nome vai no `title` e para
 * o leitor de tela; quem mostra o texto ao lado é a tela.
 */
export function Medalha({
  emblema,
  nivel,
  tamanho = "normal",
  bloqueado = false,
  className = "",
}: {
  emblema: DesenhoDoEmblema;
  nivel?: NivelDoEmblema;
  tamanho?: keyof typeof LADO;
  bloqueado?: boolean;
  className?: string;
}) {
  const lado = LADO[tamanho];
  const moldura = MOLDURA[nivel ?? (emblema.tipo === "OFENSIVA" ? "UNICO" : "PRATA")];
  const borda = Math.max(2, Math.round(lado / 14));
  const descricao = `${emblema.nome}${nivel && MOLDURA[nivel].rotulo ? ` (${MOLDURA[nivel].rotulo})` : ""}`;
  return (
    <span
      role="img"
      aria-label={bloqueado ? `${descricao}, ainda por ganhar` : descricao}
      title={descricao}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full ${bloqueado ? "opacity-55 grayscale" : ""} ${className}`}
      style={{
        width: lado,
        height: lado,
        background: bloqueado ? "var(--color-gelo)" : moldura.fundo,
        border: `${borda}px ${bloqueado ? "dashed" : "solid"} ${bloqueado ? "var(--color-borda)" : moldura.anel}`,
        boxShadow: bloqueado || tamanho === "pino" ? undefined : `inset 0 0 0 ${Math.max(1, borda / 2)}px #ffffffaa, 0 2px 0 ${moldura.anel}55`,
      }}
    >
      <Miolo emblema={emblema} lado={lado} />
      {nivel === "OURO" && !bloqueado && tamanho !== "pino" && <span aria-hidden="true" className="brilho-de-ouro pointer-events-none absolute inset-0 rounded-full" />}
    </span>
  );
}
