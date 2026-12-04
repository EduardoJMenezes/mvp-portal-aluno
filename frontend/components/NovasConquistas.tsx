"use client";

import { X } from "lucide-react";
import { useState } from "react";
import { Estouro } from "./Comemoracao";
import { Medalha, MOLDURA } from "./Emblema";
import { BotaoIcone, BotaoLink, Cartao } from "./ui";
import { api, useDados } from "@/lib/api";

/**
 * Emblema novo, na home: o estouro de partículas e o cartão, uma vez. Fechar ou abrir as
 * conquistas marca como visto. Carrega à parte: a home não espera por ele.
 */
export function NovasConquistas() {
  const { dados } = useDados(() => api.conquistas().catch(() => null), []);
  const [fechado, setFechado] = useState(false);
  const novos = dados?.emblemas.filter((e) => e.novo) ?? [];
  if (fechado || !novos.length) return null;

  const fechar = async () => {
    setFechado(true);
    await api.conquistasVistas().catch(() => {});
  };
  const um = novos[0];

  return (
    <>
      <Estouro />
      <Cartao className="relative flex flex-col items-center gap-4 border-atencao-borda bg-atencao-fundo p-5 sm:flex-row" como="section">
        <div className="flex -space-x-3">
          {novos.slice(0, 4).map((e) => (
            <Medalha key={e.codigo} emblema={e} nivel={e.nivel} tamanho="grande" />
          ))}
        </div>
        <div className="min-w-0 flex-1 text-center sm:text-left">
          <p className="font-titulo text-xl font-bold text-tinta">
            {novos.length === 1 ? "Emblema novo!" : `${novos.length} emblemas novos!`}
          </p>
          <p className="text-[15px] text-tinta">
            {novos.length === 1
              ? `${um.nome}${MOLDURA[um.nivel].rotulo ? ` · ${MOLDURA[um.nivel].rotulo}` : ""}. ${um.descricao}`
              : novos.map((e) => e.nome).join(", ")}
          </p>
          <p className="mt-1 text-[13px] text-suave">Dá para expor até 3 emblemas na sua mesa da sala de estudo.</p>
        </div>
        <BotaoLink href="/conquistas/" variante="primario">
          Ver meus emblemas
        </BotaoLink>
        <BotaoIcone rotulo="Fechar" icone={X} onClick={fechar} className="absolute right-2 top-2" />
      </Cartao>
    </>
  );
}
