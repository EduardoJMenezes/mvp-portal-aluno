"use client";

import { LogOut, Shirt } from "lucide-react";
import { useEffect } from "react";
import { Chat, QuadroDaSala } from "@/components/sala/Sala";
import { useSala } from "@/components/sala/useSala";
import { Aviso, Botao, BotaoLink, Cartao, Pagina } from "@/components/ui";

/** A sala de estudo em tela cheia: as mesas grandes e o chat ao lado. */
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
      legenda="Estude junto com o curso todo. Daqui você abre a aula, o capítulo ou o PDF e continua na sala: ela vai junto, no canto da tela."
    >
      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex flex-col gap-3">
          <QuadroDaSala sala={s.sala} />
          <div className="flex flex-wrap gap-2">
            {s.podeSentar && !s.naSala && (
              <Botao variante="primario" onClick={s.entrar}>
                Entrar na sala
              </Botao>
            )}
            {s.podeSentar && (
              <BotaoLink href="/conquistas/" variante="secundario">
                <Shirt className="size-4" aria-hidden="true" /> Trocar meu boneco
              </BotaoLink>
            )}
            {s.naSala && (
              <Botao variante="neutro" onClick={s.sair}>
                <LogOut className="size-4" aria-hidden="true" /> Sair da sala
              </Botao>
            )}
          </div>
        </div>
        <Cartao className="flex flex-col gap-3 p-4">
          <h2 className="font-titulo text-lg font-bold text-tinta">Conversa</h2>
          {s.sala?.voce.equipe && <p className="text-[13px] text-suave">Você é da equipe: passe o mouse numa mensagem para remover, devolver ou silenciar. As denúncias ficam em Turmas › Sala de estudo.</p>}
          <Chat sala={s.sala} aoMudar={s.atualizar} alturaMaxima="min(60vh, 34rem)" />
          {s.erro && <p role="alert" className="text-[13px] text-erro">{s.erro}</p>}
        </Cartao>
      </div>
    </Pagina>
  );
}
