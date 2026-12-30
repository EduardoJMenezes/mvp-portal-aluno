"use client";

import { Check, CircleCheck } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { AulasTerminadas, CapituloConcluido, QuestoesTerminadas } from "@/components/Comemoracao";
import { Exercicio } from "@/components/Exercicio";
import { Player } from "@/components/Player";
import { LinkDoPdf } from "@/components/Pdf";
import { Aviso, Botao, BotaoLink, Estado, Pagina, Progresso, botao } from "@/components/ui";
import { abrirEmNovaAba, api, useDados, type AulaNoCurso, type ConteudoDaTurma, type ItemCurso } from "@/lib/api";
import { enderecoDaAnalise, enderecoDaSecao, enderecoDoCapitulo } from "@/lib/curso";
import { duracao, emBrasilia } from "@/lib/formato";
import { retorno } from "@/lib/feedback";
import { AVISO_DA_PREVIA, useNaPrevia, useUsuario } from "@/lib/sessao";

export default function PaginaDaAula() {
  return (
    <Suspense>
      <Aula />
    </Suspense>
  );
}

function Aula() {
  // Relido a cada minuto: a aula ao vivo do capítulo muda de estado sem recarregar.
  const conteudo = useDados(() => api.conteudo(), [], 60);
  return (
    <Estado {...conteudo} linhas={4}>
      {(turmas) => <Modulo turmas={turmas} recarregar={conteudo.recarregar} />}
    </Estado>
  );
}

function Modulo({ turmas, recarregar }: { turmas: ConteudoDaTurma[]; recarregar: () => Promise<unknown> }) {
  const router = useRouter();
  const parametros = useSearchParams();
  const moduloId = Number(parametros.get("modulo"));
  const itemId = Number(parametros.get("item"));
  const secaoId = Number(parametros.get("secao"));

  const modulo = useMemo(() => turmas.flatMap((t) => t.modulos).find((m) => m.id === moduloId), [turmas, moduloId]);
  // A seção aberta: a pedida, a da aula pedida (links de fora só dizem a aula) ou a única do capítulo.
  const secao = useMemo(
    () =>
      modulo?.submodulos.find((s) => s.id === secaoId) ??
      modulo?.submodulos.find((s) => s.itens.some((i) => i.id === itemId)) ??
      (modulo?.submodulos.length === 1 ? modulo.submodulos[0] : undefined),
    [modulo, secaoId, itemId],
  );
  // A lista e o Anterior/Próximo ficam na seção; o "capítulo concluído" olha o capítulo inteiro.
  const itens = useMemo(() => secao?.itens ?? [], [secao]);
  const doCapitulo = useMemo(() => modulo?.submodulos.flatMap((s) => s.itens) ?? [], [modulo]);
  const variasSecoes = (modulo?.submodulos.length ?? 0) > 1;
  // A resposta dada agora: a lista marca a questão sem esperar a árvore do curso ser relida.
  // null: respondida, com a correção guardada até a última do bloco (gabarito no fim).
  const [feitasAgora, setFeitasAgora] = useState<Record<number, boolean | null>>({});
  // O mesmo para a aula assistida: o que mudou nesta visita vale por cima do que a árvore trouxe.
  const [concluidosAgora, setConcluidosAgora] = useState<Record<number, boolean>>({});
  const [erroAoMarcar, setErroAoMarcar] = useState("");
  // A correção das questões da seção acabou de sair (gabarito no fim): o parabéns com a análise.
  const [terminou, setTerminou] = useState(false);
  // A aula (vídeo) que o aluno acabou de terminar nesta visita: o carimbo.
  const [fimDaAula, setFimDaAula] = useState<number | null>(null);
  // Respondeu algo nesta visita: quem acabou de terminar vê o parabéns antes de ir para a análise.
  const respondeuAgora = useRef(false);
  // Só o aluno tem progresso: o professor abre esta tela para conferir, e nada é gravado.
  const acompanha = useUsuario().papel === "ALUNO";

  // Seção só de questões, todas respondidas e corrigidas: a fase de responder acabou, e a seção
  // passa a ser a análise. Quem chega aqui (pelo curso, pela agenda, por um link) vai direto para ela.
  const terminada =
    acompanha && !!secao && secao.itens.length > 0 && secao.itens.every((i) => i.questao?.respondida && i.questao.correta != null);

  // No celular a lista fica embaixo da aula: quem escolhe outra, ou toca em Próximo, é levado ao
  // começo dela. Sem isso a questão abria no meio das alternativas, com o enunciado fora da tela.
  const conteudo = useRef<HTMLDivElement>(null);
  const itemNaTela = useRef(itemId);
  useEffect(() => {
    if (itemNaTela.current === itemId) return;
    itemNaTela.current = itemId;
    if (window.matchMedia("(max-width: 1023px)").matches) conteudo.current?.scrollIntoView({ block: "start" });
  }, [itemId]);

  // Capítulo de várias seções sem nenhuma escolhida: quem escolhe é a tela do capítulo.
  useEffect(() => {
    if (modulo && !secao && variasSecoes) router.replace(enderecoDoCapitulo(modulo.id));
    else if (modulo && secao && terminada && !respondeuAgora.current) router.replace(enderecoDaAnalise(modulo.id, secao.id));
  }, [modulo, secao, variasSecoes, terminada, router]);

  if (!modulo) {
    return (
      <Pagina titulo="Módulo não encontrado" voltar={{ href: "/curso/", rotulo: "Meu curso" }}>
        <Aviso tom="atencao">Este módulo não está publicado para a sua turma.</Aviso>
      </Pagina>
    );
  }

  const indice = Math.max(0, itens.findIndex((i) => i.id === itemId));
  const atual = itens[indice];
  const concluido = (item: ItemCurso) => (item.questao ? item.id in feitasAgora || !!item.questao.respondida : (concluidosAgora[item.id] ?? !!item.concluido));
  const feitos = doCapitulo.filter(concluido).length;
  const feitosNaSecao = itens.filter(concluido).length;
  // As questões da seção, todas respondidas e já corrigidas: a análise delas está pronta.
  const deQuestao = itens.filter((i) => i.questao);
  const corrigida =
    deQuestao.length > 0 &&
    deQuestao.every((i) => {
      const agora = i.id in feitasAgora ? feitasAgora[i.id] : i.questao?.respondida ? (i.questao.correta ?? null) : undefined;
      return agora === true || agora === false;
    });
  // As aulas (vídeo e PDF) do capítulo e as questões que faltam: ver a última aula chama para elas.
  const aulas = doCapitulo.filter((i) => !i.questao);
  const aulasFeitas = aulas.filter(concluido).length;
  const questoesQueFaltam = doCapitulo.filter((i) => i.questao && !concluido(i)).length;
  const primeiraQuestao = modulo.submodulos
    .flatMap((sub) => sub.itens.filter((i) => i.questao && !concluido(i)).map((i) => enderecoDaSecao(modulo.id, sub.id, i.id)))
    .at(0);
  const anotar = (item: number, valor: boolean) => setConcluidosAgora((c) => (c[item] === valor ? c : { ...c, [item]: valor }));

  async function marcar(item: ItemCurso, valor: boolean) {
    setErroAoMarcar("");
    anotar(item.id, valor);
    try {
      anotar(item.id, (await api.marcarConcluido(item.id, valor)).concluido);
    } catch (ex) {
      anotar(item.id, !valor);
      setErroAoMarcar(ex instanceof Error ? ex.message : "Não foi possível salvar.");
    }
  }
  if ((variasSecoes && !secao) || (terminada && !respondeuAgora.current)) return null;
  const ir = (novo: number) => router.push(secao ? enderecoDaSecao(modulo.id, secao.id, itens[novo].id) : `/curso/aula/?modulo=${modulo.id}&item=${itens[novo].id}`, { scroll: false });

  // Para onde ir depois de terminar: o capítulo seguinte da turma que ainda tem o que fazer.
  const daTurma = turmas.find((t) => t.modulos.some((m) => m.id === modulo.id))?.modulos ?? [];
  const posicao = daTurma.findIndex((m) => m.id === modulo.id);
  const seguinte = [...daTurma.slice(posicao + 1), ...daTurma.slice(0, posicao)].find((m) => m.submodulos.some((s) => s.itens.some((i) => !i.concluido)));

  return (
    <Pagina
      titulo={modulo.nome}
      legenda={variasSecoes && secao ? `${secao.nome} · ${modulo.turma}` : modulo.turma}
      voltar={variasSecoes ? { href: enderecoDoCapitulo(modulo.id), rotulo: "Capítulo" } : { href: "/curso/", rotulo: "Meu curso" }}
    >
      {acompanha && (
        <CapituloConcluido
          modulo={modulo}
          feitos={feitos}
          total={doCapitulo.length}
          proximo={seguinte && { nome: seguinte.nome, href: enderecoDoCapitulo(seguinte.id) }}
        />
      )}
      {acompanha && (
        <AulasTerminadas
          modulo={modulo}
          feitas={aulasFeitas}
          total={aulas.length}
          questoes={primeiraQuestao ? { faltam: questoesQueFaltam, href: primeiraQuestao } : null}
        />
      )}
      {acompanha && terminou && secao && (
        <QuestoesTerminadas
          total={itens.filter((i) => i.questao).length}
          analise={enderecoDaAnalise(modulo.id, secao.id)}
          aoFechar={() => setTerminou(false)}
        />
      )}
      {acompanha && secao && corrigida && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-cartao border border-sucesso-borda bg-sucesso-fundo px-4 py-3">
          <p className="text-[15px] font-medium text-sucesso">Você terminou as questões deste bloco.</p>
          <BotaoLink tamanho="pequeno" variante="primario" href={enderecoDaAnalise(modulo.id, secao.id)}>Ver minha análise</BotaoLink>
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div ref={conteudo} className="flex min-w-0 scroll-mt-20 flex-col gap-3">
          {!atual ? (
            <Aviso tom="info" titulo="Ainda sem aula neste capítulo">
              As aulas ao vivo dele estão na lista. Depois de cada uma, a gravação aparece aqui.
            </Aviso>
          ) : atual.questao ? (
            <Exercicio
              item={atual.id}
              aoResponder={(correta, faltam) => {
                respondeuAgora.current = true;
                if (faltam === 0) {
                  // A última do bloco soltou a correção de todas: a árvore relida traz cada acerto.
                  void recarregar().then(() => setFeitasAgora({}));
                  setTerminou(true);
                }
                setFeitasAgora((f) => ({ ...f, [atual.id]: correta }));
              }}
            />
          ) : atual.video ? (
            <VideoDaAula
              key={atual.id}
              item={atual}
              acompanha={acompanha}
              aoMudar={(valor) => {
                // Virou concluída agora (o vídeo chegou ao fim): é um marco.
                if (valor && !concluido(atual)) {
                  retorno.marco();
                  setFimDaAula(atual.id);
                }
                anotar(atual.id, valor);
              }}
            />
          ) : atual.material ? (
            <Aviso tom="info" titulo="Esta aula é um PDF">
              Abra no leitor: dá para riscar por cima, e o que você marcar fica salvo.
              <div className="mt-3">
                {/* Abrir o PDF já conta como visto; o aluno desmarca se quiser voltar depois. */}
                <Link
                  href={`/materiais/ler/?id=${atual.material.material_id}`}
                  onClick={() => {
                    if (acompanha && !concluido(atual)) void marcar(atual, true);
                  }}
                  className={botao("primario")}
                >
                  Abrir o PDF
                </Link>
              </div>
            </Aviso>
          ) : (
            <Aviso tom="atencao">Este item está sem vídeo.</Aviso>
          )}
          {atual && <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-xl font-semibold text-tinta">{atual?.nome}</h2>
              {atual?.video && !atual.video.bloqueado && atual.video.duracao_segundos ? (
                <p className="text-sm text-suave">{duracao(atual.video.duracao_segundos)}</p>
              ) : null}
              {atual.video && atual.material && <LinkDoPdf material={atual.material} className="mt-1" />}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {acompanha && !atual.questao && !(atual.video?.bloqueado) && (
                <Botao
                  variante={concluido(atual) ? "secundario" : "neutro"}
                  aria-pressed={concluido(atual)}
                  onClick={() => {
                    // Marcar na mão também é terminar a aula: o mesmo carimbo.
                    if (atual.video && !concluido(atual)) {
                      retorno.marco();
                      setFimDaAula(atual.id);
                    } else if (fimDaAula === atual.id) setFimDaAula(null);
                    return marcar(atual, !concluido(atual));
                  }}
                  title={concluido(atual) ? "Clique para desmarcar" : undefined}
                >
                  {concluido(atual) && (
                    <span className={`inline-flex rounded-full ${concluidosAgora[atual.id] ? "selo-pulsa" : ""}`}>
                      <CircleCheck aria-hidden="true" className="size-[18px] text-sucesso-vivo" strokeWidth={2.4} />
                    </span>
                  )}
                  {concluido(atual) ? (atual.video ? "Assistida" : "Lido") : atual.video ? "Marcar como assistida" : "Marcar como lido"}
                </Botao>
              )}
              <Botao disabled={indice === 0} onClick={() => ir(indice - 1)}>Anterior</Botao>
              <Botao variante="primario" disabled={indice >= itens.length - 1} onClick={() => ir(indice + 1)}>Próximo</Botao>
            </div>
          </div>}
          {acompanha && atual && fimDaAula === atual.id && aulasFeitas < aulas.length && (
            <div role="status" className="entra-de-baixo flex flex-wrap items-center gap-x-2 gap-y-1 rounded-cartao border border-sucesso-borda bg-sucesso-fundo px-4 py-3">
              <p className="flex items-center gap-2 font-semibold text-sucesso">
                <span className="selo-pulsa inline-flex rounded-full">
                  <CircleCheck aria-hidden="true" className="size-5 text-sucesso-vivo" strokeWidth={2.4} />
                </span>
                Aula concluída!
              </p>
              <p className="text-[15px] text-tinta-2">
                {aulas.length - aulasFeitas === 1 ? "Falta 1 aula" : `Faltam ${aulas.length - aulasFeitas} aulas`} para fechar o capítulo
                {questoesQueFaltam ? " e partir para as questões." : "."}
              </p>
            </div>
          )}
          {erroAoMarcar && <Aviso tom="erro">{erroAoMarcar}</Aviso>}
        </div>

        <aside aria-label="Aulas do módulo" className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto">
          {acompanha && itens.length > 0 && (
            <div className="rounded-cartao border border-borda bg-papel px-4 py-3">
              <p className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-semibold text-tinta">{feitosNaSecao === itens.length ? (variasSecoes ? "Seção concluída" : "Capítulo concluído") : "Seu progresso"}</span>
                <span className="tabular-nums text-suave">{feitosNaSecao} de {itens.length}</span>
              </p>
              <Progresso feitos={feitosNaSecao} total={itens.length} rotulo={variasSecoes ? "Progresso nesta seção" : "Progresso neste capítulo"} className="mt-2" />
            </div>
          )}
          {(secao ? [secao] : modulo.submodulos).map((sub) => (
            <details key={sub.id} open className="rounded-cartao border border-borda bg-papel">
              <summary className="flex cursor-pointer items-center justify-between px-4 py-3 font-semibold text-tinta">
                {sub.nome}
                <span className="text-sm font-normal tabular-nums text-suave">
                  {acompanha && sub.itens.length > 0 ? `${sub.itens.filter(concluido).length}/${sub.itens.length}` : sub.itens.length}
                </span>
              </summary>
              <ol className="border-t border-borda py-1">
                {sub.itens.map((item) => {
                  const selecionado = item.id === atual?.id;
                  const bloqueado = item.questao ? false : item.video ? item.video.bloqueado : !item.material;
                  // undefined: ainda não respondeu; null: respondeu, e a correção espera a última do bloco.
                  const acertou = !item.questao ? undefined : item.id in feitasAgora ? feitasAgora[item.id] : item.questao.respondida ? (item.questao.correta ?? null) : undefined;
                  return (
                    <li key={item.id}>
                      <Link
                        href={enderecoDaSecao(modulo.id, sub.id, item.id)}
                        scroll={false}
                        aria-current={selecionado ? "true" : undefined}
                        className={`flex items-center gap-2 px-4 py-2 text-[15px] ${selecionado ? "bg-lilas font-semibold text-acento-forte" : "text-tinta hover:bg-canvas"}`}
                      >
                        <span aria-hidden="true" className="flex w-4 shrink-0 justify-center text-xs text-suave">
                          {bloqueado ? (
                            <svg width="12" height="12" viewBox="0 0 24 24"><path d="M7 10V7a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /><rect x="4.5" y="10" width="15" height="11" rx="2.5" fill="currentColor" /></svg>
                          ) : acertou === null ? (
                            <span className="text-[13px] font-bold text-acento">•</span>
                          ) : acertou !== undefined ? (
                            <span className={`font-bold ${acertou ? "text-sucesso" : "text-erro"}`}>{acertou ? "✓" : "✗"}</span>
                          ) : !item.questao && concluido(item) ? (
                            <Check className="size-4 text-sucesso-vivo" strokeWidth={3} />
                          ) : selecionado ? (
                            "▶"
                          ) : item.questao ? (
                            <span className="text-[11px] font-bold">?</span>
                          ) : !item.video ? (
                            <span className="text-[10px] font-bold">PDF</span>
                          ) : null}
                        </span>
                        <span className="truncate">{item.nome}</span>
                        {bloqueado && <span className="sr-only">(bloqueado)</span>}
                        {!item.questao && concluido(item) && <span className="sr-only">({item.video ? "assistida" : "lido"})</span>}
                        {item.questao && <span className="sr-only">{acertou === undefined ? "(questão para responder)" : acertou === null ? "(questão respondida: a correção sai no fim do bloco)" : acertou ? "(questão: você acertou)" : "(questão: você errou)"}</span>}
                      </Link>
                    </li>
                  );
                })}
                {sub.aulas?.map((aula) => <AulaAoVivo key={`aula-${aula.aula_id}`} aula={aula} />)}
              </ol>
            </details>
          ))}
        </aside>
      </div>
    </Pagina>
  );
}

/**
 * O vídeo da aula, que continua de onde o aluno parou e conta ao backend até onde ele foi. Quem usa
 * dá uma `key` por aula: cada aula tem o seu player e o seu ponto de retomada.
 */
function VideoDaAula({ item, acompanha, aoMudar }: { item: ItemCurso; acompanha: boolean; aoMudar: (concluido: boolean) => void }) {
  const video = item.video!;
  const registra = acompanha && !video.bloqueado && !!video.embed_url;
  // Sem o ponto de retomada o vídeo abre do começo: não é motivo para não tocar.
  const parou = useDados(() => (registra ? api.progressoDoItem(item.id).catch(() => null) : Promise.resolve(null)), [item.id, registra]);

  if (!registra) return <Player video={video} />;
  if (parou.carregando) return <div aria-busy="true" aria-label="Carregando o vídeo" className="esqueleto aspect-video w-full rounded-cartao" />;

  const total = video.duracao_segundos ?? 0;
  const p = parou.dados;
  // Quem já terminou, ou parou nos últimos instantes, recomeça do início.
  const inicio = p && !p.concluido && p.posicao_segundos >= 10 && (!total || p.posicao_segundos < total * 0.95) ? p.posicao_segundos : 0;
  return (
    <Player
      video={video}
      inicio={inicio}
      aoAssistir={(posicao, duracaoDoVideo) => void api.registrarProgresso(item.id, posicao, duracaoDoVideo).then((r) => aoMudar(r.concluido), () => {})}
    />
  );
}

/** A aula ao vivo no capítulo, até a gravação chegar e tomar o lugar dela. */
function AulaAoVivo({ aula }: { aula: AulaNoCurso }) {
  const [erro, setErro] = useState("");
  const [abrindo, setAbrindo] = useState(false);
  const salaAberta = aula.estado === "ABERTA" || aula.estado === "AGUARDANDO";
  const previa = useNaPrevia();

  const entrar = async () => {
    setErro("");
    setAbrindo(true);
    try {
      await abrirEmNovaAba(() => api.entrarNaAula(aula.aula_id));
    } catch (ex) {
      setErro(ex instanceof Error ? ex.message : "Não foi possível entrar na aula.");
    } finally {
      setAbrindo(false);
    }
  };

  return (
    <li className="flex flex-col gap-1.5 px-4 py-2 text-[15px]">
      <span className="flex items-center gap-2">
        <span aria-hidden="true" className="flex w-4 shrink-0 justify-center">
          {aula.estado === "ENCERRADA" ? (
            <span className="size-3 rounded-full border-2 border-borda border-t-acento motion-safe:animate-spin" />
          ) : aula.estado === "ABERTA" ? (
            <span className="relative flex size-2.5">
              <span className="absolute inline-flex size-full rounded-full bg-erro opacity-75 motion-safe:animate-ping" />
              <span className="relative inline-flex size-2.5 rounded-full bg-erro" />
            </span>
          ) : (
            <span className={`size-2.5 rounded-full ${aula.estado === "AGUARDANDO" ? "bg-atencao" : "bg-apagado"}`} />
          )}
        </span>
        <span className="truncate text-tinta">{aula.titulo}</span>
      </span>
      <span className="pl-6 text-[13px] text-suave">
        {aula.estado === "AGENDADA" && `Ao vivo em ${emBrasilia(aula.inicio_em)}`}
        {aula.estado === "AGUARDANDO" && "A sala abriu; a aula já vai começar"}
        {aula.estado === "ABERTA" && "Ao vivo agora"}
        {aula.estado === "ENCERRADA" && "Gravação processando: aparece aqui em breve"}
      </span>
      {aula.material && <LinkDoPdf material={aula.material} className="ml-6" />}
      {salaAberta && (
        <Botao tamanho="pequeno" variante="primario" className="ml-6 w-fit" ocupado={abrindo} disabled={previa} onClick={() => entrar()}>
          {abrindo ? "Abrindo…" : "Entrar na aula"}
        </Botao>
      )}
      {salaAberta && previa && <p className="pl-6 text-[13px] text-suave">{AVISO_DA_PREVIA} O aluno entra na sala por aqui.</p>}
      {erro && <p role="alert" className="pl-6 text-[13px] text-erro">{erro}</p>}
    </li>
  );
}
