"use client";

import { Play } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Modal } from "@/components/Camadas";
import { Botao, Campo, Formulario } from "@/components/ui";
import { MapaDaSala } from "./Sala";
import { useSala } from "./useSala";

const DURACOES = [25, 50, 90];
const MINIMO = 10;
const MAXIMO = 180;
const TAMANHO_DO_OBJETIVO = 60;
const CHAVE_DO_ULTIMO = "sala-de-estudo:ultima-sessao";

/**
 * Entrar na sala, como no Thetawave: quanto tempo, qual o objetivo e onde sentar. Abre por cima da
 * tela em que ele está (o portal continua atrás), e serve também para "mais uma sessão".
 */
export function EntradaDaSala() {
  const s = useSala();
  const [minutos, setMinutos] = useState(25);
  const [outro, setOutro] = useState(false);
  const [objetivo, setObjetivo] = useState("");
  const [lugar, setLugar] = useState<number | null>(null);
  const [erro, setErro] = useState("");

  // Cada vez que abre: a última escolha de tempo e objetivo, e o lugar em que ele já está (ou o
  // primeiro livre).
  useEffect(() => {
    if (!s.entrando) return;
    setErro("");
    try {
      const ultimo = JSON.parse(localStorage.getItem(CHAVE_DO_ULTIMO) ?? "null") as { minutos: number; objetivo: string } | null;
      if (ultimo) {
        setMinutos(ultimo.minutos);
        setOutro(!DURACOES.includes(ultimo.minutos));
        setObjetivo(ultimo.objetivo);
      }
    } catch {
      /* sem última sessão */
    }
    const meu = s.sala?.voce.lugar ?? null;
    if (meu) {
      setLugar(meu);
    } else {
      const ocupados = new Set((s.sala?.presentes ?? []).map((p) => p.lugar));
      const livre = Array.from({ length: s.sala?.lugares ?? 24 }, (_, i) => i + 1).find((n) => !ocupados.has(n));
      setLugar(livre ?? null);
    }
    // Só ao abrir: a sala atualiza de 4 em 4 s e não pode desfazer a escolha dele.
  }, [s.entrando]);

  // Alguém sentou no lugar escolhido enquanto ele pensava.
  const tomado = lugar != null && (s.sala?.presentes ?? []).some((p) => p.lugar === lugar && !p.voce);
  const minutosValidos = Number.isInteger(minutos) && minutos >= MINIMO && minutos <= MAXIMO;
  const pronto = minutosValidos && objetivo.trim().length > 0 && lugar != null && !tomado;

  async function comecar(e: FormEvent) {
    e.preventDefault();
    if (!pronto || lugar == null) return;
    setErro("");
    try {
      await s.comecar({ minutos, objetivo: objetivo.trim(), lugar });
      localStorage.setItem(CHAVE_DO_ULTIMO, JSON.stringify({ minutos, objetivo: objetivo.trim() }));
    } catch (ex) {
      setErro(ex instanceof Error ? ex.message : "Não foi possível começar a sessão.");
    }
  }

  return (
    <Modal
      aberto={s.entrando}
      aoFechar={s.fecharEntrada}
      titulo={s.naSala ? "Mais uma sessão" : "Entrar na sala de estudo"}
      legenda="Diga quanto tempo e o que vai estudar. O objetivo aparece num balão em cima do seu avatar."
      tamanho="grande"
      rodape={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {erro && <p role="alert" className="mr-auto text-[14px] text-erro">{erro}</p>}
          <Botao onClick={s.fecharEntrada}>Cancelar</Botao>
          <Botao type="submit" form="entrada-da-sala" variante="primario" disabled={!pronto}>
            <Play className="size-4" aria-hidden="true" /> Começar {minutosValidos ? `${minutos} min` : "a sessão"}
          </Botao>
        </div>
      }
    >
      <Formulario id="entrada-da-sala" onSubmit={comecar} className="flex flex-col gap-5">
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-[15px] font-semibold text-tinta">Quanto tempo?</legend>
          <div className="flex flex-wrap gap-2">
            {DURACOES.map((d) => (
              <Botao
                key={d}
                variante={!outro && minutos === d ? "primario" : "neutro"}
                aria-pressed={!outro && minutos === d}
                onClick={() => {
                  setOutro(false);
                  setMinutos(d);
                }}
              >
                {d} min
              </Botao>
            ))}
            <Botao variante={outro ? "primario" : "neutro"} aria-pressed={outro} onClick={() => setOutro(true)}>
              Outro
            </Botao>
          </div>
          {outro && (
            <label className="flex items-center gap-2 text-[14px] text-tinta-2">
              <input
                type="number"
                inputMode="numeric"
                min={MINIMO}
                max={MAXIMO}
                value={Number.isNaN(minutos) ? "" : minutos}
                onChange={(e) => setMinutos(e.target.valueAsNumber)}
                className="campo w-24 tabular-nums"
                aria-label="Minutos"
              />
              minutos (de {MINIMO} a {MAXIMO})
            </label>
          )}
        </fieldset>

        <Campo rotulo="Objetivo da sessão" dica={`O curso todo vê. ${objetivo.length}/${TAMANHO_DO_OBJETIVO}`}>
          {(id) => (
            <input
              id={id}
              value={objetivo}
              maxLength={TAMANHO_DO_OBJETIVO}
              onChange={(e) => setObjetivo(e.target.value)}
              placeholder="Estudar estequiometria"
              className="campo"
              autoComplete="off"
            />
          )}
        </Campo>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-[15px] font-semibold text-tinta">Onde você vai sentar?</legend>
          <MapaDaSala sala={s.sala} escolhendo escolhido={tomado ? null : lugar} aoEscolher={setLugar} />
          {tomado && <p role="alert" className="text-[13px] text-erro">Alguém acabou de sentar no lugar {lugar}. Escolha outro.</p>}
        </fieldset>

      </Formulario>
    </Modal>
  );
}
