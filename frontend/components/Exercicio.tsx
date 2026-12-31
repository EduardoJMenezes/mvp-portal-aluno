"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { api, type Exercicio as Dados } from "@/lib/api";
import { anotarResposta, retorno } from "@/lib/feedback";
import { AVISO_DA_PREVIA, useNaPrevia, useUsuario } from "@/lib/sessao";
import { emOrdem, eSoma } from "@/lib/somatoria";
import { TextoFormatado } from "@/lib/texto";
import { todosJulgados } from "@/lib/verdadeiroFalso";
import { VideoSobDemanda } from "./Player";
import { ItensJulgados, ItensParaJulgar, JulgamentoCorrigido } from "./VerdadeiroFalso";
import { ItensCorrigidos, ItensMarcados, ItensParaMarcar } from "./Somatoria";
import { Aviso, Botao, Carregamento, Esqueleto, Etiqueta } from "./ui";

// A questão dentro da aula: o aluno marca, confirma e vê o gabarito na hora.
// Vale a primeira resposta, e quem segura isso é o backend — antes de responder,
// gabarito e resolução nem chegam ao navegador. Com gabarito no fim (as questões
// da apostila), a resposta fica registrada e a correção só chega depois da última.
// Na somatória, `marcada` e `gabarito` são somas ("11"), e quem desenha os itens é ./Somatoria.
// No verdadeiro ou falso são sequências ("FVVFF"), e os itens são de ./VerdadeiroFalso.

// A letra marcada e ainda não confirmada fica no navegador, por aluno e por questão:
// quem marca e vai para a próxima sem confirmar encontra a marcação ao voltar.
const chaveDoRascunho = (usuario: number, item: number) => `questao-marcada:${usuario}:${item}`;

function lerMarcada(chave: string): string {
  try {
    return localStorage.getItem(chave) ?? "";
  } catch {
    return "";
  }
}

function guardarMarcada(chave: string, letra: string) {
  try {
    if (letra) localStorage.setItem(chave, letra);
    else localStorage.removeItem(chave);
  } catch {
    // Sem armazenamento (aba anônima): a marcação vale só enquanto a questão está aberta.
  }
}

export function Exercicio({ item, aoResponder }: { item: number; aoResponder?: (correta: boolean | null, faltam: number | null) => void }) {
  const [dados, setDados] = useState<Dados | null>(null);
  const [marcada, setMarcada] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  // A resposta acabou de ser corrigida nesta tela: só aí a animação e o painel tocam (quem volta a
  // uma questão já respondida vê o resultado parado). `sequencia`: acertos seguidos nesta visita.
  const [agora, setAgora] = useState<{ sequencia: number } | null>(null);
  const previa = useNaPrevia();
  const chave = chaveDoRascunho(useUsuario().id, item);

  useEffect(() => {
    let vivo = true;
    setDados(null);
    setAgora(null);
    setMarcada("");
    setErro("");
    api.questaoDaAula(item).then(
      (d) => {
        if (!vivo) return;
        setDados(d);
        // Só volta a letra que a questão tem e enquanto ela não foi respondida.
        const guardada = d.respondida ? "" : lerMarcada(chave);
        if (d.respondida) guardarMarcada(chave, "");
        if (guardada && (d.verdadeiro_falso ? /^[VF.]+$/.test(guardada) : d.somatoria ? eSoma(guardada) : guardada in d.alternativas)) setMarcada(guardada);
      },
      (ex) => vivo && setErro(ex instanceof Error ? ex.message : "Não foi possível abrir a questão."),
    );
    return () => {
      vivo = false;
    };
  }, [item, chave]);

  function marcar(letra: string) {
    setMarcada(letra);
    guardarMarcada(chave, letra);
  }

  // No verdadeiro ou falso, só com todos os itens julgados.
  const pronta = dados?.verdadeiro_falso ? todosJulgados(marcada, Object.keys(dados.alternativas).length) : !!marcada;

  async function confirmar() {
    if (!pronta || enviando) return;
    setEnviando(true);
    setErro("");
    try {
      const corrigida = await api.responderNaAula(item, marcada);
      setDados(corrigida);
      guardarMarcada(chave, "");
      if (corrigida.correta !== null && corrigida.gabarito !== null) {
        const sequencia = anotarResposta(corrigida.correta);
        if (!corrigida.correta) retorno.erro();
        else if (MARCOS_DA_SEQUENCIA.has(sequencia)) retorno.marco();
        else retorno.acerto();
        setAgora({ sequencia });
      }
      aoResponder?.(corrigida.correta, corrigida.faltam);
    } catch (ex) {
      setErro(ex instanceof Error ? ex.message : "Não foi possível registrar a resposta.");
    } finally {
      setEnviando(false);
    }
  }

  if (!dados) {
    return erro ? <Aviso tom="erro">{erro}</Aviso> : <EsqueletoDaQuestao />;
  }

  // O professor abre a prévia com o gabarito, sem ter respondido.
  const corrigida = dados.gabarito !== null;
  // Respondeu, mas a correção espera as outras questões (gabarito no fim).
  const guardada = dados.respondida && !corrigida;

  return (
    <section aria-label={dados.nome} className="min-w-0 rounded-cartao border border-borda bg-papel p-5 sm:p-7">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-suave">{dados.somatoria ? "Questão de somatória" : dados.verdadeiro_falso ? "Verdadeiro ou falso" : "Questão"}</p>
        {dados.respondida && corrigida && (dados.correta ? <Etiqueta tom="sucesso">Você acertou</Etiqueta> : <Etiqueta tom="erro">Você errou</Etiqueta>)}
        {corrigida && !dados.respondida && <Etiqueta tom="info">Prévia do professor</Etiqueta>}
        {guardada && <Etiqueta tom="info">Resposta registrada</Etiqueta>}
      </div>

      <TextoFormatado texto={dados.enunciado} />

      {corrigida && dados.verdadeiro_falso ? (
        <JulgamentoCorrigido alternativas={dados.alternativas} gabarito={dados.gabarito ?? ""} marcada={dados.marcada} comentarios={dados.comentarios} />
      ) : corrigida && dados.somatoria ? (
        <ItensCorrigidos alternativas={dados.alternativas} gabarito={dados.gabarito ?? ""} marcada={dados.marcada} comentarios={dados.comentarios} />
      ) : corrigida ? (
        <ul className="mt-5 flex flex-col gap-2">
          {emOrdem(dados.alternativas).map(([letra, texto]) => {
            const gabarito = letra === dados.gabarito;
            const errada = letra === dados.marcada && !dados.correta;
            return (
              <li
                key={letra}
                className={`flex items-start gap-3 rounded-cartao border px-4 py-3 ${
                  gabarito ? "border-sucesso-borda bg-sucesso-fundo" : errada ? "border-erro-borda bg-erro-fundo" : "border-borda bg-papel"
                } ${agora && gabarito && dados.correta ? "alternativa-certa" : ""} ${agora && errada ? "alternativa-errada" : ""}`}
              >
                <span
                  aria-hidden="true"
                  className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-semibold ${
                    gabarito ? "border-sucesso bg-sucesso text-white" : errada ? "border-erro bg-erro text-white" : "border-borda-campo text-tinta-2"
                  }`}
                >
                  {gabarito ? (
                    agora ? (
                      <svg viewBox="0 0 24 24" className="check-desenha size-4" fill="none" stroke="currentColor" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
                        <path d="M5 12.5l4.5 4.5L19 7.5" />
                      </svg>
                    ) : (
                      "✓"
                    )
                  ) : errada ? (
                    "✗"
                  ) : (
                    letra
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <TextoFormatado texto={texto} compacto />
                  {(gabarito || letra === dados.marcada) && (
                    <p className={`mt-1 text-[13px] font-semibold ${gabarito ? "text-sucesso" : "text-erro"}`}>
                      {gabarito && letra === dados.marcada ? "Gabarito · sua resposta" : gabarito ? `Gabarito (${letra})` : `Sua resposta (${letra})`}
                    </p>
                  )}
                  {/* O comentário da que ele marcou e o da certa: é a devolutiva na hora do erro. */}
                  {(gabarito || letra === dados.marcada) && dados.comentarios?.[letra] && (
                    <div className="mt-1.5 border-t border-current/10 pt-1.5 text-tinta-2">
                      <TextoFormatado texto={dados.comentarios[letra]} compacto />
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : guardada ? (
        <>
          {dados.verdadeiro_falso ? (
            <ItensJulgados alternativas={dados.alternativas} sequencia={dados.marcada ?? ""} />
          ) : dados.somatoria ? (
            <ItensMarcados alternativas={dados.alternativas} soma={dados.marcada ?? ""} />
          ) : (
          <ul className="mt-5 flex flex-col gap-2">
            {emOrdem(dados.alternativas).map(([letra, texto]) => {
              const escolhida = letra === dados.marcada;
              return (
                <li key={letra} className={`flex items-start gap-3 rounded-cartao border px-4 py-3 ${escolhida ? "border-acento bg-lilas" : "border-borda bg-papel"}`}>
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-semibold ${
                      escolhida ? "border-acento bg-acento text-white" : "border-borda-campo text-tinta-2"
                    }`}
                  >
                    {letra}
                  </span>
                  <div className="min-w-0 flex-1">
                    <TextoFormatado texto={texto} compacto />
                    {escolhida && <p className="mt-1 text-[13px] font-semibold text-acento-forte">Sua resposta ({letra})</p>}
                  </div>
                </li>
              );
            })}
          </ul>
          )}
          <p className="mt-5 border-t border-borda pt-4 text-[13px] text-suave">
            {dados.faltam
              ? `A correção sai quando você responder todas as questões deste bloco: ${dados.faltam === 1 ? "falta 1" : `faltam ${dados.faltam}`}.`
              : "A correção sai quando você responder todas as questões deste bloco."}
          </p>
        </>
      ) : (
        <>
          {dados.verdadeiro_falso ? (
            <ItensParaJulgar nome={`exercicio-${dados.item_id}`} alternativas={dados.alternativas} sequencia={marcada} aoMudar={marcar} ocupado={enviando} />
          ) : dados.somatoria ? (
            <ItensParaMarcar nome={dados.nome} alternativas={dados.alternativas} soma={marcada} aoMudar={marcar} ocupado={enviando} />
          ) : (
          <fieldset className="mt-5 flex flex-col gap-2.5" disabled={enviando}>
            <legend className="sr-only">Alternativas de {dados.nome}</legend>
            {emOrdem(dados.alternativas).map(([letra, texto]) => {
              const escolhida = marcada === letra;
              return (
                <label
                  key={letra}
                  className={`flex cursor-pointer items-start gap-3 rounded-cartao border px-4 py-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-acento ${
                    escolhida ? "border-acento bg-lilas" : "border-borda bg-papel hover:border-suave"
                  }`}
                >
                  <input type="radio" name={`exercicio-${dados.item_id}`} value={letra} checked={escolhida} onChange={() => marcar(letra)} className="sr-only" />
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-semibold ${
                      escolhida ? "border-acento bg-acento text-white" : "border-borda-campo text-tinta-2"
                    }`}
                  >
                    {letra}
                  </span>
                  <span className="sr-only">Alternativa {letra}:</span>
                  <TextoFormatado texto={texto} compacto className="min-w-0 flex-1 pt-0.5" />
                </label>
              );
            })}
          </fieldset>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-borda pt-4">
            <Botao variante="primario" disabled={!pronta || previa} ocupado={enviando} onClick={() => confirmar()}>
              {enviando ? "Enviando…" : "Confirmar resposta"}
            </Botao>
            <p className="text-[13px] text-suave">
              {previa
                ? `${AVISO_DA_PREVIA} O aluno confirma e vê o gabarito e a resolução ${dados.gabarito_no_fim ? "depois de responder todas as questões deste bloco" : "na hora"}.`
                : dados.gabarito_no_fim
                  ? "Só vale a primeira resposta. A correção sai quando você responder todas as questões deste bloco."
                  : "Só vale a primeira resposta: depois de confirmar, não dá para trocar."}
            </p>
          </div>
        </>
      )}

      {erro && (
        <Aviso tom="erro" className="mt-4">
          {erro}
        </Aviso>
      )}

      {/* Logo abaixo das alternativas: é onde o olho está quando ele confirma. */}
      {agora && dados.respondida && corrigida && <PainelDaResposta correta={!!dados.correta} sequencia={agora.sequencia} />}

      {corrigida && (dados.resolucao_comentada || dados.resolucao) && (
        <div className="mt-6 flex flex-col gap-3 rounded-cartao bg-lilas p-4">
          <h3 className="text-sm font-semibold text-acento-forte">Resolução</h3>
          {dados.resolucao_comentada && <TextoFormatado texto={dados.resolucao_comentada} compacto />}
          {dados.resolucao && <VideoSobDemanda video={dados.resolucao} rotulo="Assistir resolução" />}
        </div>
      )}
    </section>
  );
}

/** Sequências que ganham o selo: a 3ª, a 5ª e a 10ª seguidas (as outras ganham só o número). */
const MARCOS_DA_SEQUENCIA = new Set([3, 5, 10]);
const CORES_DA_FAISCA = ["var(--color-atencao-vivo)", "var(--color-sucesso-vivo)", "var(--color-ceu)", "var(--color-violeta)"];

/**
 * O retorno da resposta, logo acima do enunciado. Acerto: verde, curto, com o número de seguidas a
 * partir da 2ª e o selo nas marcantes. Erro: sem vermelho gritando, aponta para a resolução, que é
 * onde o erro vira aprendizado.
 */
function PainelDaResposta({ correta, sequencia }: { correta: boolean; sequencia: number }) {
  const selo = correta && MARCOS_DA_SEQUENCIA.has(sequencia);
  return (
    <div role="status" className={`painel-sobe mt-4 flex items-center gap-3 rounded-cartao px-4 py-3 ${correta ? "bg-sucesso-fundo" : "bg-lilas"}`}>
      <div className="min-w-0 flex-1">
        <p className={`font-semibold ${correta ? "text-sucesso" : "text-acento-forte"}`}>
          {correta ? (sequencia >= 2 ? `Boa! ${sequencia} seguidas.` : "Boa, você acertou!") : "Não foi dessa vez."}
        </p>
        <p className="text-[14px] text-tinta-2">{correta ? "Confira a resolução para fixar o caminho." : "Leia a resolução abaixo: é errando e entendendo que fixa."}</p>
      </div>
      {selo && (
        <span className="relative shrink-0">
          <span className="selo-sequencia inline-flex items-center gap-1 rounded-full bg-atencao-vivo px-3 py-1 text-[13px] font-bold text-tinta shadow-suave">
            🔥 {sequencia} seguidas!
          </span>
          {Array.from({ length: 10 }, (_, i) => {
            const angulo = (i / 10) * Math.PI * 2;
            return (
              <span
                key={i}
                aria-hidden="true"
                className="faisca"
                style={{ background: CORES_DA_FAISCA[i % CORES_DA_FAISCA.length], "--dx": `${Math.cos(angulo) * 46}px`, "--dy": `${Math.sin(angulo) * 30}px` } as CSSProperties}
              />
            );
          })}
        </span>
      )}
    </div>
  );
}

/** A questão chegando: o enunciado e as alternativas. */
function EsqueletoDaQuestao() {
  return (
    <Carregamento rotulo="Carregando a questão" className="flex flex-col gap-5 rounded-cartao border border-borda bg-papel p-5">
      <div className="flex flex-col gap-2.5">
        <Esqueleto className="h-4 w-full" />
        <Esqueleto className="h-4 w-11/12" />
        <Esqueleto className="h-4 w-3/5" />
      </div>
      <div className="flex flex-col gap-2.5">
        {["w-2/5", "w-1/2", "w-1/3", "w-3/5"].map((largura, i) => (
          <div key={i} className="flex items-center gap-3 rounded-campo border border-borda/70 px-3.5 py-3">
            <Esqueleto className="size-6 shrink-0 rounded-full" />
            <Esqueleto className={`h-4 ${largura}`} />
          </div>
        ))}
      </div>
    </Carregamento>
  );
}
