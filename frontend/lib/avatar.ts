// O boneco do aluno na sala de estudo, em pixel art: 32 x 24, sentado à mesa, de frente.
//
// Cada parte é um mapa de caracteres (ponto = transparente) e cada caractere é uma cor da paleta
// da parte. As regras de quem ganha o quê moram no backend (GuardaRoupa.java); aqui só o desenho.
// Peça nova entra nos dois lugares, com o mesmo id.

export type Lugar = "ROUPA" | "ROSTO" | "CABECA" | "MESA";
export type Edicao = "PADRAO" | "VETERANO" | "CHAMA";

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
export const ALTURA = 24;

/** Um mapa desenhado a partir de (x, y) da tela do boneco. */
type Camada = { x: number; y: number; linhas: string[]; cores: Record<string, string> };

const CONTORNO = "#2b2140";

// --- base: rosto, pescoço, mesa ----------------------------------------------------------------

export const PELES: Record<string, [string, string]> = {
  p1: ["#fde0c7", "#f1c4a3"],
  p2: ["#f5cba0", "#e2b085"],
  p3: ["#e3a97c", "#cc9061"],
  p4: ["#c68653", "#a96d40"],
  p5: ["#9a5f35", "#7e4b28"],
  p6: ["#6b3f22", "#55311a"],
};

const ROSTO_BASE = [
  "........................",
  "........................",
  "........................",
  "........KKKKKKKK........",
  ".......KSSSSSSSSK.......",
  "......KSSSSSSSSSSK......",
  "......KSSSSSSSSSSK......",
  "......KSSSSSSSSSSK......",
  "......KSSESSSSESSK......",
  "......KSRSSSSSSRSK......",
  "......KSSSSMMSSSSK......",
  "......KSSSSSSSSSSK......",
  ".......KSSSSSSSSK.......",
  "........KKKSSKKK........",
];

const MESA_BASE = [
  "DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD",
  "dddddddddddddddddddddddddddddddd",
  "DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD",
  "DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD",
  "DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD",
  "dddddddddddddddddddddddddddddddd",
];

// --- cabelos -----------------------------------------------------------------------------------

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

const TOPO_CURTO = [
  "........................",
  "........................",
  ".......KKKKKKKKKK.......",
  "......KHHHHHHHHHHK......",
  ".....KHHHHHHHHHHHHK.....",
  ".....KHH........HHK.....",
  ".....KH..........HK.....",
];

export const CABELOS: Record<string, { rotulo: string; linhas: string[] }> = {
  curto: { rotulo: "Curto", linhas: [...TOPO_CURTO, ".....KH..........HK....."] },
  franja: {
    rotulo: "Chanel com franja",
    linhas: [
      "........................",
      "........................",
      ".......KKKKKKKKKK.......",
      "......KHHHHHHHHHHK......",
      ".....KHHHHHHHHHHHHK.....",
      ".....KHHHHHHH...HHK.....",
      ".....KHHHH.......HK.....",
      ".....KH..........HK.....",
      ".....KH..........HK.....",
      ".....KH..........HK.....",
      ".....KH..........HK.....",
      ".....KHH........HHK.....",
      "......KK........KK......",
    ],
  },
  longo: {
    rotulo: "Longo",
    linhas: [
      ...TOPO_CURTO,
      ".....KH..........HK.....",
      ".....KH..........HK.....",
      ".....KH..........HK.....",
      ".....KH..........HK.....",
      ".....KH..........HK.....",
      ".....KH..........HK.....",
      "....KHH..........HHK....",
      "....KHH..........HHK....",
      "....KhH..........HhK....",
      "....KK............KK....",
    ],
  },
  trancas: {
    rotulo: "Tranças",
    linhas: [
      ...TOPO_CURTO,
      ".....KH..........HK.....",
      ".....KH..........HK.....",
      ".....KH..........HK.....",
      ".....KH..........HK.....",
      ".....KH..........HK.....",
      ".....KH..........HK.....",
      "....KHh..........hHK....",
      "....KhH..........HhK....",
      "....KHh..........hHK....",
      "....KhH..........HhK....",
      ".....KK..........KK.....",
    ],
  },
  cacheado: {
    rotulo: "Cacheado",
    linhas: [
      "........................",
      "........KKKKKKKK........",
      "......KKHHhHHhHHKK......",
      ".....KHHhHHHHHHhHHK.....",
      "....KHhHHHHHHHHHHhHK....",
      "....KHHH........HHHK....",
      "....KHh..........hHK....",
      "....KHH..........HHK....",
      "....KhH..........HhK....",
      "....KHH..........HHK....",
      ".....KH..........HK.....",
    ],
  },
  black: {
    rotulo: "Black power",
    linhas: [
      ".......KKKKKKKKKK.......",
      ".....KKHHHHHHHHHHKK.....",
      "....KHHHHhHHHHhHHHHK....",
      "...KHHhHHHHHHHHHHhHHK...",
      "...KHHHHHHHHHHHHHHHHK...",
      "...KHHHH........HHHHK...",
      "...KHHH..........HHHK...",
      "...KHhH..........HhHK...",
      "...KHHH..........HHHK...",
      "....KHH..........HHK....",
      ".....KK..........KK.....",
    ],
  },
  coque: {
    rotulo: "Coque",
    linhas: [
      "..........KKKK..........",
      ".........KHHhHK.........",
      ".......KKKHHHHKKK.......",
      "......KHHHHHHHHHHK......",
      ".....KHHHHHHHHHHHHK.....",
      ".....KHH........HHK.....",
      "......KH........HK......",
    ],
  },
  raspado: {
    rotulo: "Raspado",
    linhas: [
      "........................",
      "........................",
      "........................",
      "........KKKKKKKK........",
      ".......KhhhhhhhhK.......",
      "......Kh........hK......",
    ],
  },
};

// --- camisetas e roupas -------------------------------------------------------------------------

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

/** Peça do guarda-roupa: o mapa, a paleta padrão e o que cada edição troca. */
type Desenho = {
  x: number;
  y: number;
  linhas: string[];
  cores: Record<string, string>;
  edicoes?: Partial<Record<Edicao, Record<string, string>>>;
};

// Linhas 14 a 17 do boneco (o pescoço está na base).
const ROUPAS: Record<string, Desenho> = {
  camiseta: {
    x: 4,
    y: 14,
    linhas: [
      ".....KCCCCCSSCCCCCK.....",
      "....KCCCCCCCCCCCCCCK....",
      "....KcCCCCCCCCCCCCcK....",
      "...KSScCCCCCCCCCCcSSK...",
    ],
    cores: {},
    edicoes: { VETERANO: { C: "#24305e", c: "#18203f" }, CHAMA: { C: "#e8590c", c: "#c2410c" } },
  },
  jaleco: {
    x: 4,
    y: 14,
    linhas: [
      ".....KWWWWWCCWWWWWK.....",
      "....KWWWWWWCCWWWWWWK....",
      "....KwWWWWWCCWWWAWwK....",
      "...KSSwWWWWWWWWWWwSSK...",
    ],
    cores: { W: "#f8f9fb", w: "#d6dae3", A: "#3b82f6" },
    edicoes: { VETERANO: { W: "#2b2d42", w: "#1d1e2c", A: "#f2c14e" }, CHAMA: { W: "#fff1e0", w: "#ffc98a", A: "#e8590c" } },
  },
  moletom: {
    x: 4,
    y: 13,
    linhas: [
      "........KccSSccK........",
      ".....KCCCCcSScCCCCK.....",
      "....KCCCCCWCCWCCCCCK....",
      "....KcCCCCWCCWCCCCcK....",
      "...KSScCCCCCCCCCCcSSK...",
    ],
    cores: { C: "#5b6478", c: "#454c5d", W: "#f8f9fb" },
    edicoes: { VETERANO: { C: "#24305e", c: "#18203f", W: "#f2c14e" }, CHAMA: { C: "#e8590c", c: "#b8430a", W: "#fab005" } },
  },
  jaqueta: {
    x: 4,
    y: 14,
    linhas: [
      ".....KCcCCCAACCCcCK.....",
      "....KCCCCCCAACCCCCCK....",
      "....KcCCCCCAACCCCCcK....",
      "...KSScCCCCAACCCCcSSK...",
    ],
    cores: { C: "#3a5a8c", c: "#2c4670", A: "#c9ced8" },
    edicoes: { VETERANO: { C: "#3b2a1e", c: "#2a1d14", A: "#f2c14e" }, CHAMA: { C: "#1f1f24", c: "#141418", A: "#ff7a1a" } },
  },
};

const ROSTOS: Record<string, Desenho> = {
  "oculos-de-protecao": {
    x: 4,
    y: 7,
    linhas: ["......BGGGG..GGGGB......", "......BGLEGGGGELGB......", "......BGGGG..GGGGB......"],
    cores: { B: "#3b3b48", G: "#4b5563", L: "#bfe3ff", E: "#2b2140" },
    edicoes: { VETERANO: { G: "#b08a2e", B: "#24305e" }, CHAMA: { G: "#e8590c", L: "#ffe8a3" } },
  },
  "oculos-redondos": {
    x: 4,
    y: 7,
    linhas: ["........GGG..GGG........", "........G.GGGG.G........", "........GGG..GGG........"],
    cores: { G: "#2b2140" },
    edicoes: { VETERANO: { G: "#c99a2e" }, CHAMA: { G: "#e8590c" } },
  },
  "oculos-escuros": {
    x: 4,
    y: 7,
    linhas: [".......GGGGGGGGGG.......", ".......GEEWGGEEWG.......", "........EEE..EEE........"],
    cores: { G: "#17171d", E: "#2b2b38", W: "#9aa4b5" },
    edicoes: { VETERANO: { G: "#c99a2e" }, CHAMA: { E: "#c2410c", W: "#fab005", G: "#7a2a08" } },
  },
};

const CABECAS: Record<string, Desenho> = {
  fone: {
    x: 4,
    y: 2,
    linhas: [
      ".......FFFFFFFFFF.......",
      "......F..........F......",
      ".....F............F.....",
      ".....F............F.....",
      "....FFF..........FFF....",
      "....FAF..........FAF....",
      "....FAF..........FAF....",
      "....FFF..........FFF....",
    ],
    cores: { F: "#2b2b38", A: "#8b6cf0" },
    edicoes: { VETERANO: { F: "#24305e", A: "#f2c14e" }, CHAMA: { F: "#7a2a08", A: "#ff7a1a" } },
  },
  gorro: {
    x: 4,
    y: 0,
    linhas: [
      "...........PP...........",
      "..........PPPP..........",
      ".......KBBBBBBBBK.......",
      "......KBBBBBBBBBBK......",
      ".....KbbbbbbbbbbbbK.....",
      ".....KbbbbbbbbbbbbK.....",
    ],
    cores: { P: "#f8f9fb", B: "#e5484d", b: "#c13338" },
    edicoes: { VETERANO: { B: "#24305e", b: "#18203f", P: "#f2c14e" }, CHAMA: { B: "#e8590c", b: "#c2410c", P: "#fab005" } },
  },
  bone: {
    x: 4,
    y: 2,
    linhas: [
      "........KKKKKKKK........",
      ".......KBBBBBBBBK.......",
      "......KBBBBWWBBBBK......",
      ".....KbbbbbbbbbbbbK.....",
    ],
    cores: { B: "#22a06b", b: "#178553", W: "#f8f9fb" },
    edicoes: { VETERANO: { B: "#24305e", b: "#18203f", W: "#f2c14e" }, CHAMA: { B: "#1f1f24", b: "#141418", W: "#ff7a1a" } },
  },
  cartola: {
    x: 4,
    y: 0,
    linhas: [
      "........KKKKKKKK........",
      "........KBBBBBBK........",
      "........KAAAAAAK........",
      "........KBBBBBBK........",
      ".....KBBBBBBBBBBBBK.....",
    ],
    cores: { B: "#2b2b38", A: "#8b6cf0" },
    edicoes: { VETERANO: { A: "#f2c14e" }, CHAMA: { A: "#ff7a1a", B: "#3a1a0a" } },
  },
  capelo: {
    x: 4,
    y: 1,
    linhas: [
      "......KKKKKKKKKKKK......",
      "....KBBBBBBBBBBBBBBK....",
      "......KKBBBBBBBBKKA.....",
      ".......KBBBBBBBBK.A.....",
      "..................A.....",
      ".................AAA....",
    ],
    cores: { B: "#1f1f24", A: "#f2c14e" },
    edicoes: { VETERANO: { B: "#24305e", A: "#f8f9fb" }, CHAMA: { B: "#3a1a0a", A: "#ff7a1a" } },
  },
};

// À direita, em cima da mesa (colunas 26 a 31, linhas 11 a 17).
const NA_MESA: Record<string, Desenho> = {
  livro: {
    x: 26,
    y: 11,
    linhas: ["......", "......", "......", "KKKKK.", "KAAAAK", "KWWWWK", "KBBBBK"],
    cores: { A: "#e5484d", W: "#f8f9fb", B: "#3b82f6" },
    edicoes: { VETERANO: { A: "#24305e", B: "#f2c14e" }, CHAMA: { A: "#e8590c", B: "#fab005" } },
  },
  bequer: {
    x: 26,
    y: 11,
    linhas: ["...b..", ".b..b.", "K....K", "K....K", "KLLLLK", "KLLLLK", "KKKKKK"],
    cores: { b: "#b6f0c8", L: "#3fae74" },
    edicoes: { VETERANO: { L: "#f2c14e", b: "#fff2c2" }, CHAMA: { L: "#ff7a1a", b: "#ffd08a" } },
  },
  planta: {
    x: 26,
    y: 11,
    linhas: ["..g...", ".ggg..", "gg.gg.", "..g...", "KTTTK.", "KTTTK.", ".KKK.."],
    cores: { g: "#3fae74", T: "#c8643b" },
    edicoes: { VETERANO: { T: "#24305e", g: "#2d8556" }, CHAMA: { g: "#ff7a1a", T: "#7a2a08" } },
  },
  caneca: {
    x: 26,
    y: 11,
    linhas: ["......", ".s.s..", "..s...", "KKKKK.", "KMMMKK", "KMMMKK", "KKKKK."],
    cores: { s: "#c9ced8", M: "#f8f9fb" },
    edicoes: { VETERANO: { M: "#f2c14e" }, CHAMA: { M: "#e8590c", s: "#ffb070" } },
  },
  luminaria: {
    x: 26,
    y: 11,
    linhas: ["KKK...", "KYYK..", ".KK...", "..K...", "..K...", "..K...", "KKKK.."],
    cores: { Y: "#ffe066" },
    edicoes: { VETERANO: { K: "#c99a2e" }, CHAMA: { Y: "#ff7a1a" } },
  },
  balao: {
    x: 26,
    y: 11,
    linhas: ["..KK..", "..KK..", "..KK..", ".KLLK.", "KLLLLK", "KLLLLK", ".KKKK."],
    cores: { L: "#8b6cf0" },
    edicoes: { VETERANO: { L: "#f2c14e" }, CHAMA: { L: "#ff7a1a" } },
  },
  gato: {
    x: 26,
    y: 11,
    linhas: ["K...K.", "KGGGK.", "GEGEG.", ".GGG..", "GGGGG.", "GGGGGG", "GG.GG."],
    cores: { G: "#f08c3a", E: "#2b2140" },
    edicoes: { VETERANO: { G: "#34313f", E: "#f2c14e" }, CHAMA: { G: "#f8f9fb", E: "#e8590c" } },
  },
};

export const DESENHOS: Record<Lugar, Record<string, Desenho>> = { ROUPA: ROUPAS, ROSTO: ROSTOS, CABECA: CABECAS, MESA: NA_MESA };

/** O brilho da edição, perto da peça: estrelinha dourada (veterano) ou faísca (chama). */
const BRILHO: Record<Exclude<Edicao, "PADRAO">, { linhas: string[]; cores: Record<string, string> }> = {
  VETERANO: { linhas: [".Y.", "YWY", ".Y."], cores: { Y: "#f2c14e", W: "#fff8dc" } },
  CHAMA: { linhas: [".R.", "ROR", "ROR"], cores: { R: "#e8590c", O: "#fab005" } },
};

const ONDE_BRILHA: Record<Lugar, [number, number]> = { ROUPA: [22, 13], ROSTO: [21, 5], CABECA: [21, 0], MESA: [29, 8] };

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

function pintar(tela: (string | null)[][], camada: Camada) {
  camada.linhas.forEach((linha, dy) => {
    [...linha].forEach((c, dx) => {
      if (c === ".") return;
      const x = camada.x + dx;
      const y = camada.y + dy;
      if (y < 0 || y >= ALTURA || x < 0 || x >= LARGURA) return;
      tela[y][x] = c === "K" && !camada.cores.K ? CONTORNO : camada.cores[c] ?? tela[y][x];
    });
  });
}

function peca(lugar: Lugar, valor: string | null | undefined, extra: Record<string, string> = {}): { camada: Camada; edicao: Edicao } | null {
  const lida = lerPeca(valor);
  const d = lida && DESENHOS[lugar][lida.id];
  if (!lida || !d) return null;
  const cores = { ...d.cores, ...extra, ...(d.edicoes?.[lida.edicao] ?? {}) };
  return { camada: { x: d.x, y: d.y, linhas: d.linhas, cores }, edicao: lida.edicao };
}

/** O boneco inteiro, em pinceladas horizontais (bem menos retângulos que um por pixel). */
export function pincelar(v: Visual): Pincelada[] {
  const tela: (string | null)[][] = Array.from({ length: ALTURA }, () => Array<string | null>(LARGURA).fill(null));
  const [pele, sombra] = PELES[v.pele] ?? PELES.p3;
  const [cabelo, cabeloSombra] = CORES_DO_CABELO[v.cor_cabelo] ?? CORES_DO_CABELO.castanho;
  const [camiseta, camisetaSombra] = CORES_DA_CAMISETA[v.cor_camiseta] ?? CORES_DA_CAMISETA.lilas;
  const corDaPele = { S: pele, s: sombra, E: "#2b2140", R: "#f29b9b", M: "#b5475b" };
  const brilhos: [Lugar, Edicao][] = [];

  // A ordem é a das camadas: o cabelo comprido fica por cima do ombro, o chapéu por cima do cabelo.
  const roupa = peca("ROUPA", v.roupa, { C: camiseta, c: camisetaSombra, S: pele });
  pintar(tela, { x: 4, y: 0, linhas: ROSTO_BASE, cores: corDaPele });
  if (roupa) {
    pintar(tela, roupa.camada);
    if (roupa.edicao !== "PADRAO") brilhos.push(["ROUPA", roupa.edicao]);
  }
  pintar(tela, { x: 0, y: 18, linhas: MESA_BASE, cores: { D: "#b07a4f", d: "#8a5a37" } });
  pintar(tela, { x: 4, y: 0, linhas: CABELOS[v.cabelo]?.linhas ?? CABELOS.curto.linhas, cores: { H: cabelo, h: cabeloSombra } });
  for (const lugar of ["ROSTO", "CABECA", "MESA"] as const) {
    const valor = lugar === "ROSTO" ? v.rosto : lugar === "CABECA" ? v.cabeca : v.mesa;
    const p = peca(lugar, valor);
    if (!p) continue;
    pintar(tela, p.camada);
    if (p.edicao !== "PADRAO") brilhos.push([lugar, p.edicao]);
  }
  // Um brilho só, o da peça mais alta: dois piscando juntos viram ruído.
  const brilho = brilhos.find(([, e]) => e === "CHAMA") ?? brilhos[0];
  if (brilho) {
    const [x, y] = ONDE_BRILHA[brilho[0]];
    const b = BRILHO[brilho[1] as Exclude<Edicao, "PADRAO">];
    pintar(tela, { x, y, linhas: b.linhas, cores: b.cores });
  }

  const pinceladas: Pincelada[] = [];
  tela.forEach((linha, y) => {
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

/** Para o editor: as linhas de cada mapa têm o tamanho certo? (usado no teste de tipos do build) */
export function conferirMapas(): string[] {
  const erros: string[] = [];
  const conferir = (nome: string, linhas: string[], largura: number) =>
    linhas.forEach((l, i) => l.length !== largura && erros.push(`${nome} linha ${i}: ${l.length} em vez de ${largura}`));
  conferir("rosto", ROSTO_BASE, 24);
  conferir("mesa", MESA_BASE, 32);
  Object.entries(CABELOS).forEach(([n, c]) => conferir(`cabelo ${n}`, c.linhas, 24));
  for (const [lugar, desenhos] of Object.entries(DESENHOS))
    Object.entries(desenhos).forEach(([n, d]) => conferir(`${lugar} ${n}`, d.linhas, lugar === "MESA" ? 6 : 24));
  return erros;
}
