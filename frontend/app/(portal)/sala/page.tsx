"use client";

import { LogOut, Shirt } from "lucide-react";
import { useEffect } from "react";
import { AbasDaSala } from "@/components/sala/Doca";
import { Cronometro } from "@/components/sala/Cronometro";
import { MapaDaSala } from "@/components/sala/Sala";
import { useSala } from "@/components/sala/useSala";
import { Aviso, Botao, BotaoLink, Cartao, Pagina } from "@/components/ui";

/** A sala de estudo em tela cheia: o mapa com os lugares, o cronômetro e as abas ao lado. */
export default function SalaDeEstudo() {
  const s = useSala();
  const { setNaPagina } = s;
  useEffect(() => {
    setNaPagina(true);
    return () => setNaPagina(false);
  }, [setNaPagina]);

  if (!s.disponivel)
    return (
      <Pagina titulo="Sala de estudo">
        <Aviso tom="info">A sala de estudo é dos alunos matriculados numa turma.</Aviso>
      </Pagina>
    );

  return (
    <Pagina
      titulo="Sala de estudo"
      legenda="Estude junto com o curso todo. Daqui você abre a aula, o capítulo ou o PDF e continua na sala: ela vai junto, no canto da tela, e o relógio da sessão continua."
    >
      {/* No celular: o cronômetro, a sala e as abas, nessa ordem; no computador, a sala à esquerda
          e o cronômetro em cima das abas. */}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="empty:hidden lg:hidden">
          <Cronometro />
        </div>
        <div className="flex flex-col gap-3">
          <MapaDaSala sala={s.sala} />
          <div className="flex flex-wrap gap-2">
            {s.podeSentar && !s.naSala && (
              <Botao variante="primario" onClick={s.abrirEntrada}>
                Entrar na sala
              </Botao>
            )}
            {s.podeSentar && (
              <BotaoLink href="/conquistas/" variante="secundario">
                <Shirt className="size-4" aria-hidden="true" /> Trocar meu avatar
              </BotaoLink>
            )}
            {s.naSala && (
              <Botao variante="neutro" onClick={s.sair}>
                <LogOut className="size-4" aria-hidden="true" /> Sair da sala
              </Botao>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-3">
          <div className="hidden empty:hidden lg:block">
            <Cronometro />
          </div>
          <Cartao className="flex flex-col gap-3 p-4">
            {s.sala?.voce.equipe && <p className="text-[13px] text-suave">Você é da equipe: passe o mouse numa mensagem para remover, devolver ou silenciar. As denúncias ficam em Turmas › Sala de estudo.</p>}
            <AbasDaSala alturaDoChat="min(50vh, 30rem)" />
            {s.erro && <p role="alert" className="text-[13px] text-erro">{s.erro}</p>}
          </Cartao>
        </div>
      </div>
    </Pagina>
  );
}
