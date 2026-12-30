"use client";

// A agenda (decisão 0012): eventos por turma que levam ao conteúdo ligado.

import { Lock } from "lucide-react";
import { BotaoLink, Etiqueta } from "@/components/ui";
import type { DestinoDoEvento, EventoDaAgenda } from "@/lib/api";
import { enderecoDoCapitulo } from "@/lib/curso";

const DIA = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "2-digit", month: "2-digit" });
const HORA = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
const CHAVE_DO_DIA = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });

/** Para onde o clique leva: a aula dentro do módulo, o módulo, a tela de lives ou o simulado. */
export function hrefDoDestino(d: DestinoDoEvento): string {
  switch (d.tipo) {
    case "AULA":
      return `/curso/aula/?modulo=${d.modulo_id}&item=${d.id}`;
    case "MODULO":
      return enderecoDoCapitulo(d.id);
    case "AULA_AO_VIVO":
      return "/aulas/";
    case "SIMULADO":
      return `/simulados/inicio/?id=${d.id}`;
  }
}

/** O dia em Brasília, como "2027-01-25": é a chave dos dias e das semanas da agenda. */
export function diaDe(quando: Date | string): string {
  return CHAVE_DO_DIA.format(new Date(quando));
}

/** Conta em dias de calendário, sem fuso no meio. */
export function somarDias(dia: string, dias: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export function segundaDe(dia: string): string {
  return somarDias(dia, -((new Date(`${dia}T12:00:00Z`).getUTCDay() + 6) % 7));
}

/** "2027-01-25" como "25/01". */
export function diaCurto(dia: string): string {
  return `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
}

export const DIAS_DA_SEMANA = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];

export const chaveDoEvento = (e: EventoDaAgenda) => `${e.evento_id ?? `${e.origem}-${e.destino?.id}`}`;

/** O evento passa por este dia? O período (Recesso) passa por todos os dele. */
export function passaPor(e: EventoDaAgenda, dia: string): boolean {
  const inicio = diaDe(e.inicio_em);
  return dia === inicio || (!!e.fim_em && dia > inicio && dia <= diaDe(e.fim_em));
}

export function horaDe(iso: string): string {
  return HORA.format(new Date(iso));
}

/** A semana, dia a dia, só com os dias que têm alguma coisa — e hoje, sempre. */
export function SemanaDaAgenda({ segunda, eventos, acoes }: { segunda: string; eventos: EventoDaAgenda[]; acoes?: (e: EventoDaAgenda) => React.ReactNode }) {
  const hoje = diaDe(new Date());
  return (
    <ol className="flex flex-col gap-3">
      {DIAS_DA_SEMANA.map((nome, i) => {
        const dia = somarDias(segunda, i);
        const doDia = eventos.filter((e) => passaPor(e, dia));
        const eHoje = dia === hoje;
        if (doDia.length === 0 && !eHoje) return null;
        return (
          <li key={dia} aria-current={eHoje ? "date" : undefined} className={`rounded-cartao border bg-papel shadow-suave ${eHoje ? "border-acento ring-1 ring-acento" : "border-borda/70"}`}>
            <h3 className="flex items-center gap-2 px-4 pt-3 text-[15px] font-semibold text-tinta">
              {nome} <span className="font-normal tabular-nums text-suave">{diaCurto(dia)}</span>
              {eHoje && <Etiqueta tom="info">Hoje</Etiqueta>}
            </h3>
            {doDia.length === 0 ? (
              <p className="px-4 pb-3 pt-1 text-[15px] text-suave">Nada marcado para hoje.</p>
            ) : (
              <ul className="divide-y divide-borda">
                {doDia.map((e) => (
                  <LinhaDoEvento key={chaveDoEvento(e)} evento={e} semDia acoes={acoes?.(e)} />
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Uma linha da agenda: quando, o quê, e o link para o conteúdo quando já saiu. */
export function LinhaDoEvento({ evento, semDia = false, acoes }: { evento: EventoDaAgenda; semDia?: boolean; acoes?: React.ReactNode }) {
  const inicio = new Date(evento.inicio_em);
  const periodo = evento.fim_em && diaDe(evento.fim_em) !== diaDe(inicio);
  const horas = evento.fim_em && !periodo ? `${HORA.format(inicio)} às ${horaDe(evento.fim_em)}` : HORA.format(inicio);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
      <span className="flex w-full shrink-0 gap-2 text-[13px] tabular-nums text-suave sm:block sm:w-28">
        {!semDia && <span className="block font-semibold capitalize text-tinta-2">{DIA.format(inicio)}</span>}
        {periodo ? `até ${DIA.format(new Date(evento.fim_em!))}` : horas}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-tinta">{evento.titulo}</span>
          {evento.categoria && <Etiqueta>{evento.categoria}</Etiqueta>}
        </span>
        {evento.descricao && <span className="block text-[13px] text-suave">{evento.descricao}</span>}
      </span>
      {evento.destino &&
        (evento.liberado ? (
          <BotaoLink tamanho="mini" variante="secundario" href={hrefDoDestino(evento.destino)}>
            {evento.destino.tipo === "SIMULADO" ? "Ver simulado" : evento.destino.tipo === "AULA_AO_VIVO" ? "Ver aula ao vivo" : "Estudar"}
          </BotaoLink>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-[13px] text-suave">
            <Lock aria-hidden="true" className="size-3.5" />
            Abre {diaDe(inicio) === diaDe(new Date()) ? "hoje" : DIA.format(inicio)} às {HORA.format(inicio)}
          </span>
        ))}
      {acoes}
    </li>
  );
}
