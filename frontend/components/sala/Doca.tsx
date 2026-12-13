"use client";

import { ChevronDown, Maximize2, Timer, Users } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Abas, Botao, BotaoIcone, BotaoLink } from "@/components/ui";
import { relogio } from "@/lib/formato";
import { Cronometro, useAgora } from "./Cronometro";
import { RankingDaSala } from "./Ranking";
import { Chat, Membros, QuadroDaSala } from "./Sala";
import { useSala } from "./useSala";

type Aba = "conversa" | "membros" | "ranking";

/** O tempo que falta, no botão da sala recolhida. */
function TempoQueFalta({ fim }: { fim: string }) {
  const agora = useAgora(true);
  return <span className="tabular-nums">{relogio(Math.max(0, Math.round((new Date(fim).getTime() - agora) / 1000)))}</span>;
}

/** Conversa, quem está na sala e o ranking: as três abas da sala, no painel e na tela cheia. */
export function AbasDaSala({ alturaDoChat }: { alturaDoChat: string }) {
  const s = useSala();
  const [aba, setAba] = useState<Aba>("conversa");
  const presentes = s.sala?.presentes.length ?? 0;
  return (
    <div className="flex min-h-0 flex-col gap-2">
      <Abas
        abas={[
          { valor: "conversa", rotulo: s.naoLidas ? `Conversa (${s.naoLidas})` : "Conversa" },
          { valor: "membros", rotulo: `Na sala (${presentes})` },
          { valor: "ranking", rotulo: "Ranking" },
        ]}
        atual={aba}
        aoTrocar={setAba}
      />
      {aba === "conversa" && <Chat sala={s.sala} aoMudar={s.atualizar} alturaMaxima={alturaDoChat} />}
      {aba === "membros" && (
        <div className="overflow-y-auto" style={{ maxHeight: alturaDoChat }}>
          <Membros sala={s.sala} />
        </div>
      )}
      {aba === "ranking" && <RankingDaSala />}
    </div>
  );
}

/**
 * A sala no canto da tela, em qualquer página do portal: o aluno abre a aula e continua na sala,
 * sem segunda aba. Recolhida, é um botão com o tempo que falta da sessão (ou quantos estão
 * estudando). Na prova de um simulado ela some (o relógio da sessão continua).
 */
export function Doca() {
  const s = useSala();
  const caminho = usePathname() ?? "/";
  if (!s.disponivel || s.emProva || caminho.startsWith("/sala")) return null;
  const estudando = s.sala?.presentes.length ?? 0;

  if (!s.aberta) {
    return (
      <button
        type="button"
        onClick={() => s.setAberta(true)}
        className="fixed bottom-4 right-4 z-30 flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-full border-2 border-[#2b2140] bg-papel py-2 pl-3 pr-4 text-[14px] font-semibold text-tinta shadow-suave transition-transform hover:-translate-y-0.5 active:scale-95 print:hidden"
        aria-label={`Sala de estudo: ${s.sessao ? `sessão em andamento, ${s.sessao.objetivo}` : `${estudando} estudando`}${s.naoLidas ? `, ${s.naoLidas} mensagens novas` : ""}`}
      >
        {s.sessao ? (
          <>
            <Timer className="size-5 shrink-0 text-acento" aria-hidden="true" />
            <TempoQueFalta fim={s.sessao.fim_previsto} />
            <span className="max-w-[10rem] truncate font-normal text-tinta-2">{s.sessao.objetivo}</span>
          </>
        ) : (
          <>
            <span className="relative">
              <Users className="size-5 text-acento" aria-hidden="true" />
              {s.naSala && <span aria-hidden="true" className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-papel bg-sucesso-vivo" />}
            </span>
            <span>{s.naSala || !s.podeSentar ? "Sala de estudo" : "Entrar na sala de estudo"}</span>
            {estudando > 0 && <span className="rounded-full bg-lilas px-2 text-[12px] tabular-nums text-acento-forte">{estudando}</span>}
          </>
        )}
        {s.naoLidas > 0 && <span className="rounded-full bg-erro-vivo px-2 text-[12px] tabular-nums text-white">{s.naoLidas}</span>}
      </button>
    );
  }

  return (
    <section
      aria-label="Sala de estudo"
      className="fixed bottom-4 right-4 z-30 flex max-h-[min(46rem,calc(100dvh-6rem))] w-[min(24rem,calc(100vw-2rem))] flex-col gap-3 overflow-y-auto rounded-cartao border-2 border-[#2b2140] bg-papel p-3 shadow-suave print:hidden"
    >
      <header className="flex items-center gap-1">
        <h2 className="flex flex-1 items-center gap-2 font-titulo text-[15px] font-bold text-tinta">
          <Users className="size-4 text-acento" aria-hidden="true" /> Sala de estudo
        </h2>
        <BotaoLink href="/sala/" tamanho="mini" variante="neutro">
          <Maximize2 className="size-3.5" aria-hidden="true" /> Tela cheia
        </BotaoLink>
        <BotaoIcone rotulo="Recolher a sala" icone={ChevronDown} onClick={() => s.setAberta(false)} />
      </header>

      <Cronometro recolher={s.sessao ? () => s.setAberta(false) : undefined} />

      {s.podeSentar && !s.naSala && (
        <div className="flex flex-col gap-2 rounded-lg bg-lilas p-3 text-[14px] text-tinta">
          <p>Escolha quanto tempo, o objetivo e o seu lugar. Os colegas veem o que você está estudando, e a sala vai junto para a aula, o capítulo e o PDF.</p>
          <Botao variante="primario" tamanho="pequeno" onClick={s.abrirEntrada}>
            Entrar na sala
          </Botao>
        </div>
      )}

      <QuadroDaSala sala={s.sala} />
      <AbasDaSala alturaDoChat="14rem" />
      {s.erro && <p role="alert" className="text-[13px] text-erro">{s.erro}</p>}
    </section>
  );
}
