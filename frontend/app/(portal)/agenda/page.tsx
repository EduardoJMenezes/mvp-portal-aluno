"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Suspense, useState } from "react";
import { diaCurto, diaDe, segundaDe, SemanaDaAgenda, somarDias } from "@/components/Agenda";
import { useCategoria } from "@/components/Categoria";
import { BotaoIcone, Estado, Pagina, Vazio } from "@/components/ui";
import { api, casaCategoria, useDados } from "@/lib/api";

export default function PaginaDaAgenda() {
  return (
    <Suspense>
      <Agenda />
    </Suspense>
  );
}

/** A semana do aluno: abre na atual, a seta só volta. O que vem depois dela não aparece. */
function Agenda() {
  const categoria = useCategoria();
  const lista = useDados(() => api.agenda(), [], 60);
  const atual = segundaDe(diaDe(new Date()));
  const [segunda, setSegunda] = useState(atual);

  return (
    <Pagina titulo={categoria ?? "Agenda"} legenda="As aulas da sua turma nesta semana. Clique numa que já aconteceu para estudar.">
      <Estado {...lista} linhas={4} forma="lista">
        {(eventos) => {
          const daqui = eventos.filter((e) => casaCategoria(categoria, e.categoria));
          const daSemana = daqui.filter((e) => diaDe(e.inicio_em) <= somarDias(segunda, 6) && diaDe(e.fim_em ?? e.inicio_em) >= segunda);
          const temAntes = daqui.some((e) => diaDe(e.inicio_em) < segunda);
          return (
            <>
              <div className="flex items-center justify-between gap-2">
                <BotaoIcone rotulo="Semana anterior" icone={ChevronLeft} disabled={!temAntes} onClick={() => setSegunda(somarDias(segunda, -7))} />
                <h2 aria-live="polite" className="text-center text-[17px] font-bold text-tinta">
                  {segunda === atual ? "Esta semana" : "Semana"}{" "}
                  <span className="font-normal tabular-nums text-suave">{diaCurto(segunda)} a {diaCurto(somarDias(segunda, 6))}</span>
                </h2>
                <BotaoIcone rotulo="Próxima semana" icone={ChevronRight} disabled={segunda >= atual} onClick={() => setSegunda(somarDias(segunda, 7))} />
              </div>
              {daSemana.length === 0 && segunda !== atual ? (
                <Vazio titulo="Nada nesta semana" />
              ) : daSemana.length === 0 ? (
                <Vazio titulo="Nada marcado para esta semana">Quando houver aula, simulado ou aviso para a sua turma, aparece aqui.</Vazio>
              ) : (
                <SemanaDaAgenda segunda={segunda} eventos={daSemana} />
              )}
            </>
          );
        }}
      </Estado>
    </Pagina>
  );
}
