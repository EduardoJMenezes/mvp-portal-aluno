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
      {periodo === "SEMANA" && atual?.evolucao && <SuaSemana {...atual.evolucao} />}
      <p className="text-[12px] text-suave">{periodo === "SEMANA" ? "Conta o tempo em sessão na sala, de segunda a domingo." : "Conta o tempo em sessão na sala desde o começo."}</p>
    </div>
  );
}

/**
 * Você contra você: a barra enche até o total da semana passada e a frase diz quanto falta para
 * passá-lo (ou quanto já passou). A posição no ranking fica com o top 10; aqui, só a própria evolução.
 */
function SuaSemana({ esta_semana, semana_passada }: { esta_semana: number; semana_passada: number }) {
  const passou = esta_semana > semana_passada;
  const frase =
    semana_passada < 60
      ? esta_semana >= 60
        ? `Você já estudou ${tempoEstudado(esta_semana)} na sala esta semana.`
        : "Comece uma sessão: o tempo desta semana aparece aqui."
      : passou
        ? `Você já passou a semana passada em ${tempoEstudado(Math.max(60, esta_semana - semana_passada))}.`
        : `Faltam ${tempoEstudado(Math.max(60, semana_passada - esta_semana))} para igualar a semana passada.`;
  const cheio = semana_passada < 60 ? (esta_semana >= 60 ? 100 : 0) : Math.min(100, (esta_semana / semana_passada) * 100);
  return (
    <div className="rounded-lg border border-borda px-3 py-2.5">
      <p className="flex items-baseline justify-between gap-2 text-[13px]">
        <span className="font-semibold text-tinta">Sua semana</span>
        {semana_passada >= 60 && (
          <span className="tabular-nums text-suave">
            {tempoEstudado(esta_semana)} de {tempoEstudado(semana_passada)}
          </span>
        )}
      </p>
      <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-gelo" aria-hidden="true">
        <span className={`barra-cresce block h-full rounded-full ${passou ? "bg-sucesso-vivo" : "bg-acento"}`} style={{ width: `${cheio}%` }} />
      </span>
      <p className={`mt-1.5 text-[13px] ${passou ? "font-medium text-sucesso" : "text-tinta-2"}`}>{frase}</p>
    </div>
  );
}
