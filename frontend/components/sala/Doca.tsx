"use client";

import { ChevronDown, LogOut, Maximize2, Users } from "lucide-react";
import { usePathname } from "next/navigation";
import { Botao, BotaoIcone, BotaoLink } from "@/components/ui";
import { Chat, QuadroDaSala } from "./Sala";
import { useSala } from "./useSala";

/**
 * A sala no canto da tela, em qualquer página do portal: o aluno abre a aula e continua na sala,
 * sem segunda aba. Fechada, é um botão com quantos estão estudando e as mensagens novas. Na prova
 * de um simulado ela some (o status dele continua "fazendo simulado").
 */
export function Doca() {
  const s = useSala();
  const caminho = usePathname() ?? "/";
  if (!s.disponivel || s.emProva || caminho.startsWith("/sala")) return null;
  const estudando = s.sala?.presentes.filter((p) => !p.equipe).length ?? 0;

  if (!s.aberta) {
    return (
      <button
        type="button"
        onClick={() => s.setAberta(true)}
        className="fixed bottom-4 right-4 z-30 flex items-center gap-2 rounded-full border-2 border-[#2b2140] bg-papel py-2 pl-3 pr-4 text-[14px] font-semibold text-tinta shadow-suave transition-transform hover:-translate-y-0.5 active:scale-95 print:hidden"
        aria-label={`Sala de estudo: ${estudando} estudando${s.naoLidas ? `, ${s.naoLidas} mensagens novas` : ""}`}
      >
        <span className="relative">
          <Users className="size-5 text-acento" aria-hidden="true" />
          {s.naSala && <span aria-hidden="true" className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-papel bg-sucesso-vivo" />}
        </span>
        <span>{s.naSala ? "Sala de estudo" : s.podeSentar ? "Entrar na sala de estudo" : "Sala de estudo"}</span>
        {estudando > 0 && <span className="rounded-full bg-lilas px-2 text-[12px] tabular-nums text-acento-forte">{estudando}</span>}
        {s.naoLidas > 0 && <span className="rounded-full bg-erro-vivo px-2 text-[12px] tabular-nums text-white">{s.naoLidas}</span>}
      </button>
    );
  }

  return (
    <section
      aria-label="Sala de estudo"
      className="fixed bottom-4 right-4 z-30 flex max-h-[min(44rem,calc(100dvh-6rem))] w-[min(24rem,calc(100vw-2rem))] flex-col gap-3 overflow-y-auto rounded-cartao border-2 border-[#2b2140] bg-papel p-3 shadow-suave print:hidden"
    >
      <header className="flex items-center gap-1">
        <h2 className="flex flex-1 items-center gap-2 font-titulo text-[15px] font-bold text-tinta">
          <Users className="size-4 text-acento" aria-hidden="true" /> Sala de estudo
        </h2>
        <BotaoLink href="/sala/" tamanho="mini" variante="neutro">
          <Maximize2 className="size-3.5" aria-hidden="true" /> Tela cheia
        </BotaoLink>
        <BotaoIcone rotulo="Minimizar a sala" icone={ChevronDown} onClick={() => s.setAberta(false)} />
      </header>

      <QuadroDaSala sala={s.sala} compacta />

      {s.podeSentar && !s.naSala ? (
        <div className="flex flex-col gap-2 rounded-lg bg-lilas p-3 text-[14px] text-tinta">
          <p>Entre para ganhar uma mesa: os colegas veem que você está estudando, e a sala vai com você para a aula, o capítulo e o PDF.</p>
          <Botao variante="primario" tamanho="pequeno" onClick={s.entrar}>
            Entrar na sala
          </Botao>
        </div>
      ) : (
        <Chat sala={s.sala} aoMudar={s.atualizar} alturaMaxima="14rem" />
      )}
      {s.erro && <p role="alert" className="text-[13px] text-erro">{s.erro}</p>}
      {s.naSala && (
        <Botao variante="discreto" tamanho="mini" onClick={s.sair} className="self-start">
          <LogOut className="size-3.5" aria-hidden="true" /> Sair da sala
        </Botao>
      )}
    </section>
  );
}
