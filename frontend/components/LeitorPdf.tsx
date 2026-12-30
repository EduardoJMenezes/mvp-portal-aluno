"use client";

// Leitor de material com marcação do aluno.
//
// O pdf.js desenha a página e mais nada: a marcação é uma camada SVG nossa, em
// coordenadas relativas (0 a 1), porque o editor embutido dele grava dentro do
// PDF e ao reabrir vira desenho fixo (ver docs/MATERIAIS.md). Só as páginas
// perto da tela ficam desenhadas — uma apostila de 323 páginas não cabe na
// memória de um tablet.

import { getStroke } from "perfect-freehand";
import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as EventoDePonteiro,
  type ReactNode,
} from "react";
import { Aviso } from "@/components/ui";
import { api, type PaginaAnotada, type Traco } from "@/lib/api";
import { AVISO_DA_PREVIA, useNaPrevia } from "@/lib/sessao";

type Ferramenta = "mao" | "caneta" | "marcatexto" | "texto" | "borracha" | "selecao";
type Tracos = Record<number, Traco[]>;
// x0, y0, x1, y1 no mesmo 0 a 1 da página.
type Caixa = [number, number, number, number];
// O Safari do iPad só tem a versão com prefixo, e é justamente onde a tela cheia
// mais vale a pena.
type ElementoDeTelaCheia = HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void };
type DocumentoDeTelaCheia = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

const CORES = ["#111827", "#2563eb", "#dc2626", "#16a34a"];
const CORES_MARCATEXTO = ["#fde047", "#86efac", "#93c5fd", "#fda4af"];
// Tudo em fração da largura da página: o traço fino continua fino no zoom.
const ESPESSURAS = [0.0012, 0.0025, 0.005, 0.01, 0.018];
const LARGURAS_MARCATEXTO = [0.012, 0.02, 0.035];
const RAIOS_DA_BORRACHA = [0.008, 0.016, 0.03];
const TAMANHO_DO_TEXTO = 0.018;
const ESPERA_PARA_SALVAR = 1500;
const PAGINAS_VIZINHAS = 1;
// Depois do último sinal da caneta o toque ainda é palma por este tempo. É o que
// impede a mão apoiada de arrastar a página debaixo do traço.
const ESPERA_DA_PALMA = 700;
// Onde o aluno parou de ler. Fica no navegador dele: é preferência de leitura,
// não conteúdo — e assim reabrir a apostila não espera resposta de servidor.
const ONDE_PAREI = (material: number) => `leitor:pagina:${material}`;

function guardarPagina(material: number, pagina: number): void {
  try {
    localStorage.setItem(ONDE_PAREI(material), String(pagina));
  } catch {
    // Aba anônima ou site bloqueado: reabrir na página 1 não é o fim do mundo.
  }
}

function paginaGuardada(material: number): number {
  try {
    return Number(localStorage.getItem(ONDE_PAREI(material))) || 1;
  } catch {
    return 1;
  }
}

// --- desenho -----------------------------------------------------------------

function caminhoDoTraco(traco: Traco, largura: number, altura: number): string {
  if (traco.t === "texto") return "";
  const pontos = traco.p.map(([x, y, pressao]) => [x * largura, y * altura, pressao]);
  const contorno = getStroke(pontos, {
    size: traco.larg * largura,
    thinning: traco.t === "caneta" ? 0.6 : 0,
    smoothing: 0.5,
    streamline: 0.5,
    simulatePressure: false,
    last: true,
  });
  if (!contorno.length) return "";
  return `M${contorno.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join("L")}Z`;
}

// --- geometria da seleção ----------------------------------------------------

// A caixa do texto é estimada: a letra tem largura média de meio tamanho. Serve
// para saber onde pegar e o que cabe no quadro, não para desenhar.
function limitesDo(traco: Traco): Caixa {
  if (traco.t === "texto") {
    return [traco.x, traco.y - traco.tam, traco.x + traco.tam * 0.55 * traco.txt.length, traco.y + traco.tam * 0.3];
  }
  const meio = traco.larg / 2;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of traco.p) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return [x0 - meio, y0 - meio, x1 + meio, y1 + meio];
}

function uniaoDe(caixas: Caixa[]): Caixa | null {
  if (!caixas.length) return null;
  return caixas.reduce((a, b) => [
    Math.min(a[0], b[0]),
    Math.min(a[1], b[1]),
    Math.max(a[2], b[2]),
    Math.max(a[3], b[3]),
  ]);
}

const contida = (o: Caixa, dentro: Caixa) =>
  o[0] >= dentro[0] && o[1] >= dentro[1] && o[2] <= dentro[2] && o[3] <= dentro[3];

const pega = ([x, y]: [number, number], c: Caixa, folga = 0) =>
  x >= c[0] - folga && x <= c[2] + folga && y >= c[1] - folga && y <= c[3] + folga;

function deslocar(traco: Traco, dx: number, dy: number): Traco {
  const arredonda = (n: number) => Number(n.toFixed(4));
  if (traco.t === "texto") return { ...traco, x: arredonda(traco.x + dx), y: arredonda(traco.y + dy) };
  return {
    ...traco,
    p: traco.p.map(([x, y, pressao]) => [arredonda(x + dx), arredonda(y + dy), pressao] as [number, number, number]),
  };
}

// --- camada de marcação ------------------------------------------------------

// `memo` porque riscar numa página não pode recalcular o contorno das vizinhas:
// cada traço passa pelo perfect-freehand a cada render.
const TracosDaPagina = memo(function TracosDaPagina({
  tracos,
  largura,
  altura,
}: {
  tracos: Traco[];
  largura: number;
  altura: number;
}) {
  return (
    <>
      {tracos.map((traco, i) =>
        traco.t === "texto" ? (
          <text
            key={i}
            x={traco.x * largura}
            y={traco.y * altura}
            fontSize={traco.tam * largura}
            fill={traco.cor}
            fontFamily="var(--fonte-sans)"
          >
            {traco.txt}
          </text>
        ) : (
          <path
            key={i}
            d={caminhoDoTraco(traco, largura, altura)}
            fill={traco.cor}
            opacity={traco.t === "marcatexto" ? 0.35 : 1}
            style={traco.t === "marcatexto" ? { mixBlendMode: "multiply" } : undefined}
          />
        ),
      )}
    </>
  );
});

// --- uma página --------------------------------------------------------------

type DimensoesDaPagina = { largura: number; altura: number };

type CaixaAberta = { chave: number; x: number; y: number; txt: string; cor: string };

function Pagina({
  documento,
  numero,
  escala,
  desenhar,
  tracos,
  emAndamento,
  quadro,
  selecionado,
  escrevendo,
  aoEscrever,
  aoFecharTexto,
  aoDesistirDoTexto,
  aoMedir,
  ...eventos
}: {
  documento: PDFDocumentProxy;
  numero: number;
  escala: number;
  desenhar: boolean;
  tracos: Traco[];
  emAndamento: Traco | null;
  quadro: Caixa | null;
  selecionado: Caixa | null;
  escrevendo: CaixaAberta | null;
  aoEscrever: (txt: string) => void;
  aoFecharTexto: () => void;
  aoDesistirDoTexto: () => void;
  aoMedir: (d: DimensoesDaPagina) => void;
  onPointerDown: (e: EventoDePonteiro<HTMLDivElement>) => void;
  onPointerMove: (e: EventoDePonteiro<HTMLDivElement>) => void;
  onPointerUp: (e: EventoDePonteiro<HTMLDivElement>) => void;
  onPointerCancel: (e: EventoDePonteiro<HTMLDivElement>) => void;
  onLostPointerCapture: (e: EventoDePonteiro<HTMLDivElement>) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [tamanho, setTamanho] = useState<DimensoesDaPagina | null>(null);

  useEffect(() => {
    if (!desenhar) return;
    let cancelado = false;
    let tarefa: { cancel: () => void } | null = null;

    void (async () => {
      const pagina = await documento.getPage(numero);
      const vista = pagina.getViewport({ scale: escala });
      const alvo = canvas.current;
      if (cancelado || !alvo) return;

      const pixels = Math.min(window.devicePixelRatio || 1, 2);
      alvo.width = Math.floor(vista.width * pixels);
      alvo.height = Math.floor(vista.height * pixels);
      alvo.style.width = `${Math.floor(vista.width)}px`;
      alvo.style.height = `${Math.floor(vista.height)}px`;
      const contexto = alvo.getContext("2d");
      if (!contexto) return;
      contexto.scale(pixels, pixels);

      const medida = { largura: vista.width, altura: vista.height };
      setTamanho(medida);
      aoMedir(medida);
      tarefa = pagina.render({ canvas: alvo, canvasContext: contexto, viewport: vista });
      await (tarefa as unknown as { promise: Promise<void> }).promise.catch(() => undefined);
    })();

    return () => {
      cancelado = true;
      tarefa?.cancel();
    };
  }, [documento, numero, escala, desenhar, aoMedir]);

  const medida = tamanho;
  return (
    <div
      data-pagina={numero}
      className="relative mx-auto touch-pan-y select-none bg-papel shadow-suave"
      style={medida ? { width: medida.largura, height: medida.altura } : undefined}
      {...eventos}
    >
      {desenhar ? (
        <canvas ref={canvas} className="block" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-sm text-apagado">{numero}</div>
      )}
      {medida && (
        <svg
          viewBox={`0 0 ${medida.largura} ${medida.altura}`}
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <TracosDaPagina tracos={tracos} largura={medida.largura} altura={medida.altura} />
          {emAndamento && (
            <TracosDaPagina tracos={[emAndamento]} largura={medida.largura} altura={medida.altura} />
          )}
          {selecionado && <Moldura caixa={selecionado} medida={medida} escolhido />}
          {quadro && <Moldura caixa={quadro} medida={medida} />}
        </svg>
      )}
      {medida && escrevendo && (
        <CaixaDeTexto
          key={escrevendo.chave}
          x={escrevendo.x * medida.largura}
          y={escrevendo.y * medida.altura}
          tamanho={TAMANHO_DO_TEXTO * medida.largura}
          cor={escrevendo.cor}
          texto={escrevendo.txt}
          aoEscrever={aoEscrever}
          aoFechar={aoFecharTexto}
          aoDesistir={aoDesistirDoTexto}
        />
      )}
    </div>
  );
}

function Moldura({
  caixa,
  medida,
  escolhido,
}: {
  caixa: Caixa;
  medida: DimensoesDaPagina;
  escolhido?: boolean;
}) {
  const folga = escolhido ? 6 : 0;
  return (
    <rect
      x={caixa[0] * medida.largura - folga}
      y={caixa[1] * medida.altura - folga}
      width={(caixa[2] - caixa[0]) * medida.largura + folga * 2}
      height={(caixa[3] - caixa[1]) * medida.altura + folga * 2}
      rx={folga}
      fill="var(--color-acento)"
      fillOpacity={escolhido ? 0.06 : 0.1}
      stroke="var(--color-acento)"
      strokeWidth={1.5}
      strokeDasharray={escolhido ? "7 5" : "4 4"}
    />
  );
}

// --- o leitor ----------------------------------------------------------------

export function LeitorPdf({ materialId }: { materialId: number }) {
  const [documento, setDocumento] = useState<PDFDocumentProxy | null>(null);
  const [erro, setErro] = useState("");
  const [zoom, setZoom] = useState(1);
  const [base, setBase] = useState(1);
  const [visiveis, setVisiveis] = useState<Set<number>>(new Set([1]));
  const [pagina, setPagina] = useState(1);
  const [dimensoes, setDimensoes] = useState<DimensoesDaPagina | null>(null);

  const [ferramenta, ferramentaEscolhida] = useState<Ferramenta>("caneta");
  const previa = useNaPrevia();
  const [cor, setCor] = useState(CORES[0]);
  const [corMarcatexto, setCorMarcatexto] = useState(CORES_MARCATEXTO[0]);
  const [espessura, setEspessura] = useState(ESPESSURAS[2]);
  const [larguraMarcatexto, setLarguraMarcatexto] = useState(LARGURAS_MARCATEXTO[1]);
  const [raioDaBorracha, setRaioDaBorracha] = useState(RAIOS_DA_BORRACHA[1]);

  const [tracos, setTracos] = useState<Tracos>({});
  const [emAndamento, setEmAndamento] = useState<{ pagina: number; traco: Traco } | null>(null);
  const [escrevendo, setEscrevendo] = useState<{ id: number; pagina: number; x: number; y: number; txt: string } | null>(
    null,
  );
  const [canetaPerto, setCanetaPerto] = useState(false);
  const [cheia, setCheia] = useState(false);
  // O que está escolhido são os índices na lista da página; a caixa sai deles.
  const [selecao, setSelecao] = useState<{ pagina: number; indices: number[] } | null>(null);
  const [quadro, setQuadro] = useState<{ pagina: number; caixa: Caixa } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [salvoEm, setSalvoEm] = useState<Date | null>(null);

  const caixa = useRef<HTMLDivElement>(null);
  const rolagem = useRef<HTMLDivElement>(null);
  const atuais = useRef<Tracos>({});
  const sujas = useRef<Set<number>>(new Set());
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);
  const historico = useRef<{ pagina: number; antes: Traco[] }[]>([]);
  const refeitos = useRef<{ pagina: number; antes: Traco[] }[]>([]);
  const textoFechado = useRef(0);
  const voltou = useRef(false);
  // Um gesto de cada vez, seja ele traço, quadro de seleção ou arrasto.
  const desenhando = useRef<{
    pagina: number;
    ponteiro: number;
    pontos: [number, number, number][];
    historiado?: boolean;
    quadro?: boolean;
    movendo?: { de: [number, number]; original: Traco[] };
  } | null>(null);

  // Ferramenta que altera a página: aí o toque é palma, e só rola.
  const marcando = ferramenta !== "mao" && ferramenta !== "texto";

  atuais.current = tracos;

  // --- carregar documento e anotações ---------------------------------------
  useEffect(() => {
    let vivo = true;
    let leitura: { destroy: () => Promise<void> } | null = null;

    void (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url,
        ).toString();
        const tarefa = pdfjs.getDocument({
          url: api.enderecoDoMaterial(materialId),
          // Pede o arquivo em faixas: abrir a página 180 não baixa as 179 antes. Sem o
          // disableStream, o pdf.js ignora o disableAutoFetch e arrasta o arquivo inteiro por trás.
          rangeChunkSize: 1 << 18,
          disableStream: true,
          disableAutoFetch: true,
        });
        leitura = tarefa;
        const doc = await tarefa.promise;
        if (!vivo) {
          void tarefa.destroy();
          return;
        }
        setDocumento(doc);
      } catch (ex) {
        if (vivo) setErro(ex instanceof Error ? ex.message : "Não foi possível abrir o material.");
      }
    })();

    api
      .anotacoes(materialId)
      .then((r) => {
        if (!vivo) return;
        const guardados: Tracos = {};
        for (const [numero, dados] of Object.entries(r.paginas)) {
          guardados[Number(numero)] = (dados as PaginaAnotada).tracos;
        }
        setTracos(guardados);
      })
      .catch(() => undefined);

    return () => {
      vivo = false;
      void leitura?.destroy();
    };
  }, [materialId]);

  // --- salvar sozinho --------------------------------------------------------
  const salvar = useCallback(async () => {
    const pendentes = [...sujas.current];
    if (!pendentes.length) return;
    sujas.current.clear();
    // Na prévia do aluno o professor risca para experimentar, e o risco fica só nesta tela.
    if (previa) return;
    setSalvando(true);
    try {
      for (const numero of pendentes) {
        await api.salvarAnotacao(materialId, numero, atuais.current[numero] ?? []);
      }
      setSalvoEm(new Date());
    } catch (ex) {
      pendentes.forEach((n) => sujas.current.add(n));
      setErro(ex instanceof Error ? ex.message : "Não foi possível salvar o que você riscou.");
    } finally {
      setSalvando(false);
    }
  }, [materialId, previa]);

  const marcarSuja = useCallback(
    (numero: number) => {
      sujas.current.add(numero);
      if (relogio.current) clearTimeout(relogio.current);
      relogio.current = setTimeout(() => void salvar(), ESPERA_PARA_SALVAR);
    },
    [salvar],
  );

  useEffect(() => {
    // Trocar de aba, bloquear o tablet ou fechar a página não pode perder traço.
    const aoSair = () => {
      for (const numero of sujas.current) {
        fetch(`/api/aluno/materiais/${materialId}/anotacoes/${numero}`, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ tracos: atuais.current[numero] ?? [] }),
          credentials: "same-origin",
          keepalive: true,
        }).catch(() => undefined);
      }
      sujas.current.clear();
    };
    const aoEsconder = () => {
      if (document.visibilityState === "hidden") aoSair();
    };
    document.addEventListener("visibilitychange", aoEsconder);
    window.addEventListener("pagehide", aoSair);
    return () => {
      document.removeEventListener("visibilitychange", aoEsconder);
      window.removeEventListener("pagehide", aoSair);
      aoSair();
    };
  }, [materialId]);

  // --- impressão ---------------------------------------------------------------
  useEffect(() => {
    // O atalho nem chega a abrir a caixa de impressão; pelo menu do navegador,
    // a regra de @media print entrega só o recado. Print de tela continua
    // possível — e por isso a marca d'água é a defesa que fica faltando.
    const semImprimir = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "p") e.preventDefault();
    };
    window.addEventListener("keydown", semImprimir);
    return () => window.removeEventListener("keydown", semImprimir);
  }, []);

  // --- palma ------------------------------------------------------------------
  // Enquanto a caneta está na tela — encostada ou pairando —, o toque não vale
  // nada: nem marca (isso é regra em `comecar`) nem rola (isso é o touch-action
  // que este estado liga lá embaixo).
  useEffect(() => {
    const alvo = rolagem.current;
    if (!alvo) return;
    let sono: ReturnType<typeof setTimeout> | null = null;
    const viuCaneta = (e: PointerEvent) => {
      if (e.pointerType !== "pen") return;
      setCanetaPerto(true);
      if (sono) clearTimeout(sono);
      sono = setTimeout(() => setCanetaPerto(false), ESPERA_DA_PALMA);
    };
    alvo.addEventListener("pointerdown", viuCaneta, true);
    alvo.addEventListener("pointermove", viuCaneta, true);
    return () => {
      if (sono) clearTimeout(sono);
      alvo.removeEventListener("pointerdown", viuCaneta, true);
      alvo.removeEventListener("pointermove", viuCaneta, true);
    };
  }, []);

  // --- tela cheia --------------------------------------------------------------
  const alternarTelaCheia = () => {
    const doc = document as DocumentoDeTelaCheia;
    if (cheia) {
      setCheia(false);
      if (document.fullscreenElement || doc.webkitFullscreenElement) {
        void (document.exitFullscreen ?? doc.webkitExitFullscreen)?.call(document);
      }
      return;
    }
    setCheia(true);
    // Onde a API não existe (iPhone, navegador antigo), o modo continua valendo:
    // é o nosso CSS que cobre a tela, só a barra do navegador fica.
    const alvo = caixa.current as ElementoDeTelaCheia | null;
    void Promise.resolve((alvo?.requestFullscreen ?? alvo?.webkitRequestFullscreen)?.call(alvo)).catch(
      () => undefined,
    );
  };

  useEffect(() => {
    const doc = document as DocumentoDeTelaCheia;
    const aoTrocar = () => {
      if (!document.fullscreenElement && !doc.webkitFullscreenElement) setCheia(false);
    };
    document.addEventListener("fullscreenchange", aoTrocar);
    document.addEventListener("webkitfullscreenchange", aoTrocar);
    return () => {
      document.removeEventListener("fullscreenchange", aoTrocar);
      document.removeEventListener("webkitfullscreenchange", aoTrocar);
    };
  }, []);

  // --- que páginas desenhar --------------------------------------------------
  useEffect(() => {
    const alvo = rolagem.current;
    if (!alvo || !documento) return;
    const observador = new IntersectionObserver(
      (entradas) => {
        setVisiveis((atuais) => {
          const proximas = new Set(atuais);
          for (const entrada of entradas) {
            const numero = Number((entrada.target as HTMLElement).dataset.pagina);
            if (entrada.isIntersecting) proximas.add(numero);
            else proximas.delete(numero);
          }
          return proximas;
        });
      },
      { root: alvo, rootMargin: "100% 0px" },
    );
    alvo.querySelectorAll("[data-pagina]").forEach((no) => observador.observe(no));
    return () => observador.disconnect();
  }, [documento]);

  // --- em que página ele está ------------------------------------------------
  // `visiveis` inclui as vizinhas, desenhadas antes de aparecer; a página dele é a que passa pelo
  // terço de cima da tela. No fim da rolagem é a última, que pode ser curta demais para chegar lá.
  useEffect(() => {
    const alvo = rolagem.current;
    // Antes das dimensões todas as páginas têm altura zero, empilhadas no topo.
    if (!alvo || !documento || !dimensoes) return;
    let quadro = 0;
    const medir = () => {
      quadro = 0;
      if (alvo.scrollTop > 0 && alvo.scrollTop + alvo.clientHeight >= alvo.scrollHeight - 2) return setPagina(documento.numPages);
      const linha = alvo.getBoundingClientRect().top + alvo.clientHeight * 0.3;
      let atual = 0;
      for (const numero of visiveis) {
        const topo = alvo.querySelector(`[data-pagina="${numero}"]`)?.getBoundingClientRect().top;
        if (topo !== undefined && topo <= linha) atual = Math.max(atual, numero);
      }
      if (atual) setPagina(atual);
    };
    const aoRolar = () => {
      quadro ||= requestAnimationFrame(medir);
    };
    aoRolar();
    alvo.addEventListener("scroll", aoRolar, { passive: true });
    return () => {
      cancelAnimationFrame(quadro);
      alvo.removeEventListener("scroll", aoRolar);
    };
  }, [documento, dimensoes, visiveis]);

  // --- voltar para onde parou -------------------------------------------------
  // Guarda a página em foco e, ao reabrir, pula para ela. Só depois de as
  // dimensões existirem: antes disso todas as páginas têm altura zero e rolar
  // para a 180 pararia na 1.
  // Só começa a gravar depois de ter voltado: ao abrir, `pagina` ainda é 1, e
  // salvar esse 1 apagaria justamente a página que estava guardada. (A ordem
  // dos dois efeitos importa: este roda antes e sai fora; o de baixo restaura
  // e libera a gravação para o render seguinte.)
  useEffect(() => {
    if (documento && voltou.current && pagina > 0) guardarPagina(materialId, pagina);
  }, [materialId, documento, pagina]);

  useEffect(() => {
    if (!documento || !dimensoes || voltou.current) return;
    voltou.current = true;
    const onde = paginaGuardada(materialId);
    if (onde <= 1) return;
    rolagem.current?.querySelector(`[data-pagina="${onde}"]`)?.scrollIntoView();
    setPagina(onde);
  }, [documento, dimensoes, materialId]);

  // --- largura que cabe na tela ----------------------------------------------
  useEffect(() => {
    if (!documento) return;
    const medir = async () => {
      const vista = (await documento.getPage(1)).getViewport({ scale: 1 });
      const largura = (rolagem.current?.clientWidth ?? 900) - 24;
      const cabe = Math.max(0.2, largura / vista.width);
      setBase(cabe);
      // O espaço reservado de cada página nasce com a medida da primeira: sem
      // isso as 323 ficariam com altura zero, todas dentro da tela ao mesmo tempo.
      setDimensoes({ largura: vista.width * cabe * zoom, altura: vista.height * cabe * zoom });
    };
    void medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, [documento, zoom]);

  // --- marcar ----------------------------------------------------------------
  const pontoDaPagina = (e: EventoDePonteiro<HTMLDivElement>): [number, number, number] => {
    const caixa = e.currentTarget.getBoundingClientRect();
    return [
      (e.clientX - caixa.left) / caixa.width,
      (e.clientY - caixa.top) / caixa.height,
      e.pressure > 0 ? e.pressure : 0.5,
    ];
  };

  const aplicar = (numero: number, proximos: Traco[]) => {
    setTracos((tudo) => ({ ...tudo, [numero]: proximos }));
    marcarSuja(numero);
  };

  // Um passo de desfazer por gesto, não por evento: uma passada de borracha
  // volta inteira, e não come os 30 passos guardados.
  const anotarHistorico = (numero: number) => {
    historico.current = [...historico.current.slice(-29), { pagina: numero, antes: atuais.current[numero] ?? [] }];
    refeitos.current = [];
  };

  const guardar = (numero: number, proximos: Traco[]) => {
    anotarHistorico(numero);
    aplicar(numero, proximos);
  };

  // Marca no gesto que o histórico já foi anotado, para o resto da passada não
  // anotar de novo. Fora de um gesto (não deve acontecer), anota e pronto.
  const historiarGesto = (numero: number) => {
    const gesto = desenhando.current;
    if (gesto?.historiado) return;
    anotarHistorico(numero);
    if (gesto) gesto.historiado = true;
  };

  const apagarEm = (numero: number, [x, y]: [number, number, number]) => {
    const antes = atuais.current[numero] ?? [];
    const depois: Traco[] = [];
    let mudou = false;
    for (const traco of antes) {
      if (traco.t === "texto") {
        // Texto não se corta ao meio: ou fica, ou some inteiro.
        if (pega([x, y], limitesDo(traco), raioDaBorracha)) mudou = true;
        else depois.push(traco);
        continue;
      }
      // A borracha come pedaço: o traço vira os trechos que sobraram de fora.
      const trechos: [number, number, number][][] = [[]];
      for (const ponto of traco.p) {
        if (Math.hypot(ponto[0] - x, ponto[1] - y) < raioDaBorracha) {
          if (trechos[trechos.length - 1].length) trechos.push([]);
        } else trechos[trechos.length - 1].push(ponto);
      }
      if (trechos.length === 1 && trechos[0].length === traco.p.length) {
        depois.push(traco);
        continue;
      }
      mudou = true;
      // Trecho de um ponto só não desenha nada; vira sujeira no arquivo.
      for (const trecho of trechos) if (trecho.length > 1) depois.push({ ...traco, p: trecho });
    }
    if (!mudou) return;
    historiarGesto(numero);
    aplicar(numero, depois);
  };

  // Fecha a caixa de texto aberta: `guardando` diz se o que está escrito vira
  // anotação. A chave evita gravar duas vezes — o blur chega depois do clique
  // que já fechou a caixa.
  const fecharTexto = (guardando: boolean) => {
    const aberta = escrevendo;
    setEscrevendo(null);
    if (!aberta || textoFechado.current === aberta.id) return;
    textoFechado.current = aberta.id;
    if (!guardando || !aberta.txt.trim()) return;
    guardar(aberta.pagina, [
      ...(atuais.current[aberta.pagina] ?? []),
      { t: "texto", cor, x: aberta.x, y: aberta.y, tam: TAMANHO_DO_TEXTO, txt: aberta.txt.trim() },
    ]);
  };

  // A caixa do que está escolhido sai dos traços de agora: ela segue o arrasto
  // sem ninguém precisar atualizá-la.
  const caixaDaSelecao = useMemo(() => {
    if (!selecao) return null;
    const lista = tracos[selecao.pagina] ?? [];
    return uniaoDe(selecao.indices.map((i) => lista[i]).filter(Boolean).map(limitesDo));
  }, [selecao, tracos]);

  const escolherNaArea = (numero: number, area: Caixa) => {
    const lista = atuais.current[numero] ?? [];
    const indices = lista.reduce<number[]>((acc, traco, i) => {
      if (contida(limitesDo(traco), area)) acc.push(i);
      return acc;
    }, []);
    setSelecao(indices.length ? { pagina: numero, indices } : null);
  };

  const escolherNoPonto = (numero: number, ponto: [number, number]) => {
    const lista = atuais.current[numero] ?? [];
    // De trás para a frente: o traço de cima é o que a pessoa vê.
    for (let i = lista.length - 1; i >= 0; i--) {
      if (pega(ponto, limitesDo(lista[i]), 0.005)) {
        setSelecao({ pagina: numero, indices: [i] });
        return;
      }
    }
    setSelecao(null);
  };

  const comecar = (numero: number) => (e: EventoDePonteiro<HTMLDivElement>) => {
    if (ferramenta === "mao") return;
    // Palm rejection: com caneta, marca-texto ou borracha na mão, o que é toque é
    // palma — só rola a página, nunca marca. Dedo desenhando fica para a Mão.
    if (marcando && e.pointerType === "touch") return;
    // Um ponteiro de cada vez: a palma que encosta no meio do traço não o rouba.
    if (desenhando.current) return;

    if (ferramenta === "texto") {
      // Sem isto o mousedown que vem atrás devolve o foco para a página e a
      // caixa recém-aberta fecha no mesmo instante, antes de dar para escrever.
      e.preventDefault();
      const [x, y] = pontoDaPagina(e);
      fecharTexto(true); // o que estava escrito em outro ponto vira anotação
      setEscrevendo({ id: Date.now(), pagina: numero, x, y, txt: "" });
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    const ponto = pontoDaPagina(e);

    if (ferramenta === "selecao") {
      const [x, y] = ponto;
      // Dentro do que já está escolhido, o arrasto move. Fora, começa de novo.
      if (selecao?.pagina === numero && caixaDaSelecao && pega([x, y], caixaDaSelecao, 0.01)) {
        desenhando.current = {
          pagina: numero,
          ponteiro: e.pointerId,
          pontos: [ponto],
          movendo: { de: [x, y], original: atuais.current[numero] ?? [] },
        };
        return;
      }
      desenhando.current = { pagina: numero, ponteiro: e.pointerId, pontos: [ponto], quadro: true };
      setQuadro({ pagina: numero, caixa: [x, y, x, y] });
      return;
    }

    if (ferramenta === "borracha") {
      desenhando.current = { pagina: numero, ponteiro: e.pointerId, pontos: [] };
      apagarEm(numero, ponto);
      return;
    }
    desenhando.current = { pagina: numero, ponteiro: e.pointerId, pontos: [ponto] };
    setEmAndamento({ pagina: numero, traco: tracoEmAndamento([ponto]) });
  };

  const tracoEmAndamento = (pontos: [number, number, number][]): Traco =>
    ferramenta === "marcatexto"
      ? { t: "marcatexto", cor: corMarcatexto, larg: larguraMarcatexto, p: pontos }
      : { t: "caneta", cor, larg: espessura, p: pontos };

  const mover = (numero: number) => (e: EventoDePonteiro<HTMLDivElement>) => {
    const atual = desenhando.current;
    if (!atual || atual.pagina !== numero || atual.ponteiro !== e.pointerId) return;
    const ponto = pontoDaPagina(e);
    if (ferramenta === "borracha") {
      apagarEm(numero, ponto);
      return;
    }
    if (atual.quadro) {
      const [x0, y0] = atual.pontos[0];
      setQuadro({
        pagina: numero,
        caixa: [
          Math.min(x0, ponto[0]),
          Math.min(y0, ponto[1]),
          Math.max(x0, ponto[0]),
          Math.max(y0, ponto[1]),
        ],
      });
      return;
    }
    if (atual.movendo) {
      const dx = ponto[0] - atual.movendo.de[0];
      const dy = ponto[1] - atual.movendo.de[1];
      // Sempre a partir do original: somar deslocamento em cima de deslocamento
      // acumula erro de arredondamento e o desenho escorrega.
      const alvos = new Set(selecao?.indices ?? []);
      historiarGesto(numero);
      aplicar(
        numero,
        atual.movendo.original.map((traco, i) => (alvos.has(i) ? deslocar(traco, dx, dy) : traco)),
      );
      return;
    }
    const ultimo = atual.pontos[atual.pontos.length - 1];
    if (ultimo && Math.hypot(ultimo[0] - ponto[0], ultimo[1] - ponto[1]) < 0.001) return;
    atual.pontos.push(ponto);
    setEmAndamento({ pagina: numero, traco: tracoEmAndamento([...atual.pontos]) });
  };

  const terminar = (numero: number) => (e: EventoDePonteiro<HTMLDivElement>) => {
    const atual = desenhando.current;
    if (!atual || atual.pagina !== numero || atual.ponteiro !== e.pointerId) return;
    desenhando.current = null;
    setEmAndamento(null);

    if (atual.quadro) {
      setQuadro(null);
      const [x0, y0] = atual.pontos[0];
      const [x, y] = pontoDaPagina(e);
      const area: Caixa = [Math.min(x0, x), Math.min(y0, y), Math.max(x0, x), Math.max(y0, y)];
      // Toque parado não é quadro: aí vale escolher o que está debaixo do dedo.
      if (area[2] - area[0] < 0.01 && area[3] - area[1] < 0.01) escolherNoPonto(numero, [x, y]);
      else escolherNaArea(numero, area);
      return;
    }
    if (atual.movendo) return; // o arrasto já foi aplicado e marcado para salvar
    if (atual.pontos.length === 0) return;
    const arredondado = atual.pontos.map(
      ([x, y, p]) => [Number(x.toFixed(4)), Number(y.toFixed(4)), Number(p.toFixed(2))] as [number, number, number],
    );
    guardar(numero, [...(atuais.current[numero] ?? []), tracoEmAndamento(arredondado)]);
  };

  const cancelar = (e: EventoDePonteiro<HTMLDivElement>) => {
    // O navegador tomou o gesto para si (rolagem, gesto do sistema). Sem isto o
    // traço fica preso e nenhum outro começa.
    if (desenhando.current?.ponteiro !== e.pointerId) return;
    desenhando.current = null;
    setEmAndamento(null);
    setQuadro(null);
  };

  const desfazer = () => {
    const passo = historico.current.pop();
    if (!passo) return;
    refeitos.current.push({ pagina: passo.pagina, antes: atuais.current[passo.pagina] ?? [] });
    setTracos((tudo) => ({ ...tudo, [passo.pagina]: passo.antes }));
    setSelecao(null); // os índices escolhidos não valem para a lista de antes
    marcarSuja(passo.pagina);
  };

  const refazer = () => {
    const passo = refeitos.current.pop();
    if (!passo) return;
    historico.current.push({ pagina: passo.pagina, antes: atuais.current[passo.pagina] ?? [] });
    setTracos((tudo) => ({ ...tudo, [passo.pagina]: passo.antes }));
    setSelecao(null);
    marcarSuja(passo.pagina);
  };

  // Cada ferramenta tem sua régua de tamanho; a barra mostra a da que está na mão.
  const tamanhos =
    ferramenta === "caneta"
      ? { rotulo: "Espessura", valores: ESPESSURAS, valor: espessura, aoTrocar: setEspessura }
      : ferramenta === "marcatexto"
        ? {
            rotulo: "Largura",
            valores: LARGURAS_MARCATEXTO,
            valor: larguraMarcatexto,
            aoTrocar: setLarguraMarcatexto,
          }
        : ferramenta === "borracha"
          ? {
              rotulo: "Tamanho da borracha",
              valores: RAIOS_DA_BORRACHA,
              valor: raioDaBorracha,
              aoTrocar: setRaioDaBorracha,
            }
          : null;

  const foco = visiveis.size ? Math.min(...visiveis) : 1;
  const total = documento?.numPages ?? 0;
  const numeros = useMemo(() => Array.from({ length: total }, (_, i) => i + 1), [total]);
  const escala = base * zoom;

  return (
    <div
      ref={caixa}
      className={
        cheia ? "fixed inset-0 z-50 flex flex-col bg-canvas" : "flex h-[calc(100dvh-3.5rem)] flex-col"
      }
    >
      <Barra
        ferramenta={ferramenta}
        aoTrocarFerramenta={(f) => {
          ferramentaEscolhida(f);
          fecharTexto(true); // trocar de ferramenta guarda o que estava escrito
          setSelecao(null);
        }}
        cor={ferramenta === "marcatexto" ? corMarcatexto : cor}
        cores={ferramenta === "marcatexto" ? CORES_MARCATEXTO : CORES}
        aoTrocarCor={ferramenta === "marcatexto" ? setCorMarcatexto : setCor}
        tamanhos={tamanhos}
        aoDesfazer={desfazer}
        aoRefazer={refazer}
        zoom={zoom}
        aoZoom={setZoom}
        pagina={pagina}
        total={total}
        cheia={cheia}
        aoTelaCheia={alternarTelaCheia}
        salvando={salvando}
        salvoEm={salvoEm}
      />

      {erro && (
        <div className="px-4 pt-3">
          <Aviso tom="erro">{erro}</Aviso>
        </div>
      )}
      {previa && (
        <div className="px-4 pt-3">
          <Aviso tom="info">{AVISO_DA_PREVIA} O que você riscar some ao sair; o aluno tem as marcações salvas.</Aviso>
        </div>
      )}

      <div
        ref={rolagem}
        className="flex-1 overflow-auto overscroll-contain bg-canvas px-3 py-4"
        // Caneta na tela: o toque para de rolar. É a outra metade do palm
        // rejection — sem isto a mão apoiada arrasta a página no meio da frase.
        style={marcando && canetaPerto ? { touchAction: "none" } : undefined}
      >
        <div className="flex w-fit min-w-full flex-col items-center gap-4">
          {!documento && !erro && <p className="py-12 text-[15px] text-suave">Abrindo o material…</p>}
          {documento &&
            numeros.map((numero) => {
              // Janela curta em volta da página em foco. Vale mais do que confiar
              // no observador: enquanto ele não mediu nada, tudo parece visível.
              const desenhar = numero >= foco - PAGINAS_VIZINHAS && numero <= foco + PAGINAS_VIZINHAS + 1;
              return (
                <div
                  key={numero}
                  data-pagina={numero}
                  style={
                    dimensoes && !desenhar
                      ? { width: dimensoes.largura, height: dimensoes.altura }
                      : undefined
                  }
                >
                  <Pagina
                    documento={documento}
                    numero={numero}
                    escala={escala}
                    desenhar={desenhar}
                    tracos={tracos[numero] ?? []}
                    emAndamento={emAndamento?.pagina === numero ? emAndamento.traco : null}
                    quadro={quadro?.pagina === numero ? quadro.caixa : null}
                    selecionado={selecao?.pagina === numero ? caixaDaSelecao : null}
                    escrevendo={
                      escrevendo?.pagina === numero
                        ? { chave: escrevendo.id, x: escrevendo.x, y: escrevendo.y, txt: escrevendo.txt, cor }
                        : null
                    }
                    aoEscrever={(txt) => setEscrevendo((c) => (c ? { ...c, txt } : c))}
                    aoFecharTexto={() => fecharTexto(true)}
                    aoDesistirDoTexto={() => fecharTexto(false)}
                    aoMedir={setDimensoes}
                    onPointerDown={comecar(numero)}
                    onPointerMove={mover(numero)}
                    onPointerUp={terminar(numero)}
                    onPointerCancel={cancelar}
                    // Solta o traço se a página sumir debaixo dele: um traço
                    // preso aqui trava todos os próximos.
                    onLostPointerCapture={cancelar}
                  />
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}

// --- barra de ferramentas ----------------------------------------------------

// Ícones desenhados à mão aqui mesmo: são seis, e uma biblioteca inteira para
// seis desenhos sairia mais cara que o traço. Todos no mesmo molde — 24×24,
// contorno de 1.8 na cor do texto —, para lerem como uma família só.
function Icone({ nome, className = "size-5" }: { nome: string; className?: string }) {
  const traços: Record<string, ReactNode> = {
    mao: (
      <>
        <path d="M9 11V6.2a1.5 1.5 0 0 1 3 0V11" />
        <path d="M12 11V5.2a1.5 1.5 0 0 1 3 0V11" />
        <path d="M15 11.5V7.2a1.5 1.5 0 0 1 3 0V14" />
        <path d="M6 13.5v-3a1.5 1.5 0 0 1 3 0V11" />
        <path d="M6 13.5v1.8a6.5 6.5 0 0 0 6.5 6.5h1A4.5 4.5 0 0 0 18 17.3V14" />
      </>
    ),
    caneta: (
      <>
        <path d="M4 20.5l1-4L16 5.5a2.1 2.1 0 0 1 3 3L8 19.5l-4 1z" />
        <path d="M14.5 7l3 3" />
      </>
    ),
    marcatexto: (
      <>
        <path d="M5 15.5l6.5-6.5 4 4-6.5 6.5H5v-4z" />
        <path d="M13.5 7l4 4" />
        <path d="M4 21.2h16" strokeWidth="3" />
      </>
    ),
    texto: (
      <>
        <path d="M5 7V4.5h14V7" />
        <path d="M12 4.5v15" />
        <path d="M8.5 19.5h7" />
      </>
    ),
    borracha: (
      <>
        <path d="M13.2 4.8 4.6 13.4a2 2 0 0 0 0 2.9l3.1 3.1h4.6l8.1-8.1a2 2 0 0 0 0-2.9l-3.2-3.2a2 2 0 0 0-3 0z" />
        <path d="M9 9l6.2 6.2" />
        <path d="M12.3 19.4H21" />
      </>
    ),
    selecao: (
      <>
        <rect x="3.4" y="3.4" width="17.2" height="17.2" rx="2.2" strokeDasharray="4 3.2" />
        <path d="M10 10l5.5 2.2-2.3 1 1.5 2.6" />
      </>
    ),
    desfazer: (
      <>
        <path d="M9.5 14.5 4.5 9.5l5-5" />
        <path d="M4.5 9.5h9a6 6 0 0 1 0 12h-2.5" />
      </>
    ),
    refazer: (
      <>
        <path d="M14.5 14.5l5-5-5-5" />
        <path d="M19.5 9.5h-9a6 6 0 0 0 0 12H13" />
      </>
    ),
    telaCheia: (
      <>
        <path d="M4 9.5V4h5.5" />
        <path d="M20 9.5V4h-5.5" />
        <path d="M4 14.5V20h5.5" />
        <path d="M20 14.5V20h-5.5" />
      </>
    ),
    sairDaTelaCheia: (
      <>
        <path d="M9.5 4v5.5H4" />
        <path d="M14.5 4v5.5H20" />
        <path d="M9.5 20v-5.5H4" />
        <path d="M14.5 20v-5.5H20" />
      </>
    ),
  };
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {traços[nome]}
    </svg>
  );
}

const FERRAMENTAS: { valor: Ferramenta; rotulo: string; icone: string }[] = [
  { valor: "mao", rotulo: "Mão", icone: "mao" },
  { valor: "caneta", rotulo: "Caneta", icone: "caneta" },
  { valor: "marcatexto", rotulo: "Marca-texto", icone: "marcatexto" },
  { valor: "texto", rotulo: "Texto", icone: "texto" },
  { valor: "borracha", rotulo: "Borracha", icone: "borracha" },
  { valor: "selecao", rotulo: "Seleção", icone: "selecao" },
];

type Tamanhos = { rotulo: string; valores: number[]; valor: number; aoTrocar: (v: number) => void };

function Barra({
  ferramenta,
  aoTrocarFerramenta,
  cor,
  cores,
  aoTrocarCor,
  tamanhos,
  aoDesfazer,
  aoRefazer,
  zoom,
  aoZoom,
  pagina,
  total,
  cheia,
  aoTelaCheia,
  salvando,
  salvoEm,
}: {
  ferramenta: Ferramenta;
  aoTrocarFerramenta: (f: Ferramenta) => void;
  cor: string;
  cores: string[];
  aoTrocarCor: (c: string) => void;
  tamanhos: Tamanhos | null;
  aoDesfazer: () => void;
  aoRefazer: () => void;
  zoom: number;
  aoZoom: (z: number) => void;
  pagina: number;
  total: number;
  cheia: boolean;
  aoTelaCheia: () => void;
  salvando: boolean;
  salvoEm: Date | null;
}) {
  const risca = ferramenta === "caneta" || ferramenta === "marcatexto" || ferramenta === "texto";
  const previa = useNaPrevia();
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-borda bg-papel px-3 py-2">
      <div role="radiogroup" aria-label="Ferramenta" className="flex gap-1">
        {FERRAMENTAS.map((f) => (
          <button
            key={f.valor}
            type="button"
            role="radio"
            aria-checked={ferramenta === f.valor}
            // O nome sai da tela mas não do botão: é o que o leitor de tela lê
            // e o que aparece ao parar o mouse em cima.
            aria-label={f.rotulo}
            title={f.rotulo}
            onClick={() => aoTrocarFerramenta(f.valor)}
            className={`flex size-10 items-center justify-center rounded-full transition-colors ${
              ferramenta === f.valor ? "bg-acento text-white" : "text-suave hover:bg-canvas hover:text-tinta"
            }`}
          >
            <Icone nome={f.icone} />
          </button>
        ))}
      </div>

      {risca && (
        <div role="radiogroup" aria-label="Cor" className="flex gap-1.5">
          {cores.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={cor === c}
              aria-label={`Cor ${c}`}
              onClick={() => aoTrocarCor(c)}
              style={{ background: c }}
              className={`size-6 rounded-full border-2 ${cor === c ? "border-tinta" : "border-transparent"}`}
            />
          ))}
        </div>
      )}

      {tamanhos && (
        <div role="radiogroup" aria-label={tamanhos.rotulo} className="flex items-center gap-1">
          {tamanhos.valores.map((v, i) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={tamanhos.valor === v}
              aria-label={`${tamanhos.rotulo} ${i + 1} de ${tamanhos.valores.length}`}
              onClick={() => tamanhos.aoTrocar(v)}
              className={`flex size-7 items-center justify-center rounded-full ${tamanhos.valor === v ? "bg-lilas" : "hover:bg-canvas"}`}
            >
              <span
                className="rounded-full bg-tinta"
                style={{ width: 3 + i * 3, height: 3 + i * 3 }}
              />
            </button>
          ))}
        </div>
      )}

      <div className="flex gap-1">
        <button type="button" onClick={aoDesfazer} aria-label="Desfazer" title="Desfazer"
          className="flex size-10 items-center justify-center rounded-full text-suave hover:bg-canvas hover:text-tinta">
          <Icone nome="desfazer" />
        </button>
        <button type="button" onClick={aoRefazer} aria-label="Refazer" title="Refazer"
          className="flex size-10 items-center justify-center rounded-full text-suave hover:bg-canvas hover:text-tinta">
          <Icone nome="refazer" />
        </button>
      </div>

      <div className="flex items-center gap-1">
        <button type="button" aria-label="Diminuir" onClick={() => aoZoom(Math.max(0.5, Number((zoom - 0.25).toFixed(2))))} className="size-7 rounded-full text-lg text-suave hover:bg-canvas">
          −
        </button>
        <span className="w-12 text-center text-sm tabular-nums text-suave">{Math.round(zoom * 100)}%</span>
        <button type="button" aria-label="Aumentar" onClick={() => aoZoom(Math.min(3, Number((zoom + 0.25).toFixed(2))))} className="size-7 rounded-full text-lg text-suave hover:bg-canvas">
          +
        </button>
      </div>

      <button
        type="button"
        aria-pressed={cheia}
        aria-label={cheia ? "Sair da tela cheia" : "Tela cheia"}
        title={cheia ? "Sair da tela cheia" : "Tela cheia"}
        onClick={aoTelaCheia}
        className="flex size-10 items-center justify-center rounded-full text-suave hover:bg-canvas hover:text-tinta"
      >
        <Icone nome={cheia ? "sairDaTelaCheia" : "telaCheia"} />
      </button>

      <p className="ml-auto flex items-center gap-3 text-[13px] text-suave">
        <span className="tabular-nums">
          Página {pagina}
          {total ? ` de ${total}` : ""}
        </span>
        <span aria-live="polite">
          {previa ? "Não é gravado" : salvando ? "Salvando…" : salvoEm ? `Salvo ${salvoEm.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "Tudo salvo"}
        </span>
      </p>
    </div>
  );
}

// A caixa nasce onde a pessoa tocou, do tamanho e da cor que o texto vai ter, e
// some deixando a anotação no mesmo lugar — nada de campo no rodapé.
function CaixaDeTexto({
  x,
  y,
  tamanho,
  cor,
  texto,
  aoEscrever,
  aoFechar,
  aoDesistir,
}: {
  x: number;
  y: number;
  tamanho: number;
  cor: string;
  texto: string;
  aoEscrever: (txt: string) => void;
  aoFechar: () => void;
  aoDesistir: () => void;
}) {
  return (
    <form
      className="absolute z-10"
      // O SVG desenha o texto sobre a linha de base; a caixa sobe para a letra
      // cair onde o dedo encostou.
      style={{ left: x, top: y, transform: "translateY(-0.85em)" }}
      onPointerDown={(e) => e.stopPropagation()}
      onSubmit={(e) => {
        e.preventDefault();
        aoFechar();
      }}
    >
      <input
        autoFocus
        value={texto}
        onChange={(e) => aoEscrever(e.target.value)}
        onBlur={aoFechar}
        onKeyDown={(e) => {
          // Enter fecha aqui mesmo: em formulário de um campo só, o envio
          // implícito do navegador é promessa que nem todo teclado cumpre.
          if (e.key === "Enter") {
            e.preventDefault();
            aoFechar();
          }
          if (e.key === "Escape") aoDesistir();
        }}
        placeholder="Escreva aqui"
        aria-label="Texto da anotação"
        style={{ fontSize: tamanho, color: cor, width: `${Math.max(10, texto.length + 6)}ch` }}
        className="rounded border border-acento bg-papel/95 px-1 py-0.5 leading-tight shadow-suave outline-none"
      />
    </form>
  );
}
