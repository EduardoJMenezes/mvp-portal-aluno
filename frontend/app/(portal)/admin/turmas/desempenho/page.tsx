"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { PorAssunto, ResumoDaDevolutiva } from "@/components/Devolutiva";
import { Aviso, BotaoLink, Cartao, Estado, Etiqueta, LinkDeTitulo, LinkNoTexto, Pagina, Progresso, TituloDeSecao, Vazio } from "@/components/ui";
import { api, useDados, type QuestaoDaAulaNaTurma } from "@/lib/api";
import { emBrasilia, haQuantoTempo, plural, porcento } from "@/lib/formato";
import { LETRAS } from "@/lib/rotulos";
import { entraNaSoma, eSoma, ITENS } from "@/lib/somatoria";
import { eSequencia, julgamentoDo } from "@/lib/verdadeiroFalso";
import { TextoFormatado } from "@/lib/texto";

export default function PaginaDoDesempenhoDaTurma() {
  return (
    <Suspense>
      <DesempenhoDaTurma />
    </Suspense>
  );
}

/** Onde a turma está errando: por assunto, e questão a questão nas aulas, com o que cada um marcou. */
function DesempenhoDaTurma() {
  const turma = Number(useSearchParams().get("turma"));
  const dados = useDados(() => api.devolutivaDaTurma(turma), [turma]);

  return (
    <Pagina
      titulo={dados.dados ? `Desempenho · ${dados.dados.turma}` : "Desempenho da turma"}
      legenda="Onde a turma acerta e onde erra, juntando as questões das aulas e os simulados entregues."
      voltar={{ href: "/admin/turmas/", rotulo: "Turmas" }}
      acoes={<BotaoLink href={`/admin/alunos/?turma=${turma}`}>Alunos da turma</BotaoLink>}
    >
      <Estado {...dados} linhas={4}>
        {(d) => {
          const respondidas = d.questoes_da_aula.filter((q) => q.respostas > 0);
          const semResposta = d.questoes_da_aula.length - respondidas.length;
          return d.alunos === 0 ? (
            <Vazio titulo="Esta turma ainda não tem alunos">Quando houver alunos respondendo, o desempenho aparece aqui.</Vazio>
          ) : (
            <>
              <section className="flex flex-col gap-3" aria-labelledby="titulo-por-assunto">
                <TituloDeSecao>
                  <span id="titulo-por-assunto">Por assunto</span>
                </TituloDeSecao>
                <div className="-mt-1 flex flex-col gap-0.5">
                  <ResumoDaDevolutiva dados={d.geral} quem="A turma" />
                  <p className="text-[15px] text-suave">
                    {d.responderam} de {plural(d.alunos, "aluno")} já {d.responderam === 1 ? "respondeu" : "responderam"} alguma questão.
                  </p>
                </div>
                {d.geral.assuntos.length > 0 ? (
                  <PorAssunto dados={d.geral} />
                ) : (
                  d.geral.respostas > 0 && <Vazio titulo="Nenhuma questão respondida tem assunto">Classifique as questões no banco para ver o desempenho separado por assunto.</Vazio>
                )}
                {d.geral.sem_assunto > 0 && (
                  <Aviso tom="atencao">
                    {d.geral.questoes_sem_assunto === 1 ? "1 questão respondida não tem" : `${d.geral.questoes_sem_assunto} questões respondidas não têm`} assunto, e por isso {d.geral.sem_assunto === 1 ? "1 resposta fica" : `${d.geral.sem_assunto} respostas ficam`} de fora desta leitura.{" "}
                    <LinkNoTexto herdaCor href="/admin/questoes/">Classificar no banco de questões</LinkNoTexto>
                  </Aviso>
                )}
              </section>

              <AlunoPorAluno turma={turma} />

              <section className="flex flex-col gap-3" aria-labelledby="titulo-questoes">
                <TituloDeSecao>
                  <span id="titulo-questoes">Questões das aulas</span>
                </TituloDeSecao>
                <p className="-mt-1 text-[15px] text-suave">Das mais erradas para as mais acertadas, com quantos alunos marcaram cada alternativa.</p>
                {respondidas.length === 0 ? (
                  <Vazio titulo={d.questoes_da_aula.length === 0 ? "A turma não tem questões nas aulas" : "Ninguém respondeu ainda"}>
                    {d.questoes_da_aula.length === 0 ? "Ponha questões nos módulos, em Montar o curso." : `${plural(d.questoes_da_aula.length, "questão publicada", "questões publicadas")} nas aulas, ainda sem resposta.`}
                  </Vazio>
                ) : (
                  <ul className="grid gap-3 lg:grid-cols-2">
                    {respondidas.map((q) => (
                      <Questao key={q.item_id} questao={q} />
                    ))}
                  </ul>
                )}
                {respondidas.length > 0 && semResposta > 0 && (
                  <p className="text-[13px] text-suave">{semResposta === 1 ? "Outra questão das aulas ainda não teve" : `Outras ${semResposta} questões das aulas ainda não tiveram`} resposta.</p>
                )}
              </section>
            </>
          );
        }}
      </Estado>
    </Pagina>
  );
}

/** Quanto do curso desta turma cada aluno já fez. Vem à parte: se falhar, o resto da tela continua de pé. */
function AlunoPorAluno({ turma }: { turma: number }) {
  const progresso = useDados(() => api.progressoDaTurma(turma), [turma]);
  return (
    <section className="flex flex-col gap-3" aria-labelledby="titulo-alunos">
      <TituloDeSecao>
        <span id="titulo-alunos">Aluno por aluno</span>
      </TituloDeSecao>
      <Estado {...progresso} linhas={2}>
        {(d) =>
          d.total === 0 ? (
            <Vazio titulo="O curso desta turma ainda está vazio">Quando houver aulas ou questões publicadas, o progresso de cada aluno aparece aqui.</Vazio>
          ) : (
            <>
              <p className="-mt-1 text-[15px] text-suave">
                Quanto cada um já fez do curso desta turma, que tem hoje {plural(d.total, "item publicado", "itens publicados")}.
              </p>
              <Cartao>
                <ul className="divide-y divide-borda">
                  {d.alunos.map((a) => (
                    <li key={a.id} className="grid gap-x-4 gap-y-1.5 px-4 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)] sm:items-center">
                      <LinkDeTitulo href={`/admin/alunos/?aluno=${a.id}`}>{a.nome}</LinkDeTitulo>
                      <div className="flex flex-col gap-1">
                        <span className="flex items-baseline justify-between gap-2 tabular-nums">
                          <span className="font-medium text-tinta">{a.concluidos} de {a.total}</span>
                          <span className="text-[13px] text-suave">{porcento(a.total ? (a.concluidos / a.total) * 100 : 0)}</span>
                        </span>
                        <Progresso feitos={a.concluidos} total={a.total} rotulo={`Progresso de ${a.nome} no curso`} />
                      </div>
                      <span className="text-[13px] text-suave" title={a.ultima_atividade ? emBrasilia(a.ultima_atividade) : undefined}>
                        {a.ultima_atividade ? `Última atividade ${haQuantoTempo(a.ultima_atividade)}` : "Ainda não começou"}
                      </span>
                    </li>
                  ))}
                </ul>
              </Cartao>
            </>
          )
        }
      </Estado>
    </section>
  );
}

function Questao({ questao: q }: { questao: QuestaoDaAulaNaTurma }) {
  // As letras que a questão tem não vêm na resposta: mostramos de A a D, mais a E se alguém marcou ou se ela é o gabarito.
  // Na somatória, os itens até o último que alguém marcou ou que é correto: os seguintes ninguém marcou.
  // No verdadeiro ou falso todos julgam todos os itens: `distribuicao` traz quantos erraram cada um.
  const vf = eSequencia(q.gabarito);
  const somatoria = eSoma(q.gabarito);
  const eCerta = (l: string) => (vf ? false : somatoria ? entraNaSoma(l, q.gabarito) : l === q.gabarito);
  const ultimo = ITENS.findLastIndex((i) => q.distribuicao[i] || eCerta(i));
  const letras: string[] = vf ? q.gabarito!.split("").map((_, n) => String(n + 1)) : somatoria ? ITENS.slice(0, Math.max(2, ultimo + 1)) : LETRAS.filter((l) => l !== "E" || q.distribuicao.E || q.gabarito === "E");
  const erradas = letras.filter((l) => !eCerta(l) && (q.distribuicao[l] ?? 0) > 0);
  const maisEnganou = erradas.length ? erradas.reduce((a, b) => ((q.distribuicao[b] ?? 0) > (q.distribuicao[a] ?? 0) ? b : a)) : null;
  const tom = q.percentual < 50 ? "erro" : q.percentual < 75 ? "atencao" : "sucesso";

  return (
    <Cartao como="li" className="flex flex-col gap-3 p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
        <div className="min-w-0">
          <p className="text-[13px] text-suave">{q.modulo}</p>
          <h3 className="font-semibold text-tinta">{q.item}</h3>
        </div>
        <Etiqueta tom={tom}>{porcento(q.percentual)} de acerto</Etiqueta>
      </div>
      {/* O enunciado traz Markdown e fórmula: sem formatar, apareceria o código da fórmula. */}
      <div className="line-clamp-2 text-[15px] text-tinta-2">
        <TextoFormatado texto={q.resumo} compacto />
      </div>
      <ul className="flex flex-col gap-1.5" aria-label={vf ? "Quantos erraram cada item" : somatoria ? "Quantos marcaram cada item" : "Quantos marcaram cada alternativa"}>
        {letras.map((l) => {
          const n = q.distribuicao[l] ?? 0;
          const certa = eCerta(l);
          return (
            <li key={l} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 text-sm">
              <span className={`flex h-7 min-w-7 items-center justify-center rounded-full text-xs font-bold ${vf ? "px-2" : ""} ${certa ? "bg-sucesso-vivo text-white" : "border border-borda-campo/70 text-tinta-2"}`}>
                {vf ? `${l} · ${julgamentoDo(l, q.gabarito)}` : l}
                <span className="sr-only">{certa ? " (gabarito)" : ""}</span>
              </span>
              <span aria-hidden="true" className="block h-2 overflow-hidden rounded-full bg-gelo">
                <span className={`block h-full rounded-full ${certa ? "bg-sucesso-vivo" : l === maisEnganou ? "bg-erro-vivo" : "bg-apagado"}`} style={{ width: `${q.respostas ? (n / q.respostas) * 100 : 0}%` }} />
              </span>
              <span className="tabular-nums text-suave">
                {vf ? (n === 1 ? "1 errou" : `${n} erraram`) : n}
                {l === maisEnganou && n > 1 && <span className="ml-1.5 font-semibold text-erro">{somatoria || vf ? "o que mais enganou" : "a que mais enganou"}</span>}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-borda pt-3 text-[13px] text-suave">
        <span>
          {plural(q.respostas, "resposta")}
          {q.topico ? `, ${q.topico}` : ", sem assunto"}
        </span>
        <BotaoLink tamanho="mini" href={`/admin/questoes/editar/?id=${q.questao_id}`}>Abrir a questão #{q.questao_id}</BotaoLink>
      </div>
    </Cartao>
  );
}
