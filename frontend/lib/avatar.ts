// O avatar do aluno, em pixel art: 32 x 48, de frente, no estilo chibi (cabeça grande). Aprovado
// com o Eduardo em 13/12/2026, no lugar do boneco de 32 x 24.
//
// Desenhado por código, em camadas, na ordem: cabelo de trás, corpo, roupa, rosto, cabelo da
// frente, óculos, cabeça, o objeto (mesa) e a mesa da sala. O contorno escuro sai sozinho: todo
// pixel vazio encostado num desenhado fica escuro. Brilhos, bolhas e vapor vêm depois do contorno.
//
// As regras de quem ganha o quê moram no backend (GuardaRoupa.java); aqui só o desenho. Peça nova
// entra nos dois lugares, com o mesmo id. As edições Veterano e Chama trocam a paleta da peça e
// põem um brilho ao lado do avatar.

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
};

export const VISUAL_INICIAL: Visual = { pele: "p3", cabelo: "curto", cor_cabelo: "castanho", cor_camiseta: "lilas", roupa: "camiseta", rosto: null, cabeca: null, mesa: "livro" };

export const LARGURA = 32;
export const ALTURA = 48;

const CONTORNO = "#2b2140";

// --- paletas livres (desde o primeiro dia) -------------------------------------------------------

export const PELES: Record<string, [string, string]> = {
  p1: ["#fde0c7", "#f1c4a3"],
  p2: ["#f5cba0", "#e2b085"],
  p3: ["#e3a97c", "#cc9061"],
  p4: ["#c68653", "#a96d40"],
  p5: ["#9a5f35", "#7e4b28"],
  p6: ["#6b3f22", "#55311a"],
};

export const CORES_DO_CABELO: Record<string, [string, string]> = {
  preto: ["#2b2b33", "#17171d"],
  castanho: ["#6b4226", "#4e2f1a"],
  ruivo: ["#c2552b", "#94401f"],
  loiro: ["#e8c15a", "#c79f3b"],
  grisalho: ["#b8b8c0", "#8e8e98"],
  azul: ["#3f7be0", "#2c5bb0"],
  rosa: ["#f08bb8", "#c9679a"],
  verde: ["#3fae74", "#2d8556"],
};

export const CORES_DA_CAMISETA: Record<string, [string, string]> = {
  lilas: ["#8b6cf0", "#6c4fd1"],
  azul: ["#3b82f6", "#2563c9"],
  verde: ["#22a06b", "#178553"],
  amarelo: ["#f5b300", "#d69a00"],
  vermelho: ["#e5484d", "#c13338"],
  cinza: ["#8a8fa3", "#6c7184"],
  preto: ["#34313f", "#22202b"],
  rosa: ["#ec6fae", "#cc5591"],
};

// --- a tela e os pincéis -------------------------------------------------------------------------

type Grade = (string | null)[][];

/** A tela: `solido` ganha contorno; `efeito` (brilho, bolha, vapor) é pintado por cima, sem. */
type Tela = { solido: Grade; efeito: Grade };

function grade(): Grade {
  return Array.from({ length: ALTURA }, () => Array<string | null>(LARGURA).fill(null));
}

function px(g: Grade, x: number, y: number, c: string | null) {
  if (x >= 0 && x < LARGURA && y >= 0 && y < ALTURA) g[y][x] = c;
}

function ret(g: Grade, x: number, y: number, w: number, h: number, c: string | null) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(g, x + i, y + j, c);
}

/** Retângulo de cantos redondos: os pixels fora do raio ficam de fora. */
function redondo(g: Grade, x: number, y: number, w: number, h: number, r: number, c: string) {
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const dx = i < r ? r - i - 0.5 : i >= w - r ? i - (w - r) + 0.5 : 0;
      const dy = j < r ? r - j - 0.5 : j >= h - r ? j - (h - r) + 0.5 : 0;
      if (dx * dx + dy * dy <= r * r) px(g, x + i, y + j, c);
    }
}

/** Um mapa de caracteres (ponto = vazio) a partir de (x, y). */
function mapa(g: Grade, x: number, y: number, linhas: string[], cores: Record<string, string>) {
  linhas.forEach((linha, j) => [...linha].forEach((ch, i) => ch !== "." && cores[ch] && px(g, x + i, y + j, cores[ch])));
}

// --- as peças: cada edição troca a paleta --------------------------------------------------------

type Paleta = Record<string, string>;

/** Peça do guarda-roupa: a paleta de cada edição e como se pinta. */
type Peca = { cores: Record<Edicao, Paleta>; pintar: (t: Tela, c: Paleta, v: Contexto) => void };

type Contexto = { pele: [string, string]; camiseta: [string, string]; pose: Pose; cabeloComprido: boolean };

const VETERANO = { a: "#26345e", as: "#1a2444", d: "#f6c445", ds: "#c99a2e" };
const CHAMA = { a: "#ff8a3d", as: "#e0641a", d: "#ffd166", ds: "#f2a93b" };

function edicoes(padrao: Paleta, veterano: Paleta, chama: Paleta): Record<Edicao, Paleta> {
  return { PADRAO: padrao, VETERANO: { ...padrao, ...veterano }, CHAMA: { ...padrao, ...chama } };
}

// O tronco e os braços: a base de toda roupa.
function tronco(g: Grade, base: string, sombra: string, pele: [string, string]) {
  redondo(g, 9, 24, 14, 13, 3, base);
  ret(g, 19, 25, 3, 11, sombra);
  ret(g, 7, 25, 2, 9, base);
  ret(g, 23, 25, 2, 9, sombra);
  ret(g, 14, 24, 4, 1, pele[1]);
}

const ROUPAS: Record<string, Peca> = {
  camiseta: {
    cores: edicoes({}, { c: VETERANO.a, cs: VETERANO.as, d: VETERANO.d }, { c: CHAMA.a, cs: CHAMA.as, d: CHAMA.d }),
    pintar: ({ solido }, c, v) => {
      tronco(solido, c.c ?? v.camiseta[0], c.cs ?? v.camiseta[1], v.pele);
      if (c.d) ret(solido, 12, 28, 8, 1, c.d);
    },
  },
  jaleco: {
    cores: edicoes({ b: "#f7f7fb", bs: "#d6d3e3", caneta: "#2060d0" }, { b: VETERANO.a, bs: VETERANO.as, caneta: VETERANO.d }, { b: "#fff1e0", bs: "#ffc98a", caneta: CHAMA.as }),
    pintar: ({ solido: g }, c, v) => {
      tronco(g, v.camiseta[0], v.camiseta[1], v.pele);
      redondo(g, 8, 24, 16, 15, 3, c.b);
      ret(g, 7, 25, 2, 9, c.b);
      ret(g, 23, 25, 2, 9, c.bs);
      ret(g, 20, 26, 3, 12, c.bs);
      ret(g, 14, 24, 4, 9, v.camiseta[0]); // a camiseta aparecendo na abertura
      ret(g, 15, 33, 2, 6, c.bs);
      ret(g, 13, 24, 1, 5, c.bs); // a gola
      ret(g, 18, 24, 1, 5, c.bs);
      ret(g, 10, 31, 3, 1, c.bs); // os bolsos
      ret(g, 19, 31, 3, 1, c.bs);
      ret(g, 11, 27, 1, 4, c.caneta);
    },
  },
  moletom: {
    cores: edicoes({ m: "#5b6478", ms: "#454c5d", cordao: "#f4f1fa" }, { m: VETERANO.a, ms: VETERANO.as, cordao: VETERANO.d }, { m: CHAMA.a, ms: CHAMA.as, cordao: CHAMA.d }),
    pintar: ({ solido: g }, c, v) => {
      redondo(g, 9, 21, 14, 5, 2, c.ms); // o capuz caído atrás do pescoço
      redondo(g, 8, 24, 16, 14, 3, c.m);
      ret(g, 7, 25, 2, 9, c.m);
      ret(g, 23, 25, 2, 9, c.ms);
      ret(g, 20, 26, 3, 11, c.ms);
      ret(g, 13, 24, 6, 2, v.pele[1]);
      ret(g, 13, 26, 1, 4, c.cordao);
      ret(g, 18, 26, 1, 4, c.cordao);
      ret(g, 11, 32, 10, 3, c.ms); // o bolso canguru
    },
  },
  jaqueta: {
    cores: edicoes({ j: "#3a5a8c", js: "#2c4670", z: "#c9ced8" }, { j: "#3b2a1e", js: "#2a1d14", z: VETERANO.d }, { j: "#1f1f24", js: "#141418", z: CHAMA.a }),
    pintar: ({ solido: g }, c, v) => {
      tronco(g, v.camiseta[0], v.camiseta[1], v.pele);
      redondo(g, 8, 24, 16, 15, 3, c.j);
      ret(g, 7, 25, 2, 9, c.j);
      ret(g, 23, 25, 2, 9, c.js);
      ret(g, 20, 26, 3, 12, c.js);
      ret(g, 14, 24, 4, 7, v.camiseta[0]); // a camiseta por baixo
      ret(g, 12, 24, 2, 3, c.js); // a gola virada
      ret(g, 18, 24, 2, 3, c.js);
      ret(g, 15, 31, 2, 8, c.z); // o zíper
      ret(g, 7, 32, 2, 1, c.js); // o punho
      ret(g, 23, 32, 2, 1, c.js);
    },
  },
};

/** Os olhos, para repintar por cima das armações claras. */
function olhos(g: Grade) {
  ret(g, 11, 14, 3, 4, CONTORNO);
  ret(g, 18, 14, 3, 4, CONTORNO);
  px(g, 11, 14, "#ffffff");
  px(g, 18, 14, "#ffffff");
}

const ROSTOS: Record<string, Peca> = {
  "oculos-de-protecao": {
    cores: edicoes({ f: "#4b5563", l: "#bfe3ff", e: "#3b3b48" }, { f: VETERANO.ds, e: VETERANO.a }, { f: CHAMA.as, l: "#ffe8a3" }),
    pintar: ({ solido: g }, c) => {
      ret(g, 6, 14, 20, 2, c.e); // o elástico
      redondo(g, 9, 12, 7, 7, 2, c.f);
      redondo(g, 16, 12, 7, 7, 2, c.f);
      ret(g, 10, 13, 5, 5, c.l);
      ret(g, 17, 13, 5, 5, c.l);
      olhos(g);
    },
  },
  "oculos-redondos": {
    cores: edicoes({ f: "#2b2140" }, { f: VETERANO.ds }, { f: CHAMA.as }),
    pintar: ({ solido: g }, c) => {
      for (const x0 of [10, 17]) {
        ret(g, x0, 13, 5, 1, c.f);
        ret(g, x0, 18, 5, 1, c.f);
        ret(g, x0 - 1, 14, 1, 4, c.f);
        ret(g, x0 + 5, 14, 1, 4, c.f);
      }
      ret(g, 15, 15, 2, 1, c.f);
    },
  },
  "oculos-escuros": {
    cores: edicoes({ f: "#17171d", l: "#2b2b38", r: "#9aa4b5" }, { f: VETERANO.ds, l: "#1a1a24" }, { f: "#7a2a08", l: "#c2410c", r: CHAMA.d }),
    pintar: ({ solido: g }, c) => {
      ret(g, 8, 13, 16, 1, c.f);
      redondo(g, 9, 13, 6, 5, 2, c.l);
      redondo(g, 17, 13, 6, 5, 2, c.l);
      px(g, 10, 14, c.r);
      px(g, 18, 14, c.r);
      ret(g, 15, 14, 2, 1, c.f);
    },
  },
};

const CABECAS: Record<string, Peca> = {
  fone: {
    cores: edicoes({ arco: "#3a3a4a", concha: "#8b6cf0", miolo: "#6c4fd1" }, { arco: VETERANO.a, concha: VETERANO.d, miolo: VETERANO.ds }, { arco: "#7a2a08", concha: CHAMA.a, miolo: CHAMA.as }),
    pintar: ({ solido: g }, c) => {
      ret(g, 8, 1, 16, 2, c.arco);
      ret(g, 6, 3, 2, 1, c.arco);
      ret(g, 24, 3, 2, 1, c.arco);
      ret(g, 5, 4, 2, 7, c.arco);
      ret(g, 25, 4, 2, 7, c.arco);
      redondo(g, 3, 10, 5, 8, 2, c.concha);
      redondo(g, 24, 10, 5, 8, 2, c.concha);
      ret(g, 4, 12, 3, 4, c.miolo);
      ret(g, 25, 12, 3, 4, c.miolo);
    },
  },
  gorro: {
    cores: edicoes({ g: "#e5484d", gs: "#c13338", p: "#f8f9fb" }, { g: VETERANO.a, gs: VETERANO.as, p: VETERANO.d }, { g: CHAMA.a, gs: CHAMA.as, p: CHAMA.d }),
    pintar: ({ solido: g }, c) => {
      redondo(g, 13, 0, 6, 4, 2, c.p); // o pompom
      redondo(g, 7, 2, 18, 9, 5, c.g);
      ret(g, 6, 9, 20, 4, c.gs); // a barra dobrada
      for (let x = 7; x < 26; x += 2) ret(g, x, 10, 1, 2, c.g);
    },
  },
  bone: {
    cores: edicoes({ b: "#22a06b", bs: "#178553", w: "#f8f9fb" }, { b: VETERANO.a, bs: VETERANO.as, w: VETERANO.d }, { b: "#1f1f24", bs: "#141418", w: CHAMA.a }),
    pintar: ({ solido: g }, c) => {
      redondo(g, 7, 2, 18, 9, 5, c.b);
      ret(g, 15, 2, 2, 8, c.bs); // a costura do meio
      redondo(g, 12, 5, 4, 3, 1, c.w); // o símbolo
      ret(g, 5, 10, 22, 2, c.bs); // a aba
      ret(g, 6, 12, 20, 1, c.bs);
    },
  },
  cartola: {
    cores: edicoes({ c: "#2b2b38", cs: "#1f1f28", faixa: "#8b6cf0" }, { faixa: VETERANO.d }, { c: "#3a1a0a", cs: "#2a1206", faixa: CHAMA.a }),
    pintar: ({ solido: g }, c) => {
      ret(g, 10, 0, 12, 9, c.c);
      ret(g, 19, 0, 3, 9, c.cs);
      ret(g, 10, 6, 12, 2, c.faixa);
      ret(g, 5, 9, 22, 2, c.c); // a aba
      ret(g, 5, 10, 22, 1, c.cs);
    },
  },
  capelo: {
    cores: edicoes({ c: "#2b2b38", t: "#3a3a4a", s: "#22222c", borla: "#f6b400" }, { c: VETERANO.a, t: "#34457a", s: VETERANO.as, borla: VETERANO.d }, { c: "#c2410c", t: "#ff7a1a", s: "#c2410c", borla: CHAMA.d }),
    pintar: ({ solido: g }, c) => {
      redondo(g, 9, 4, 14, 6, 2, c.c); // a copa
      ret(g, 3, 1, 26, 3, c.t); // a tábua
      ret(g, 3, 3, 26, 1, c.s);
      px(g, 16, 1, c.borla);
      ret(g, 26, 4, 1, 6, c.borla); // a borla
      ret(g, 25, 9, 3, 3, c.borla);
    },
  },
};

// Os objetos: 6 de largura, apoiados no chão do quadro (em cima da mesa, ou ao lado dos pés).
type Objeto = { linhas: string[]; efeitos?: string[] };

const OBJETOS: Record<string, Objeto> = {
  livro: { linhas: ["AAAAAA", "WWWWWa", "BBBBBB", "WWWWWb", "CCCCCC", "WWWWWc"] },
  bequer: { linhas: ["GVVVVG", "GVVVVG", "GLLLLG", "GLLLLG", "GLLLLG", "GGGGGG"], efeitos: ["..o...", "....o.", ".o...."] },
  planta: { linhas: [".g..g.", "gGg.gG", ".gGgG.", "..gG..", "TTTTTT", "tTTTTt", ".tTTt."] },
  caneca: { linhas: ["MMMMM.", "MCCCMM", "MMMM.M", "MMMMMM", "mMMMm.", ".mmm.."], efeitos: [".s.s..", "s.s...", "......"] },
  luminaria: { linhas: ["AAAA..", "AAAAA.", ".YY.A.", "....A.", "....A.", "...A..", "..A...", "BBBBB."] },
  balao: { linhas: ["..GG..", "..GG..", "..GG..", "..LL..", ".GLLG.", "GLLLLG", "GLLLLG", ".GGGG."] },
  gato: { linhas: ["G...G.", "GG.GG.", "GGGGG.", "GEGEG.", "GGNGG.", ".GGG..", "GGGGGG", "GGGGG."] },
};

const CORES_DOS_OBJETOS: Record<string, Record<Edicao, Paleta>> = {
  livro: edicoes({ A: "#e5484d", a: "#c13338", B: "#3b82f6", b: "#2563c9", C: "#f5b300", c: "#d69a00", W: "#f8f9fb" }, { A: VETERANO.a, a: VETERANO.as, B: VETERANO.d, b: VETERANO.ds, C: VETERANO.a, c: VETERANO.as }, { A: CHAMA.a, a: CHAMA.as, B: CHAMA.d, b: CHAMA.ds, C: "#e5484d", c: "#c13338" }),
  bequer: edicoes({ G: "#cfe8f7", V: "#eef8ff", L: "#3fae74", o: "#b6f0c8" }, { L: VETERANO.d, o: "#fff2c2" }, { L: CHAMA.a, o: CHAMA.d }),
  planta: edicoes({ g: "#3fae74", G: "#2d8556", T: "#c8643b", t: "#a14d2a" }, { T: VETERANO.a, t: VETERANO.as, g: "#2d8556", G: "#1f6b43" }, { g: CHAMA.a, G: CHAMA.as, T: "#7a2a08", t: "#5a1f06" }),
  caneca: edicoes({ M: "#f8f9fb", m: "#d6dae3", C: "#6b4226", s: "#c9ced8" }, { M: VETERANO.d, m: VETERANO.ds }, { M: CHAMA.a, m: CHAMA.as, s: "#ffb070" }),
  luminaria: edicoes({ A: "#3b82f6", Y: "#ffe066", B: "#3a3a4a" }, { A: VETERANO.a, B: VETERANO.ds }, { A: CHAMA.as, Y: CHAMA.d, B: "#7a2a08" }),
  balao: edicoes({ G: "#cfe8f7", L: "#8b6cf0" }, { L: VETERANO.d }, { L: CHAMA.a }),
  gato: edicoes({ G: "#f08c3a", E: CONTORNO, N: "#f29aa0" }, { G: "#34313f", E: VETERANO.d }, { G: "#f8f9fb", E: CHAMA.as }),
};

const NA_MESA: Record<string, Peca> = Object.fromEntries(
  Object.entries(OBJETOS).map(([id, o]) => [
    id,
    {
      cores: CORES_DOS_OBJETOS[id],
      pintar: (t: Tela, c: Paleta, v: Contexto) => {
        // Sentado: em cima da mesa, à direita. Em pé: no chão, ao lado do pé direito.
        const base = v.pose === "sentado" ? 34 : 45;
        const y = base - o.linhas.length;
        mapa(t.solido, 25, y, o.linhas, c);
        if (o.efeitos) mapa(t.efeito, 25, y - o.efeitos.length, o.efeitos, c);
      },
    },
  ]),
);

const PECAS: Record<Lugar, Record<string, Peca>> = { ROUPA: ROUPAS, ROSTO: ROSTOS, CABECA: CABECAS, MESA: NA_MESA };

// --- os cabelos: a parte de trás (antes do corpo) e a da frente (depois do rosto) ----------------

type Cabelo = { rotulo: string; tras?: (g: Grade, h: string, hs: string) => void; frente: (g: Grade, h: string, hs: string) => void };

/** A touca de cabelo que quase todo corte tem por cima da testa. */
function touca(g: Grade, h: string, hs: string, franja = true) {
  redondo(g, 6, 4, 20, 10, 5, h);
  ret(g, 6, 9, 2, 8, h);
  ret(g, 24, 9, 2, 8, h);
  if (franja) {
    for (let x = 8; x < 24; x++) if ((x * 7) % 3 === 0) px(g, x, 13, h);
    for (const x of [9, 13, 14, 19, 22]) px(g, x, 12, hs);
  }
  ret(g, 10, 5, 6, 1, brilhoDe(h));
}

function brilhoDe(cor: string): string {
  const n = (i: number) => parseInt(cor.slice(i, i + 2), 16);
  return "#" + [1, 3, 5].map((i) => Math.round(n(i) * 0.65 + 255 * 0.35).toString(16).padStart(2, "0")).join("");
}

export const CABELOS: Record<string, Cabelo> = {
  curto: { rotulo: "Curto", frente: (g, h, hs) => touca(g, h, hs) },
  franja: {
    rotulo: "Chanel com franja",
    tras: (g, h, hs) => {
      redondo(g, 5, 5, 22, 18, 6, h);
      ret(g, 5, 20, 22, 2, hs);
    },
    frente: (g, h, hs) => {
      touca(g, h, hs, false);
      ret(g, 8, 10, 16, 3, h); // a franja reta
      ret(g, 8, 12, 16, 1, hs);
      ret(g, 6, 9, 3, 13, h);
      ret(g, 23, 9, 3, 13, h);
    },
  },
  longo: {
    rotulo: "Longo",
    tras: (g, h, hs) => {
      redondo(g, 5, 5, 22, 27, 7, h);
      ret(g, 6, 28, 20, 3, hs);
    },
    frente: (g, h, hs) => {
      touca(g, h, hs);
      ret(g, 6, 9, 2, 17, h);
      ret(g, 24, 9, 2, 17, h);
      ret(g, 6, 23, 2, 3, hs);
      ret(g, 24, 23, 2, 3, hs);
    },
  },
  trancas: {
    rotulo: "Tranças",
    frente: (g, h, hs) => {
      touca(g, h, hs);
      // duas tranças caindo na frente dos ombros, com os gomos alternados
      for (const x0 of [4, 25]) {
        for (let y = 14; y < 32; y++) ret(g, x0, y, 3, 1, y % 3 === 0 ? hs : h);
        ret(g, x0, 32, 3, 2, "#e5484d"); // o elástico
        ret(g, x0, 34, 3, 2, h);
      }
    },
  },
  cacheado: {
    rotulo: "Cacheado",
    tras: (g, h, hs) => {
      redondo(g, 4, 4, 24, 22, 8, h);
      for (const [x, y] of [[4, 18], [26, 18], [5, 22], [25, 22], [9, 24], [21, 24]]) redondo(g, x - 1, y - 1, 4, 4, 2, hs);
    },
    frente: (g, h, hs) => {
      touca(g, h, hs, false);
      // os cachos: bolinhas pela borda da touca
      for (const [x, y] of [[6, 5], [10, 3], [15, 2], [20, 3], [24, 5], [5, 10], [26, 10], [8, 12], [13, 12], [18, 12], [23, 12]]) {
        redondo(g, x - 2, y - 1, 4, 4, 2, h);
        px(g, x, y, hs);
      }
    },
  },
  coque: {
    rotulo: "Coque",
    frente: (g, h, hs) => {
      touca(g, h, hs, false);
      redondo(g, 11, 0, 10, 6, 3, h); // o coque, separado da cabeça por uma linha escura
      ret(g, 12, 5, 8, 1, CONTORNO);
      ret(g, 13, 1, 3, 1, brilhoDe(h));
      ret(g, 18, 2, 2, 3, hs);
      ret(g, 8, 10, 4, 2, h); // a franja de lado
      ret(g, 8, 12, 2, 1, h);
    },
  },
  raspado: {
    rotulo: "Raspado",
    frente: (g, h, hs) => {
      redondo(g, 7, 5, 18, 7, 5, h);
      for (let y = 6; y < 11; y++) for (let x = 8; x < 24; x++) if ((x + y) % 3 === 0) px(g, x, y, hs);
      ret(g, 7, 9, 1, 4, hs);
      ret(g, 24, 9, 1, 4, hs);
    },
  },
  black: {
    rotulo: "Black power",
    tras: (g, h, hs) => {
      redondo(g, 2, 0, 28, 24, 11, h);
      for (let y = 2; y < 22; y += 3) for (let x = 4; x < 28; x += 4) px(g, x + (y % 2), y, hs);
    },
    frente: (g, h, hs) => {
      redondo(g, 5, 2, 22, 11, 6, h);
      for (let x = 8; x < 24; x += 3) px(g, x, 11, hs);
      ret(g, 5, 8, 3, 12, h);
      ret(g, 24, 8, 3, 12, h);
    },
  },
};

// --- montar --------------------------------------------------------------------------------------

export function lerPeca(valor: string | null | undefined): { id: string; edicao: Edicao } | null {
  if (!valor) return null;
  const [id, edicao] = valor.split(":");
  return { id, edicao: (edicao?.toUpperCase() as Edicao) || "PADRAO" };
}

export function escreverPeca(id: string, edicao: Edicao): string {
  return edicao === "PADRAO" ? id : `${id}:${edicao.toLowerCase()}`;
}

/** O corpo: pernas, sapatos, mãos, pescoço e a cabeça grande. */
function corpo(g: Grade, [s, ss]: [string, string], pose: Pose) {
  if (pose === "em-pe") {
    ret(g, 11, 36, 4, 7, "#3d4a6b");
    ret(g, 17, 36, 4, 7, "#3d4a6b");
    ret(g, 14, 36, 1, 7, "#2f3a57");
    ret(g, 20, 36, 1, 7, "#2f3a57");
    ret(g, 10, 42, 5, 3, "#4b3a35");
    ret(g, 17, 42, 5, 3, "#4b3a35");
    ret(g, 10, 44, 5, 1, "#2d2220");
    ret(g, 17, 44, 5, 1, "#2d2220");
  }
  ret(g, 14, 22, 4, 3, ss);
  ret(g, 7, 34, 2, 2, s);
  ret(g, 23, 34, 2, 2, s);
  redondo(g, 7, 6, 18, 17, 6, s);
  ret(g, 9, 21, 14, 1, ss);
}

function rosto(g: Grade) {
  olhos(g);
  ret(g, 9, 18, 2, 1, "#f29aa0");
  ret(g, 21, 18, 2, 1, "#f29aa0");
  ret(g, 15, 19, 2, 1, "#8a3b3b");
}

/** A mesa da sala, na frente do avatar sentado, com uma folha de caderno. */
function mesaDaSala(g: Grade) {
  ret(g, 0, 34, 32, 2, "#8a5a37");
  ret(g, 0, 36, 32, 9, "#b07a4f");
  ret(g, 0, 44, 32, 1, "#8a5a37");
  ret(g, 2, 37, 28, 1, "#c48c5e");
  ret(g, 3, 31, 8, 3, "#f4efe6");
  ret(g, 3, 31, 8, 1, "#d9cfc0");
}

/** O brilho da edição, ao lado da cabeça: estrelinha dourada (veterano) ou faísca (chama). */
function brilhoDaEdicao(g: Grade, edicao: Exclude<Edicao, "PADRAO">) {
  const [cor, miolo] = edicao === "CHAMA" ? ["#ff7a1a", "#ffd166"] : ["#f6c445", "#fffbe6"];
  ret(g, 1, 6, 1, 3, cor);
  ret(g, 0, 7, 3, 1, cor);
  px(g, 1, 7, miolo);
  if (edicao === "CHAMA") {
    px(g, 29, 21, cor);
    px(g, 30, 20, miolo);
  }
}

/** Um retângulo da pintura: pixels vizinhos da mesma cor viram um só. */
export type Pincelada = { x: number; y: number; w: number; cor: string };

/** O avatar inteiro, em pinceladas horizontais (bem menos retângulos que um por pixel). */
export function pincelar(v: Visual, pose: Pose = "sentado"): Pincelada[] {
  const tela: Tela = { solido: grade(), efeito: grade() };
  const g = tela.solido;
  const pele = PELES[v.pele] ?? PELES.p3;
  const [h, hs] = CORES_DO_CABELO[v.cor_cabelo] ?? CORES_DO_CABELO.castanho;
  const cabelo = CABELOS[v.cabelo] ?? CABELOS.curto;
  const ctx: Contexto = { pele, camiseta: CORES_DA_CAMISETA[v.cor_camiseta] ?? CORES_DA_CAMISETA.lilas, pose, cabeloComprido: !!cabelo.tras };

  const pecas: [Lugar, string | null | undefined][] = [["ROUPA", v.roupa], ["ROSTO", v.rosto], ["CABECA", v.cabeca], ["MESA", v.mesa]];
  const lidas = pecas.map(([lugar, valor]) => {
    const p = lerPeca(valor);
    const peca = p && PECAS[lugar][p.id];
    return peca && p ? { lugar, peca, edicao: p.edicao } : null;
  });
  const pintar = (lugar: Lugar) => {
    const l = lidas.find((x) => x?.lugar === lugar);
    if (l) l.peca.pintar(tela, l.peca.cores[l.edicao] ?? l.peca.cores.PADRAO, ctx);
  };

  cabelo.tras?.(g, h, hs);
  corpo(g, pele, pose);
  pintar("ROUPA");
  rosto(g);
  cabelo.frente(g, h, hs);
  pintar("ROSTO");
  pintar("CABECA");
  if (pose === "sentado") mesaDaSala(g);
  pintar("MESA");

  // O contorno: todo pixel vazio encostado em um desenhado.
  const final = grade();
  for (let y = 0; y < ALTURA; y++)
    for (let x = 0; x < LARGURA; x++) {
      if (g[y][x]) final[y][x] = g[y][x];
      else if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => g[y + dy]?.[x + dx])) final[y][x] = CONTORNO;
    }
  // Um brilho só, o da Chama primeiro: dois piscando juntos viram ruído.
  const especial = lidas.find((l) => l?.edicao === "CHAMA") ?? lidas.find((l) => l?.edicao === "VETERANO");
  if (especial) brilhoDaEdicao(tela.efeito, especial.edicao as Exclude<Edicao, "PADRAO">);
  for (let y = 0; y < ALTURA; y++) for (let x = 0; x < LARGURA; x++) if (tela.efeito[y][x]) final[y][x] = tela.efeito[y][x];

  const pinceladas: Pincelada[] = [];
  final.forEach((linha, y) => {
    let x = 0;
    while (x < LARGURA) {
      const cor = linha[x];
      if (!cor) {
        x++;
        continue;
      }
      let w = 1;
      while (x + w < LARGURA && linha[x + w] === cor) w++;
      pinceladas.push({ x, y, w, cor });
      x += w;
    }
  });
  return pinceladas;
}

/** As peças que o portal sabe desenhar, por lugar: o backend (GuardaRoupa.java) tem as mesmas. */
export const IDS_DAS_PECAS: Record<Lugar, string[]> = {
  ROUPA: Object.keys(ROUPAS),
  ROSTO: Object.keys(ROSTOS),
  CABECA: Object.keys(CABECAS),
  MESA: Object.keys(NA_MESA),
};
