// Avatar do aluno. A cabeça desce quatro linhas quando ele se senta.
import { alfabeto, batons, camadas, cortes, fixas, iris, peles, cabelos, camisetas } from "./avatar-desenho";

export type Lugar = "ROUPA" | "ROSTO" | "CABECA" | "MESA";
export type Edicao = "PADRAO" | "VETERANO" | "CHAMA";

/** Sentado: à mesa da sala, com o objeto em cima dela. Em pé: no guarda-roupa, o objeto ao lado. */
export type Pose = "sentado" | "em-pe";

export type Visual = {
  pele: string;
  cabelo: string;
  cor_cabelo: string;
  cor_camiseta: string;
  roupa: string;
  rosto?: string | null;
  cabeca?: string | null;
  mesa: string;
} & Partial<Record<ParteDoRosto | "cor_olhos" | "batom", string | null>>;

/** O que se escolhe no rosto, livre desde o primeiro dia. Vazio: o rosto do começo. */
export type ParteDoRosto = "olhos" | "sobrancelha" | "boca" | "barba" | "marca" | "brinco";

/** Os ids são os mesmos de GuardaRoupa.java. Nas três primeiras, a opção de cima é a padrão. */
export const ROSTO: Record<ParteDoRosto, Record<string, string>> = {
  olhos: { normal: "Padrão", cilios: "Com cílios", gatinho: "Delineado gatinho", brilhantes: "Brilhantes", serenos: "Serenos", sorrindo: "Sorrindo" },
  sobrancelha: { grossa: "Grossa", fina: "Fina", arqueada: "Arqueada", reta: "Reta" },
  boca: { sorriso: "Sorriso", discreta: "Sorriso discreto", cheia: "Lábios cheios", aberta: "Risada", seria: "Séria" },
  barba: { rala: "Por fazer", bigode: "Bigode", cavanhaque: "Cavanhaque", cheia: "Cheia" },
  marca: { corada: "Bochecha corada", sardas: "Sardas", pinta: "Pinta", curativo: "Curativo" },
  brinco: { ponto: "Ponto de luz", argola: "Argola", pedra: "Pedrinha" },
};

export const VISUAL_INICIAL: Visual = { pele: "p3", cabelo: "curto", cor_cabelo: "castanho", cor_camiseta: "lilas", roupa: "camiseta", rosto: null, cabeca: null, mesa: "livro" };

export const LARGURA = 64;
export const ALTURA = 96;
export const ALTURA_DO_RETRATO = 44;

export const IDS_DAS_PECAS: Record<Lugar, string[]> = {
  ROUPA: ["camiseta", "jaleco", "moletom", "jaqueta"],
  ROSTO: ["oculos-de-protecao", "oculos-redondos", "oculos-escuros"],
  CABECA: ["fone", "gorro", "bone", "cartola", "capelo"],
  MESA: ["livro", "bequer", "planta", "caneca", "luminaria", "balao", "gato"],
};

function amostras(rampas: Record<string, string[]>): Record<string, [string, string]> {
  const pares: Record<string, [string, string]> = {};
  for (const [id, [base, sombra]] of Object.entries(rampas)) pares[id] = [base, sombra];
  return pares;
}

export const PELES = amostras(peles);
export const CORES_DO_CABELO = amostras(cabelos);
export const CORES_DA_CAMISETA = amostras(camisetas);
/** A cor do meio é a que se vê no olho e no lábio. */
export const CORES_DOS_OLHOS: Record<string, string> = Object.fromEntries(Object.entries(iris).map(([id, r]) => [id, r[1]]));
export const BATONS: Record<string, string> = Object.fromEntries(Object.entries(batons).map(([id, r]) => [id, r[1]]));

export function lerPeca(valor: string | null | undefined): { id: string; edicao: Edicao } | null {
  if (!valor) return null;
  const [id, edicao] = valor.split(":");
  return { id, edicao: (edicao?.toUpperCase() as Edicao) || "PADRAO" };
}

export function escreverPeca(id: string, edicao: Edicao): string {
  return edicao === "PADRAO" ? id : `${id}:${edicao.toLowerCase()}`;
}

/** Um retângulo da pintura: pixels vizinhos da mesma cor viram um só. */
export type Pincelada = { x: number; y: number; w: number; cor: string };

function rampa(tabela: Record<string, string[]>, id: string, padrao: string) {
  return Object.prototype.hasOwnProperty.call(tabela, id) ? tabela[id] : tabela[padrao];
}

function paleta(pele: string, cabelo: string, camiseta: string, olhos = "castanho", batom = "") {
  const daPele = rampa(peles, pele, "p3");
  // Sem batom, a boca fica com o tom da própria pele: linha, sombra e luz.
  const labios = Object.prototype.hasOwnProperty.call(batons, batom) ? batons[batom] : [daPele[6], daPele[1], daPele[5]];
  return ["", ...daPele, ...rampa(cabelos, cabelo, "castanho"), ...rampa(camisetas, camiseta, "lilas"),
    ...rampa(iris, olhos, "castanho"), ...labios, ...fixas];
}

// Cada camada é lida uma vez: posição, largura e índice da cor de cada traço.
const lidas = new Map<string, number[]>();

function camada(nome: string): number[] | undefined {
  const pronta = lidas.get(nome);
  if (pronta) return pronta;
  const texto = Object.prototype.hasOwnProperty.call(camadas, nome) ? camadas[nome] : undefined;
  if (texto === undefined) return undefined;
  let i = 0;
  const numero = () => {
    const c = texto[i++];
    return c === "~" ? alfabeto.indexOf(texto[i++]) * 80 + alfabeto.indexOf(texto[i++]) : alfabeto.indexOf(c);
  };
  const dados: number[] = [];
  let lugar = 0;
  while (i < texto.length) {
    lugar += numero();
    const largura = numero();
    dados.push(lugar, largura, numero());
    lugar += largura;
  }
  lidas.set(nome, dados);
  return dados;
}

// O catálogo também permite pintar só o cabelo numa grade do site.
type Grade = (string | null)[][];
type Cabelo = { rotulo: string; tras?: (g: Grade, h: string, hs: string) => void; frente: (g: Grade, h: string, hs: string) => void };

function cabelo(id: string, rotulo: string): Cabelo {
  function parte(nome: string) {
    return (g: Grade, h: string, hs: string) => {
      const dados = camada(nome + "/" + id);
      if (!dados) return;
      const tom = Object.keys(cabelos).find(k => cabelos[k][0] === h);
      const cores = paleta("p3", tom ?? "castanho", "lilas");
      const inicio = 1 + peles.p3.length;
      cores[inicio] = h;
      cores[inicio + 1] = hs;
      for (let i = 0; i < dados.length; i += 3) {
        const x = dados[i] % LARGURA;
        g[Math.floor(dados[i] / LARGURA)]?.fill(cores[dados[i + 2]], x, x + dados[i + 1]);
      }
    };
  }
  const opcao: Cabelo = { rotulo, frente: parte("frente") };
  if (camadas["tras/" + id]) opcao.tras = parte("tras");
  return opcao;
}

export const CABELOS: Record<string, Cabelo> = {
  curto: cabelo("curto", "Curto"),
  franja: cabelo("franja", "Chanel com franja"),
  longo: cabelo("longo", "Longo"),
  trancas: cabelo("trancas", "Tranças"),
  cacheado: cabelo("cacheado", "Cacheado"),
  coque: cabelo("coque", "Coque"),
  raspado: cabelo("raspado", "Raspado"),
  black: cabelo("black", "Black power"),
};

function chave(valor?: string | null): string {
  if (!valor || !valor.includes(":")) return valor ?? "";
  const item = lerPeca(valor)!;
  const ed = item.edicao;
  return ed === "VETERANO" || ed === "CHAMA" ? escreverPeca(item.id, ed) : item.id;
}

// Sob o chapéu, o cabelo volumoso sai arredondado: quanto some de cada lado, linha a linha.
const OMBRO_DO_CABELO = [14, 11, 9, 8];
const CONTORNO = paleta("p3", "castanho", "lilas").indexOf("#211933");

// Cada chamada tem sua própria tela. Só os trechos visíveis viram pinceladas.
function compor(v: Visual | null, pose: Pose): Pincelada[] {
  const tela = new Uint16Array(LARGURA * ALTURA);
  function pintar(nome: string, dy = 0, corte = 0, dx = 0) {
    const dados = camada(nome);
    if (!dados) return;
    const deslocamento = dy * LARGURA + dx;
    for (let i = 0; i < dados.length; i += 3) {
      const abaixo = Math.floor(dados[i] / LARGURA) - corte;
      if (abaixo < 0) continue;
      const inicio = dados[i] + deslocamento;
      // No chão, corte na borda direita sem invadir a linha seguinte.
      const largura = dx ? Math.min(dados[i + 1], LARGURA - dados[i] % LARGURA - dx) : dados[i + 1];
      const fim = inicio + largura;
      const cor = dados[i + 2];
      const margem = corte ? OMBRO_DO_CABELO[abaixo] : undefined;
      for (let j = inicio; j < fim; j++) {
        if (margem === undefined) {
          tela[j] = cor;
          continue;
        }
        const x = j % LARGURA;
        const borda = Math.min(x, LARGURA - 1 - x);
        if (borda >= margem) tela[j] = abaixo === 0 || borda === margem ? CONTORNO : cor;
      }
    }
  }

  const sentado = pose === "sentado";
  if (sentado) pintar("cadeira");
  if (v) {
    const dy = sentado ? 4 : 0;
    const roupa = pose + "/" + chave(v.roupa);
    const cabelo = chave(v.cabelo);
    const chapeu = chave(v.cabeca);
    const corte = cortes[chapeu] ?? 0;
    pintar("tras/" + cabelo, dy, corte);
    if (!sentado) pintar("pernas");
    pintar("roupa/" + roupa);
    pintar("pescoco", dy);
    if (sentado) {
      pintar("mesa");
      pintar("caderno");
    }
    pintar("mangas/" + roupa);
    pintar(sentado ? "maos_sentado" : "maos_em_pe");
    pintar("cabeca", dy);
    pintar("marca/" + (v.marca ?? ""), dy);
    pintar("sobrancelha/" + (v.sobrancelha || "grossa"), dy);
    pintar("olhos/" + (v.olhos || "normal"), dy);
    pintar("barba/" + (v.barba ?? ""), dy);
    pintar("boca/" + (v.boca || "sorriso"), dy);
    pintar("frente/" + cabelo, dy, corte);
    pintar("brinco/" + (v.brinco ?? ""), dy);
    pintar("rosto/" + chave(v.rosto), dy);
    pintar("chapeu/" + chapeu, dy);
    pintar("objeto/" + chave(v.mesa), sentado ? 0 : 27, 0, sentado ? 0 : 4);
  } else {
    pintar("mesa");
  }

  const cores = v ? paleta(v.pele, v.cor_cabelo, v.cor_camiseta, v.cor_olhos ?? undefined, v.batom ?? undefined) : paleta("p3", "castanho", "lilas");
  const resultado: Pincelada[] = [];
  for (let y = 0; y < ALTURA; y++) {
    const linha = y * LARGURA;
    let x = 0;
    while (x < LARGURA) {
      const inicio = x;
      const cor = tela[linha + x++];
      while (x < LARGURA && tela[linha + x] === cor) x++;
      if (cor) resultado.push({ x: inicio, y, w: x - inicio, cor: cores[cor] });
    }
  }
  return resultado;
}

export function pincelar(v: Visual, pose: Pose = "sentado"): Pincelada[] {
  return compor(v, pose);
}

export function pincelarCarteira(): Pincelada[] {
  return compor(null, "sentado");
}
