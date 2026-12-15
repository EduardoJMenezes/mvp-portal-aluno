"use client";

import { Flame, Trophy } from "lucide-react";
import { Cartao, LinkDeSecao, LinkDeTitulo, Progresso, TituloDeSecao } from "@/components/ui";
import type { AndamentoDaOfensiva, Ofensiva, SituacaoDaSemana } from "@/lib/api";
import { enderecoDoCapitulo } from "@/lib/curso";
import { plural } from "@/lib/formato";

/**
 * A ofensiva semanal na home do aluno: quantas semanas seguidas ele cumpriu, o que falta nesta
 * semana (com o caminho direto para o capítulo) e o top 5 do curso. Fora do top 5, ele vê só a
 * própria ofensiva: a lista inteira e a posição dele não existem aqui.
 */
export function SuaOfensiva({ ofensiva }: { ofensiva: Ofensiva }) {
  const { atual, recorde, da_semana, top, situacao_da_semana } = ofensiva;
  if (!da_semana.length && atual === 0 && !top.length) return null;

  return (
    <section className="flex flex-col gap-3" aria-labelledby="titulo-ofensiva">
      <TituloDeSecao acao={<LinkDeSecao href="/conquistas/">Emblemas e avatar</LinkDeSecao>}>
        <span id="titulo-ofensiva">Sua ofensiva</span>
      </TituloDeSecao>
      <div className="grid gap-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Cartao className="flex flex-col gap-4 p-5">
          <div className="flex items-center gap-4">
            <span
              className={`grid size-14 shrink-0 place-items-center rounded-full ${atual > 0 ? "bg-atencao-fundo text-[#e8590c]" : "bg-gelo text-apagado"}`}
              aria-hidden
            >
              <Flame className="size-8" strokeWidth={2.2} fill={atual > 0 ? "#fab005" : "none"} />
            </span>
            <div className="min-w-0">
              <p className="font-titulo text-3xl font-bold tabular-nums leading-none text-tinta">
                {plural(atual, "semana", "semanas")}
              </p>
              <p className="mt-1 text-[15px] text-suave">{frase(atual, situacao_da_semana, da_semana)}</p>
            </div>
          </div>
          <UltimasSemanas semanas={ofensiva.ultimas_semanas} />
          {recorde > atual && <p className="text-[13px] text-suave">Seu recorde: {plural(recorde, "semana", "semanas")} seguidas.</p>}
          {da_semana.length > 0 && (
            <ul className="flex flex-col gap-3 border-t border-borda pt-4">
              {da_semana.map((a) => (
                <MetaDoModulo key={`${a.modulo_id}-${a.primeira_semana}`} andamento={a} />
              ))}
            </ul>
          )}
        </Cartao>
        <TopCinco top={top} noTop={ofensiva.no_top} atual={atual} />
      </div>
    </section>
  );
}

function frase(atual: number, situacao: SituacaoDaSemana, daSemana: AndamentoDaOfensiva[]): string {
  // O reparo vem antes de tudo: é o que salva a sequência, e só vale até quarta.
  const reparo = daSemana.find((a) => a.situacao === "REPARAVEL");
  if (reparo) {
    return atual > 0
      ? `A semana passada ficou faltando. Termine até ${dia(reparo.prazo_do_reparo)} e suas ${atual} ${atual === 1 ? "semana continua" : "semanas continuam"}.`
      : `A semana passada ficou faltando. Termine até ${dia(reparo.prazo_do_reparo)} para ela contar.`;
  }
  if (situacao === "CUMPRIDA") return "Semana garantida. Continue assim!";
  if (situacao === "EM_ANDAMENTO") return atual > 0 ? "Termine a meta desta semana para somar mais uma." : "Termine a meta desta semana para começar a sua ofensiva.";
  if (situacao === "PERDIDA") return "A meta desta semana passou. Na próxima, recomeça.";
  return atual > 0 ? "Esta semana não tem capítulo novo: sua ofensiva está guardada." : "Quando a agenda tiver um capítulo, a meta da semana aparece aqui.";
}

const COR: Record<SituacaoDaSemana, string> = {
  CUMPRIDA: "bg-[#fab005] border-[#e8590c]",
  EM_ANDAMENTO: "bg-papel border-acento border-dashed",
  REPARAVEL: "bg-atencao-fundo border-atencao-vivo border-dashed",
  PERDIDA: "bg-gelo border-borda",
  SEM_META: "bg-transparent border-borda border-dotted",
};

const LEGENDA: Record<SituacaoDaSemana, string> = {
  CUMPRIDA: "cumprida",
  EM_ANDAMENTO: "em andamento",
  REPARAVEL: "dá para recuperar até quarta",
  PERDIDA: "não cumprida",
  SEM_META: "sem capítulo",
};

/** As últimas semanas como bolinhas: dá para ver a sequência sem ler número nenhum. */
function UltimasSemanas({ semanas }: { semanas: Ofensiva["ultimas_semanas"] }) {
  if (semanas.length < 2) return null;
  return (
    <ol className="flex items-center gap-1.5" aria-label="Suas últimas semanas">
      {semanas.map((s) => (
        <li key={s.segunda} title={`Semana de ${diaMes(s.segunda)}: ${LEGENDA[s.situacao]}`} className={`size-4 rounded-full border-2 ${COR[s.situacao]}`}>
          <span className="sr-only">{`Semana de ${diaMes(s.segunda)}: ${LEGENDA[s.situacao]}`}</span>
        </li>
      ))}
    </ol>
  );
}

function MetaDoModulo({ andamento: a }: { andamento: AndamentoDaOfensiva }) {
  const feito = a.situacao === "CUMPRIDA";
  const reparo = a.situacao === "REPARAVEL";
  return (
    <li className={`flex flex-col gap-2 ${reparo ? "-mx-2 rounded-campo bg-atencao-fundo px-2 py-2" : ""}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <LinkDeTitulo href={enderecoDoCapitulo(a.modulo_id)} className="font-semibold">
          {a.modulo}
        </LinkDeTitulo>
        <span className={`text-[13px] ${feito ? "font-semibold text-sucesso" : reparo ? "font-semibold text-atencao" : "text-suave"}`}>
          {feito ? (a.reparada ? "Recuperada!" : "Feito!") : reparo ? `Recupere até ${dia(a.prazo_do_reparo)}` : a.situacao === "PERDIDA" ? "Prazo encerrado" : `até ${prazo(a.prazo)}`}
        </span>
      </div>
      {a.aulas > 0 && <Linha rotulo="Aulas" feitos={a.aulas_feitas} total={a.aulas} />}
      {a.questoes > 0 && <Linha rotulo="Questões" feitos={a.questoes_feitas} total={a.questoes} />}
    </li>
  );
}

function Linha({ rotulo, feitos, total }: { rotulo: string; feitos: number; total: number }) {
  return (
    <div className="grid grid-cols-[5.5rem_1fr_auto] items-center gap-3 text-[13px] text-suave">
      <span>{rotulo}</span>
      <Progresso feitos={feitos} total={total} rotulo={`${rotulo}: ${feitos} de ${total}`} />
      <span className="tabular-nums">
        {feitos}/{total}
      </span>
    </div>
  );
}

/** O top 5 do curso. Quem não está nele não ganha posição: ganha a própria ofensiva, ao lado. */
function TopCinco({ top, noTop, atual }: { top: Ofensiva["top"]; noTop: boolean; atual: number }) {
  return (
    <Cartao className="flex flex-col gap-3 p-5">
      <h3 className="flex items-center gap-2 font-semibold text-tinta">
        <Trophy className="size-5 text-atencao-vivo" aria-hidden />
        Top 5 do curso
      </h3>
      {top.length === 0 ? (
        <p className="text-[15px] text-suave">Ninguém fechou uma semana ainda. A primeira vaga pode ser sua.</p>
      ) : (
        <ol className="flex flex-col gap-1">
          {top.map((n) => (
            <li
              key={n.aluno_id}
              className={`flex items-center gap-3 rounded-campo px-2 py-1.5 text-[15px] ${n.voce ? "bg-lilas font-semibold text-acento-forte" : "text-tinta"}`}
            >
              <span className="w-6 text-center font-semibold tabular-nums text-suave">{n.posicao}º</span>
              <span className="min-w-0 flex-1 truncate">{n.voce ? `${n.nome} (você)` : n.nome}</span>
              <span className="flex items-center gap-1 tabular-nums">
                <Flame className="size-4 text-[#e8590c]" aria-hidden />
                {n.semanas}
              </span>
            </li>
          ))}
        </ol>
      )}
      {!noTop && atual > 0 && (
        <p className="border-t border-borda pt-3 text-[13px] text-suave">
          Você está com {plural(atual, "semana", "semanas")}. Cada semana fechada te aproxima do top 5.
        </p>
      )}
    </Cartao>
  );
}

function diaMes(data: string): string {
  const [, mes, dia] = data.split("-");
  return `${dia}/${mes}`;
}

/** O fim do reparo é a meia-noite de quinta: para o aluno, é "quarta-feira". */
function dia(iso: string): string {
  const vespera = new Date(new Date(iso).getTime() - 60_000);
  return vespera.toLocaleDateString("pt-BR", { weekday: "long", timeZone: "America/Sao_Paulo" });
}

/** O prazo é a meia-noite de segunda: para o aluno, é o domingo anterior. */
function prazo(iso: string): string {
  const domingo = new Date(new Date(iso).getTime() - 60_000);
  return domingo.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
}
