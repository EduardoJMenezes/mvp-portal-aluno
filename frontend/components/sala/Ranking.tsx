"use client";

import { Trophy } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Abas } from "@/components/ui";
import { api, type NoRankingDaSala, type PeriodoDoRanking, type RankingDaSala } from "@/lib/api";
import { tempoEstudado } from "@/lib/formato";

const MEDALHA = ["#f6b400", "#a8b2c1", "#c8814a"];

function Linha({ n }: { n: NoRankingDaSala }) {
  return (
    <li className={`flex items-center gap-3 rounded-lg px-2 py-1.5 ${n.voce ? "bg-lilas" : ""}`}>
      <span
        className="grid size-7 shrink-0 place-items-center rounded-full text-[13px] font-bold tabular-nums"
        style={n.posicao <= 3 ? { background: MEDALHA[n.posicao - 1], color: "#fff" } : undefined}
      >
        {n.posicao}º
      </span>
      <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-tinta">{n.voce ? "Você" : n.nome}</span>
      <span className="shrink-0 text-[13px] tabular-nums text-tinta-2">{tempoEstudado(n.segundos)}</span>
    </li>
  );
}

/**
 * Quem mais estudou na sala: a semana (segunda a domingo, como a ofensiva) primeiro, e o geral ao
 * lado. O top 10 e, para quem está fora, só a própria linha.
 */
export function RankingDaSala({ ativo = true }: { ativo?: boolean }) {
  const [periodo, setPeriodo] = useState<PeriodoDoRanking>("SEMANA");
  const [ranking, setRanking] = useState<RankingDaSala | null>(null);
  const [erro, setErro] = useState("");

  const carregar = useCallback(async () => {
    try {
      setRanking(await api.rankingDaSala(periodo));
      setErro("");
    } catch (ex) {
      setErro(ex instanceof Error ? ex.message : "Não foi possível carregar o ranking.");
    }
  }, [periodo]);

  useEffect(() => {
    if (!ativo) return;
    void carregar();
    const id = setInterval(() => void carregar(), 60_000);
    return () => clearInterval(id);
  }, [ativo, carregar]);

  const atual = ranking?.periodo === periodo ? ranking : null;
  const voceFora = atual?.voce && !atual.top.some((n) => n.voce) ? atual.voce : null;

  return (
    <div className="flex flex-col gap-2">
      <Abas
        abas={[
          { valor: "SEMANA", rotulo: "Esta semana" },
          { valor: "GERAL", rotulo: "Geral" },
        ]}
        atual={periodo}
        aoTrocar={setPeriodo}
      />
      {erro && <p role="alert" className="text-[13px] text-erro">{erro}</p>}
      {!atual ? (
        <p className="px-2 py-6 text-center text-[13px] text-suave">Carregando…</p>
      ) : atual.top.length === 0 ? (
        <p className="flex flex-col items-center gap-1 px-2 py-6 text-center text-[13px] text-suave">
          <Trophy className="size-5" aria-hidden="true" />
          {periodo === "SEMANA" ? "Ninguém estudou na sala esta semana ainda. O primeiro lugar está livre." : "Ninguém estudou na sala ainda."}
        </p>
      ) : (
        <ol className="flex flex-col gap-0.5" aria-label={periodo === "SEMANA" ? "Quem mais estudou esta semana" : "Quem mais estudou desde o começo"}>
          {atual.top.map((n) => (
            <Linha key={n.usuario_id} n={n} />
          ))}
        </ol>
      )}
      {voceFora && (
        <ol className="border-t border-borda pt-1">
          <Linha n={voceFora} />
        </ol>
      )}
      <p className="text-[12px] text-suave">{periodo === "SEMANA" ? "Conta o tempo em sessão na sala, de segunda a domingo." : "Conta o tempo em sessão na sala desde o começo."}</p>
    </div>
  );
}
