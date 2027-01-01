"use client";

import { Ban, Flame, Lock, Sparkles, Star } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Medalha, MOLDURA } from "@/components/Emblema";
import { Abas, Aviso, Botao, BotaoLink, Cartao, Estado, Etiqueta, Pagina, Progresso, TituloDeSecao, Vazio } from "@/components/ui";
import { api, useDados, type Conquistas, type Emblema, type PecaDoGuardaRoupa } from "@/lib/api";
import {
  BATONS,
  CABELOS,
  CORES_DA_CAMISETA,
  CORES_DO_CABELO,
  CORES_DOS_OLHOS,
  escreverPeca,
  lerPeca,
  PELES,
  ROSTO,
  type Edicao,
  type Lugar,
  type ParteDoRosto,
  type Visual,
} from "@/lib/avatar";
import { dataCurta, plural } from "@/lib/formato";
import { useUsuario } from "@/lib/sessao";

/**
 * Os emblemas do aluno e o guarda-roupa do avatar da sala. Tudo o que aparece bloqueado mostra o
 * caminho até ele (nunca a comparação com os colegas).
 */
export default function MinhasConquistas() {
  const usuario = useUsuario();
  const dados = useDados(() => api.conquistas(), []);
  const novos = dados.dados?.emblemas.some((e) => e.novo);
  // Viu aqui, não comemora de novo na home.
  useEffect(() => {
    if (novos && !usuario.previa) void api.conquistasVistas().catch(() => {});
  }, [novos, usuario.previa]);

  return (
    <Pagina titulo="Emblemas e avatar" legenda="Cada capítulo fechado vira um emblema, e cada semana cumprida da ofensiva libera uma peça nova para o seu avatar da sala de estudo.">
      <Estado {...dados} linhas={4}>
        {(c) => (
          <>
            <GuardaRoupa conquistas={c} aoSalvar={dados.recarregar} previa={!!usuario.previa} />
            <SeusEmblemas emblemas={c.emblemas} />
            <Proximos conquistas={c} />
          </>
        )}
      </Estado>
    </Pagina>
  );
}

// --- emblemas ------------------------------------------------------------------------------------

function SeusEmblemas({ emblemas }: { emblemas: Emblema[] }) {
  return (
    <section className="flex flex-col gap-3" aria-labelledby="titulo-emblemas">
      <TituloDeSecao>
        <span id="titulo-emblemas">Seus emblemas</span>
      </TituloDeSecao>
      {emblemas.length === 0 ? (
        <Vazio titulo="Nenhum emblema ainda">O primeiro chega quando você fechar um capítulo ou cumprir a primeira semana da ofensiva.</Vazio>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {emblemas.map((e) => (
            <Cartao como="li" key={e.codigo} className="flex flex-col items-center gap-2 p-4 text-center">
              <Medalha emblema={e} nivel={e.nivel} tamanho="grande" />
              <p className="font-semibold leading-snug text-tinta">{e.nome}</p>
              <div className="flex flex-wrap justify-center gap-1.5">
                {MOLDURA[e.nivel].rotulo && <Etiqueta tom={e.nivel === "OURO" ? "atencao" : "neutro"}>{MOLDURA[e.nivel].rotulo}</Etiqueta>}
                {e.novo && <Etiqueta tom="sucesso">Novo!</Etiqueta>}
              </div>
              <p className="text-[13px] text-suave">{e.descricao}</p>
              <p className="text-[12px] text-apagado">desde {dataCurta(e.conquistado_em)}</p>
            </Cartao>
          ))}
        </ul>
      )}
    </section>
  );
}

function Proximos({ conquistas }: { conquistas: Conquistas }) {
  const { proximos } = conquistas;
  if (!proximos.length) return null;
  return (
    <section className="flex flex-col gap-3" aria-labelledby="titulo-proximos">
      <TituloDeSecao>
        <span id="titulo-proximos">Próximos emblemas</span>
      </TituloDeSecao>
      <ul className="grid gap-3 md:grid-cols-2">
        {proximos.map((m) => (
          <Cartao como="li" key={m.codigo} className="flex items-center gap-4 p-4">
            <Medalha emblema={m} tamanho="normal" bloqueado />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <p className="font-semibold text-tinta">{m.nome}</p>
              <p className="text-[13px] text-suave">{m.como_ganhar}</p>
              <div className="grid grid-cols-[1fr_auto] items-center gap-3 text-[13px] text-suave">
                <Progresso feitos={m.feitas} total={m.total} rotulo={`${m.nome}: ${m.feitas} de ${m.total}`} />
                <span className="tabular-nums">
                  {m.feitas}/{m.total}
                </span>
              </div>
            </div>
          </Cartao>
        ))}
      </ul>
    </section>
  );
}

// --- guarda-roupa --------------------------------------------------------------------------------

type Aba = "APARENCIA" | "FEICOES" | Lugar | "VITRINE";

const ABAS: { valor: Aba; rotulo: string }[] = [
  { valor: "APARENCIA", rotulo: "Aparência" },
  { valor: "FEICOES", rotulo: "Rosto" },
  { valor: "ROUPA", rotulo: "Roupa" },
  { valor: "ROSTO", rotulo: "Óculos" },
  { valor: "CABECA", rotulo: "Cabeça" },
  { valor: "MESA", rotulo: "Mesa" },
  { valor: "VITRINE", rotulo: "Emblemas na mesa" },
];

const CAMPO: Record<Lugar, keyof Visual> = { ROUPA: "roupa", ROSTO: "rosto", CABECA: "cabeca", MESA: "mesa" };

const EDICAO: Record<Edicao, { rotulo: string; icone?: typeof Star }> = {
  PADRAO: { rotulo: "Padrão" },
  VETERANO: { rotulo: "Veterano", icone: Star },
  CHAMA: { rotulo: "Chama", icone: Flame },
};

/** Um botão de escolha com cara de azulejo: aceso quando é o escolhido. */
function Azulejo({ escolhido, bloqueado, onClick, rotulo, children }: { escolhido: boolean; bloqueado?: boolean; onClick?: () => void; rotulo: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={escolhido}
      aria-label={rotulo}
      disabled={bloqueado}
      onClick={onClick}
      title={rotulo}
      className={`relative flex flex-col items-center gap-1 rounded-campo border-2 p-2 text-[12px] font-medium transition-transform active:scale-95 disabled:cursor-not-allowed ${
        escolhido ? "border-acento bg-lilas text-acento-forte" : "border-borda bg-papel text-tinta hover:border-apagado"
      } ${bloqueado ? "opacity-60" : ""}`}
    >
      {children}
    </button>
  );
}

function GuardaRoupa({ conquistas, aoSalvar, previa }: { conquistas: Conquistas; aoSalvar: () => Promise<void>; previa: boolean }) {
  const [visual, setVisual] = useState<Visual>(conquistas.avatar.visual);
  const [vitrine, setVitrine] = useState<string[]>(conquistas.avatar.vitrine);
  const [aba, setAba] = useState<Aba>("APARENCIA");
  const [erro, setErro] = useState("");
  const [salvo, setSalvo] = useState(false);
  const mudou = JSON.stringify(visual) !== JSON.stringify(conquistas.avatar.visual) || JSON.stringify(vitrine) !== JSON.stringify(conquistas.avatar.vitrine);

  async function salvar() {
    setErro("");
    try {
      await api.vestir(visual, vitrine);
      setSalvo(true);
      await aoSalvar();
    } catch (ex) {
      setErro(ex instanceof Error ? ex.message : "Não foi possível salvar.");
    }
  }

  const trocar = (parte: Partial<Visual>) => {
    setSalvo(false);
    setVisual((v) => ({ ...v, ...parte }));
  };

  return (
    <Cartao className="grid gap-5 p-5 md:grid-cols-[auto_minmax(0,1fr)]">
      <div className="flex flex-col items-center gap-3">
        <div className="rounded-cartao border-2 border-[#2b2140] bg-[#e9dcff] p-3">
          <Avatar visual={visual} escala={3} pose="em-pe" titulo="O seu avatar" />
        </div>
        <p className="flex items-center gap-1.5 text-[14px] text-tinta">
          <Sparkles className="size-4 text-atencao-vivo" aria-hidden="true" />
          {plural(conquistas.cumpridas, "semana cumprida", "semanas cumpridas")} · recorde de {plural(conquistas.recorde, "semana seguida", "semanas seguidas")}
        </p>
        {conquistas.proxima_peca && <p className="max-w-64 text-center text-[13px] text-suave">Próxima peça: {conquistas.proxima_peca}.</p>}
        <div className="flex flex-wrap justify-center gap-2">
          <Botao variante="primario" onClick={salvar} disabled={!mudou || previa}>
            Salvar avatar
          </Botao>
          <BotaoLink href="/sala/" variante="neutro">
            Ir para a sala
          </BotaoLink>
        </div>
        {salvo && !mudou && <p role="status" className="text-[13px] text-sucesso">Salvo. A sala já mostra o avatar novo.</p>}
        {erro && <p role="alert" className="text-[13px] text-erro">{erro}</p>}
        {previa && <Aviso tom="atencao">Na prévia do aluno nada é gravado.</Aviso>}
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <Abas abas={ABAS} atual={aba} aoTrocar={setAba} />
        {aba === "APARENCIA" && <Aparencia visual={visual} trocar={trocar} />}
        {aba === "FEICOES" && <Feicoes visual={visual} trocar={trocar} />}
        {(aba === "ROUPA" || aba === "ROSTO" || aba === "CABECA" || aba === "MESA") && (
          <Pecas lugar={aba} visual={visual} pecas={conquistas.guarda_roupa.filter((p) => p.lugar === aba)} trocar={trocar} />
        )}
        {aba === "VITRINE" && (
          <Vitrine
            emblemas={conquistas.emblemas}
            vitrine={vitrine}
            alternar={(codigo) => {
              setSalvo(false);
              setVitrine((v) => (v.includes(codigo) ? v.filter((c) => c !== codigo) : v.length >= 3 ? v : [...v, codigo]));
            }}
          />
        )}
      </div>
    </Cartao>
  );
}

function Aparencia({ visual, trocar }: { visual: Visual; trocar: (p: Partial<Visual>) => void }) {
  return (
    <div className="flex flex-col gap-4">
      <Grupo titulo="Pele">
        {Object.entries(PELES).map(([id, [cor]]) => (
          <Azulejo key={id} escolhido={visual.pele === id} onClick={() => trocar({ pele: id })} rotulo={`Tom de pele ${id.slice(1)}`}>
            <span className="size-7 rounded-full border border-borda" style={{ background: cor }} />
          </Azulejo>
        ))}
      </Grupo>
      <Grupo titulo="Cabelo">
        {Object.entries(CABELOS).map(([id, c]) => (
          <Azulejo key={id} escolhido={visual.cabelo === id} onClick={() => trocar({ cabelo: id })} rotulo={c.rotulo}>
            <Avatar visual={{ ...visual, cabelo: id, cabeca: null }} escala={1} pose="em-pe" soCabeca />
            {c.rotulo}
          </Azulejo>
        ))}
      </Grupo>
      <Grupo titulo="Cor do cabelo">
        {Object.entries(CORES_DO_CABELO).map(([id, [cor]]) => (
          <Azulejo key={id} escolhido={visual.cor_cabelo === id} onClick={() => trocar({ cor_cabelo: id })} rotulo={`Cabelo ${id}`}>
            <span className="size-7 rounded-full border border-borda" style={{ background: cor }} />
          </Azulejo>
        ))}
      </Grupo>
      <Grupo titulo="Cor da camiseta">
        {Object.entries(CORES_DA_CAMISETA).map(([id, [cor]]) => (
          <Azulejo key={id} escolhido={visual.cor_camiseta === id} onClick={() => trocar({ cor_camiseta: id })} rotulo={`Camiseta ${id}`}>
            <span className="size-7 rounded-full border border-borda" style={{ background: cor }} />
          </Azulejo>
        ))}
      </Grupo>
    </div>
  );
}

/** As partes do rosto. `vazio`: o rótulo de ficar sem; sem ele, a primeira opção é a padrão. */
const PARTES: { campo: ParteDoRosto; titulo: string; vazio?: string }[] = [
  { campo: "olhos", titulo: "Olhos" },
  { campo: "sobrancelha", titulo: "Sobrancelha" },
  { campo: "boca", titulo: "Boca" },
  { campo: "barba", titulo: "Barba", vazio: "Sem barba" },
  { campo: "brinco", titulo: "Brinco", vazio: "Sem brinco" },
  { campo: "marca", titulo: "Detalhe", vazio: "Nenhum" },
];

function Feicoes({ visual, trocar }: { visual: Visual; trocar: (p: Partial<Visual>) => void }) {
  // Óculos e chapéu saem da amostra, para não tapar o que se escolhe.
  const limpo: Visual = { ...visual, rosto: null, cabeca: null };
  return (
    <div className="flex flex-col gap-4">
      {PARTES.map(({ campo, titulo, vazio }) => {
        const opcoes: [string | null, string][] = Object.entries(ROSTO[campo]);
        const atual = visual[campo] || (vazio ? null : opcoes[0][0]);
        return (
          <div key={campo} className="flex flex-col gap-4">
            <Grupo titulo={titulo}>
              {(vazio ? [[null, vazio] as [null, string], ...opcoes] : opcoes).map(([id, rotulo]) => (
                <Azulejo key={id ?? "vazio"} escolhido={atual === id} onClick={() => trocar({ [campo]: id })} rotulo={`${titulo}: ${rotulo}`}>
                  <Avatar visual={{ ...limpo, [campo]: id }} escala={2} soRosto className="rounded-md" />
                  {rotulo}
                </Azulejo>
              ))}
            </Grupo>
            {campo === "olhos" && <Cores titulo="Cor dos olhos" cores={CORES_DOS_OLHOS} atual={visual.cor_olhos || "castanho"} aoEscolher={(id) => trocar({ cor_olhos: id })} />}
            {campo === "boca" && <Cores titulo="Batom" cores={BATONS} vazio="Sem batom" atual={visual.batom || null} aoEscolher={(id) => trocar({ batom: id })} />}
          </div>
        );
      })}
    </div>
  );
}

function Cores({ titulo, cores, atual, vazio, aoEscolher }: { titulo: string; cores: Record<string, string>; atual: string | null; vazio?: string; aoEscolher: (id: string | null) => void }) {
  return (
    <Grupo titulo={titulo}>
      {vazio && (
        <Azulejo escolhido={atual === null} onClick={() => aoEscolher(null)} rotulo={vazio}>
          <Ban className="size-7 text-apagado" aria-hidden="true" />
        </Azulejo>
      )}
      {Object.entries(cores).map(([id, cor]) => (
        <Azulejo key={id} escolhido={atual === id} onClick={() => aoEscolher(id)} rotulo={`${titulo}: ${id}`}>
          <span className="size-7 rounded-full border border-borda" style={{ background: cor }} />
        </Azulejo>
      ))}
    </Grupo>
  );
}

function Grupo({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-[14px] font-semibold text-tinta">{titulo}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

function Pecas({ lugar, visual, pecas, trocar }: { lugar: Lugar; visual: Visual; pecas: PecaDoGuardaRoupa[]; trocar: (p: Partial<Visual>) => void }) {
  const campo = CAMPO[lugar];
  const atual = lerPeca(visual[campo] as string | null);
  const opcional = lugar === "ROSTO" || lugar === "CABECA";
  const escolhida = pecas.find((p) => p.id === atual?.id);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-5">
        {opcional && (
          <Azulejo escolhido={!atual} onClick={() => trocar({ [campo]: null })} rotulo="Nenhum">
            <Avatar visual={{ ...visual, [campo]: null }} escala={1} pose="em-pe" />
            Nenhum
          </Azulejo>
        )}
        {pecas.map((p) => (
          <Azulejo
            key={p.id}
            escolhido={atual?.id === p.id}
            bloqueado={!p.liberada}
            onClick={() => trocar({ [campo]: p.id })}
            rotulo={p.liberada ? p.nome : `${p.nome}: libera com ${plural(p.semanas, "semana cumprida", "semanas cumpridas")}`}
          >
            <Avatar visual={{ ...visual, [campo]: p.id }} escala={1} pose="em-pe" />
            <span className="leading-tight">{p.nome}</span>
            {!p.liberada && (
              <span className="flex items-center gap-1 text-[11px] text-suave">
                <Lock className="size-3" aria-hidden="true" /> semana {p.semanas}
              </span>
            )}
          </Azulejo>
        ))}
      </div>

      {escolhida && escolhida.liberada && (
        <fieldset className="flex flex-col gap-2 rounded-lg border border-borda p-3">
          <legend className="px-1 text-[14px] font-semibold text-tinta">Edição de {escolhida.nome.toLowerCase()}</legend>
          <p className="text-[13px] text-suave">A mesma peça com outro desenho: Veterano para quem está há muito tempo estudando, Chama para quem fez a mais.</p>
          <div className="flex flex-wrap gap-2">
            {(["PADRAO", "VETERANO", "CHAMA"] as Edicao[]).map((e) => {
              const info = escolhida.edicoes.find((x) => x.edicao === e);
              const liberada = e === "PADRAO" || !!info?.liberada;
              const Icone = EDICAO[e].icone;
              return (
                <Azulejo
                  key={e}
                  escolhido={atual?.edicao === e}
                  bloqueado={!liberada}
                  onClick={() => trocar({ [campo]: escreverPeca(escolhida.id, e) })}
                  rotulo={liberada ? `Edição ${EDICAO[e].rotulo}` : `Edição ${EDICAO[e].rotulo}: ${info?.como_ganhar}`}
                >
                  <Avatar visual={{ ...visual, [campo]: escreverPeca(escolhida.id, e) }} escala={1} pose="em-pe" />
                  <span className="flex items-center gap-1">
                    {Icone && <Icone className="size-3.5" aria-hidden="true" />}
                    {EDICAO[e].rotulo}
                  </span>
                  {!liberada && <span className="max-w-28 text-[11px] leading-tight text-suave">{info?.como_ganhar}</span>}
                </Azulejo>
              );
            })}
          </div>
        </fieldset>
      )}
    </div>
  );
}

function Vitrine({ emblemas, vitrine, alternar }: { emblemas: Emblema[]; vitrine: string[]; alternar: (codigo: string) => void }) {
  const ordenados = useMemo(() => [...emblemas].sort((a, b) => a.nome.localeCompare(b.nome)), [emblemas]);
  if (!emblemas.length) return <Vazio titulo="Nenhum emblema para expor ainda">Quando ganhar um, ele pode ir para a sua mesa na sala de estudo.</Vazio>;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[14px] text-suave">Escolha até 3 emblemas para aparecer na frente da sua mesa, na sala. Os colegas veem ao passar o mouse.</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
        {ordenados.map((e) => {
          const escolhido = vitrine.includes(e.codigo);
          return (
            <Azulejo key={e.codigo} escolhido={escolhido} bloqueado={!escolhido && vitrine.length >= 3} onClick={() => alternar(e.codigo)} rotulo={`${escolhido ? "Tirar da mesa" : "Pôr na mesa"}: ${e.nome}`}>
              <Medalha emblema={e} nivel={e.nivel} tamanho="pequeno" />
              <span className="line-clamp-2 leading-tight">{e.nome}</span>
            </Azulejo>
          );
        })}
      </div>
    </div>
  );
}
