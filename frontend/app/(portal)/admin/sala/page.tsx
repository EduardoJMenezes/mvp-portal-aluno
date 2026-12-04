"use client";

import { Botao, BotaoLink, Cartao, Estado, Etiqueta, Pagina, TituloDeSecao, Vazio, useConfirmar } from "@/components/ui";
import { api, useDados } from "@/lib/api";
import { emBrasilia, plural } from "@/lib/formato";

/**
 * A moderação da sala de estudo: o que os alunos denunciaram e quem está silenciado. Remover,
 * devolver e silenciar também se fazem direto no chat, passando o mouse na mensagem.
 */
export default function ModeracaoDaSala() {
  const dados = useDados(() => api.moderacaoDaSala(), [], 30);
  const [confirmacao, confirmar] = useConfirmar();

  async function remover(id: number) {
    if (await confirmar({ titulo: "Remover a mensagem?", texto: "Ela some do chat para todos. Fica guardada no banco, com o seu nome.", confirmar: "Remover", perigo: true })) {
      await api.removerDaSala(id);
      await dados.recarregar();
    }
  }

  return (
    <Pagina
      titulo="Sala de estudo"
      legenda="Três camadas de moderação: o filtro recusa palavrão, link e contato antes de a mensagem existir; três denúncias de alunos escondem a mensagem; e a equipe decide o resto aqui."
      acoes={<BotaoLink href="/sala/" variante="secundario">Abrir a sala</BotaoLink>}
    >
      {confirmacao}
      <Estado {...dados} linhas={3}>
        {(m) => (
          <>
            <p className="text-[15px] text-suave">{plural(m.presentes, "aluno na sala agora", "alunos na sala agora")}.</p>

            <section className="flex flex-col gap-3" aria-labelledby="titulo-denuncias">
              <TituloDeSecao>
                <span id="titulo-denuncias">Denúncias</span>
              </TituloDeSecao>
              {m.denunciadas.length === 0 ? (
                <Vazio titulo="Nenhuma denúncia pendente">Quando um aluno denunciar uma mensagem, ela aparece aqui.</Vazio>
              ) : (
                <ul className="flex flex-col gap-2">
                  {m.denunciadas.map((d) => (
                    <Cartao como="li" key={d.mensagem_id} className="flex flex-col gap-2 p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-tinta">{d.autor}</span>
                        <span className="text-[13px] text-suave">{emBrasilia(d.criada_em)}</span>
                        <Etiqueta tom={d.oculta ? "erro" : "atencao"}>{d.oculta ? "Escondida" : plural(d.denuncias, "denúncia", "denúncias")}</Etiqueta>
                      </div>
                      <p className="whitespace-pre-wrap rounded-lg bg-canvas px-3 py-2 text-[15px] text-tinta">{d.texto}</p>
                      <div className="flex flex-wrap gap-2">
                        <Botao tamanho="pequeno" onClick={async () => { await api.devolverNaSala(d.mensagem_id); await dados.recarregar(); }}>
                          Está tudo bem: devolver
                        </Botao>
                        <Botao tamanho="pequeno" variante="perigo" onClick={() => remover(d.mensagem_id)}>
                          Remover
                        </Botao>
                        <Botao tamanho="pequeno" onClick={async () => { await api.silenciar(d.autor_id, 24, `Denúncia: ${d.texto.slice(0, 120)}`); await dados.recarregar(); }}>
                          Silenciar {d.autor.split(" ")[0]} por 24 h
                        </Botao>
                      </div>
                    </Cartao>
                  ))}
                </ul>
              )}
            </section>

            <section className="flex flex-col gap-3" aria-labelledby="titulo-silenciados">
              <TituloDeSecao>
                <span id="titulo-silenciados">Silenciados</span>
              </TituloDeSecao>
              {m.silenciados.length === 0 ? (
                <Vazio titulo="Ninguém silenciado">Silenciado continua estudando na sala; só não escreve nem reage.</Vazio>
              ) : (
                <ul className="flex flex-col gap-2">
                  {m.silenciados.map((s) => (
                    <Cartao como="li" key={s.usuario_id} className="flex flex-wrap items-center gap-3 p-4">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-tinta">{s.nome}</p>
                        <p className="text-[13px] text-suave">
                          {s.ate ? `até ${emBrasilia(s.ate)}` : "até a equipe liberar"} · por {s.por}
                          {s.motivo ? ` · ${s.motivo}` : ""}
                        </p>
                      </div>
                      <Botao tamanho="pequeno" onClick={async () => { await api.liberarNaSala(s.usuario_id); await dados.recarregar(); }}>
                        Liberar
                      </Botao>
                    </Cartao>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </Estado>
    </Pagina>
  );
}
