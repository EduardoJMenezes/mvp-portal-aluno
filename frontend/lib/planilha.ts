// A lista de alunos: a planilha modelo (public/modelo-alunos.xlsx) ou a que a plataforma de
// pagamento exporta, em .xlsx, .csv ou colada do Excel/Google Planilhas. É lida aqui no navegador,
// sem biblioteca: só interessam nome, e-mail, CPF, telefone e o status do pagamento, qualquer que
// seja o nome (ou a ordem) das colunas.

import { cpfValido } from "@/lib/cpf";

export type LinhaDaLista = {
  nome: string;
  email: string;
  /** Só dígitos, como veio: pode faltar ou estar errado, e aí `problema` diz. */
  cpf: string;
  telefone: string;
  /** O status do pagamento, como veio na planilha; vazio se ela não tem essa coluna. */
  status: string;
  /** O status diz que não está pago (reembolsado, pendente...): entra desmarcada na conferência. */
  naoPago: boolean;
  /** O que falta para poder entrar; vazio quando a linha está completa. */
  problema: string;
};

const limpo = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const EMAIL = /[^\s<>,;"'()]+@[^\s<>,;"'()]+\.[^\s<>,;"'()]+/;
const NAO_PAGO = /reembols|refund|estorn|cancel|recus|negad|expir|vencid|pendente|pending|aguard|waiting|chargeback|contest|disput|atras|abandon|nao pag|unpaid|inadimpl/;

/** Texto separado por tab, ponto e vírgula ou vírgula, com aspas à moda do Excel. */
export function lerTexto(texto: string): string[][] {
  const corpo = texto.replace(/^\uFEFF/, "");
  const primeira = corpo.split(/\r?\n/).find((l) => l.trim()) ?? "";
  const separador = ["\t", ";", ","].map((s) => ({ s, n: primeira.split(s).length })).sort((a, b) => b.n - a.n)[0];
  const sep = separador.n > 1 ? separador.s : "\t";
  const linhas: string[][] = [];
  let linha: string[] = [];
  let celula = "";
  let aspas = false;
  for (let i = 0; i < corpo.length; i++) {
    const c = corpo[i];
    if (aspas) {
      if (c !== '"') celula += c;
      else if (corpo[i + 1] === '"') celula += corpo[++i];
      else aspas = false;
    } else if (c === '"' && !celula) aspas = true;
    else if (c === sep || c === "\n") {
      linha.push(celula.trim());
      celula = "";
      if (c === "\n") {
        linhas.push(linha);
        linha = [];
      }
    } else if (c !== "\r") celula += c;
  }
  linhas.push([...linha, celula.trim()]);
  return linhas.filter((l) => l.some(Boolean));
}

export async function lerArquivo(arquivo: File): Promise<string[][]> {
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return lerXlsx(bytes);
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new Error("Este é o Excel antigo (.xls). Abra e salve como .xlsx ou .csv, ou copie as linhas e cole aqui.");
  try {
    return lerTexto(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    // O Excel em português salva CSV em Windows-1252: em UTF-8 os acentos quebrariam.
    return lerTexto(new TextDecoder("windows-1252").decode(bytes));
  }
}

/** Um .xlsx é um zip de XML: o índice do fim do arquivo diz onde está cada parte. */
async function lerXlsx(bytes: Uint8Array): Promise<string[][]> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let fim = bytes.length - 22;
  while (fim >= 0 && v.getUint32(fim, true) !== 0x06054b50) fim--;
  if (fim < 0) throw new Error("Não consegui abrir esta planilha. Salve como .csv ou cole as linhas aqui.");
  const partes = new Map<string, { metodo: number; tamanho: number; inicio: number }>();
  let p = v.getUint32(fim + 16, true);
  for (let i = v.getUint16(fim + 10, true); i > 0; i--) {
    const nome = v.getUint16(p + 28, true);
    partes.set(new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nome)), {
      metodo: v.getUint16(p + 10, true),
      tamanho: v.getUint32(p + 20, true),
      inicio: v.getUint32(p + 42, true),
    });
    p += 46 + nome + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  const xml = async (nome: string) => {
    const parte = partes.get(nome);
    if (!parte) return null;
    const dados = parte.inicio + 30 + v.getUint16(parte.inicio + 26, true) + v.getUint16(parte.inicio + 28, true);
    const cru = new Blob([bytes.slice(dados, dados + parte.tamanho)]);
    const texto = await new Response(parte.metodo === 0 ? cru : cru.stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    return new DOMParser().parseFromString(texto, "application/xml");
  };
  const textoDe = (no: Element) => [...no.getElementsByTagNameNS("*", "t")].filter((t) => t.parentElement?.localName !== "rPh").map((t) => t.textContent ?? "").join("");
  const comuns = [...((await xml("xl/sharedStrings.xml"))?.getElementsByTagNameNS("*", "si") ?? [])].map(textoDe);
  const folhas = [...partes.keys()].filter((n) => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  // A primeira aba que tem algum e-mail; resumo e capa não têm.
  for (const nome of folhas) {
    const linhas = [...((await xml(nome))?.getElementsByTagNameNS("*", "row") ?? [])].map((linha) => {
      const celulas: string[] = [];
      for (const c of linha.getElementsByTagNameNS("*", "c")) {
        const letras = (c.getAttribute("r") ?? "").replace(/\d/g, "");
        const coluna = letras ? [...letras].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1 : celulas.length;
        const valor = c.getElementsByTagNameNS("*", "v")[0]?.textContent ?? "";
        const tipo = c.getAttribute("t");
        // Telefone guardado como número pode vir em notação científica (5.581999E12).
        const numero = !tipo && /e/i.test(valor) && Number.isFinite(Number(valor)) ? String(Math.round(Number(valor))) : valor;
        celulas[coluna] = (tipo === "s" ? (comuns[Number(valor)] ?? "") : tipo === "inlineStr" ? textoDe(c) : numero).trim();
      }
      return Array.from(celulas, (c) => c ?? "");
    });
    if (linhas.some((l) => l.some((c) => EMAIL.test(c)))) return linhas.filter((l) => l.some(Boolean));
  }
  return [];
}

/** Acha as colunas pelo cabeçalho; sem cabeçalho, pelo conteúdo de cada linha. */
export function interpretar(linhas: string[][]): LinhaDaLista[] {
  // A planilha pode ter título antes: o cabeçalho é a última linha sem e-mail antes do primeiro.
  const primeiro = linhas.findIndex((l) => l.some((c) => EMAIL.test(c)));
  if (primeiro < 0) return [];
  const cabecalho = primeiro > 0 ? linhas[primeiro - 1].map(limpo) : [];
  // "Nome do produto", "E-mail do afiliado": colunas de outra coisa, comuns nas exportações.
  const deOutro = /produt|product|oferta|offer|afiliad|affiliate|coprod|curso|plano|empresa|campanha|vendedor|seller/;
  const coluna = (...padroes: RegExp[]) => {
    for (const padrao of padroes) {
      const i = cabecalho.findIndex((c) => padrao.test(c) && !deOutro.test(c));
      if (i >= 0) return i;
    }
    return -1;
  };
  const cEmail = coluna(/e-?mail/);
  const cNome = coluna(/^(nome|name)( completo)?$/, /(nome|name).*(alun|client|comprador|customer|buyer|student)/, /^(nome|name)\b(?!.*(usuario|user))/, /^(alun|client|comprador|customer|buyer|student)[a-z]*( ?\(a\))?$/);
  const cSobrenome = coluna(/^(sobrenome|last ?name)$/);
  const cFone = coluna(/whats|celular|telefone|phone|^fone|^tel/);
  const cDdd = coluna(/^ddd\b/);
  const cCpf = coluna(/\bcpf\b/, /^(documento|document|doc)\b/);
  const cStatus = coluna(/^(status|situacao)/, /status/);

  return linhas.slice(primeiro).flatMap((l) => {
    const achada = cEmail >= 0 ? cEmail : l.findIndex((c) => EMAIL.test(c));
    const email = (l[achada] ?? "").match(EMAIL)?.[0] ?? l[achada] ?? "";
    // Linha de total ou em branco no meio da planilha: não é aluno.
    if (!email) return [];
    const junto = (l[achada] ?? "").replace(email, "").replace(/[<>()"]/g, "").trim();
    const solto = l.find((c, i) => i !== achada && /\p{L}{2}/u.test(c) && !EMAIL.test(c)) ?? "";
    let nome = cNome >= 0 ? (l[cNome] ?? "") : cabecalho.length ? junto : solto || junto;
    if (cSobrenome >= 0 && l[cSobrenome]) nome = `${nome} ${l[cSobrenome]}`;
    // Sem cabeçalho, o CPF é o que está pontuado como um ou o que passa na conta dos verificadores.
    const iCpf = cCpf >= 0 ? cCpf : cabecalho.length ? -1 : [/^\d{3}\.\d{3}\.\d{3}-\d{2}$/, /^\d{11}$/].map((p) => l.findIndex((c) => p.test(c) && (c.includes("-") || cpfValido(c)))).find((i) => i >= 0) ?? -1;
    // Guardada como número, a célula perde os zeros da frente.
    const cru = (l[iCpf] ?? "").replace(/\D/g, "");
    const cpf = cru.length >= 8 && cru.length < 11 ? cru.padStart(11, "0") : cru;
    const fone = cFone >= 0 ? (l[cFone] ?? "") : cabecalho.length ? "" : (l.find((c, i) => i !== achada && i !== iCpf && c.replace(/\D/g, "").length >= 10 && !/\p{L}/u.test(c)) ?? "");
    const digitos = fone.replace(/\D/g, "");
    const status = cStatus >= 0 ? (l[cStatus] ?? "") : "";
    nome = nome.replace(/\s+/g, " ").trim();
    const falta = [!nome && "nome", !cpf && "CPF"].filter(Boolean).join(" e ");
    return [{
      nome,
      email: email.toLowerCase(),
      cpf,
      problema: falta ? `Falta ${falta}` : !EMAIL.test(email) ? "E-mail inválido" : cpfValido(cpf) ? "" : "CPF inválido",
      telefone: cDdd >= 0 && digitos.length <= 9 && digitos ? (l[cDdd] ?? "").replace(/\D/g, "") + digitos : digitos,
      status,
      naoPago: NAO_PAGO.test(limpo(status)),
    }];
  });
}

/** O número como o wa.me pede, com o 55; vazio quando não dá para confiar. */
export function numeroDoWhatsApp(telefone: string): string {
  const d = telefone.replace(/\D/g, "").replace(/^0+/, "");
  if (d.length === 10 || d.length === 11) return `55${d}`;
  return d.length >= 12 && d.length <= 15 ? d : "";
}

/** CSV que o Excel em português abre direito: ponto e vírgula, BOM, e nada que vire fórmula. */
export function paraCsv(linhas: string[][]): Blob {
  const celula = (t: string) => `"${(/^[=+\-@\t\r]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`;
  return new Blob(["\uFEFF" + linhas.map((l) => l.map(celula).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" });
}
