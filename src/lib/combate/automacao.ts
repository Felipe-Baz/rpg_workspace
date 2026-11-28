// Macros, gatilhos "quando X, então Y" e regras da casa do combate (Fase 8). Puro e testado (a execução está em components/combate).
import { dobrarDados } from "../dnd5e.ts";
import type { EventoCombate } from "./eventosCombate.ts";
import type { Combatente, SegredoCombatente } from "./tipos.ts";

// ======================= regras da casa =======================
export type RegrasDaCasa = {
  /** Crítico: os dados de dano do acerto valem o máximo e se rolam de novo (em vez de dobrar a quantidade de dados). */
  criticoMaximo: boolean;
  /** Salvaguarda: 20 natural sempre passa e 1 natural sempre falha (regra opcional; não é a do livro). */
  salvaguardaNaturais: boolean;
  /** O que acontece com monstro a 0 PV: marcado derrotado (padrão) ou também tirado do mapa. */
  monstroAZero: "derrotado" | "ocultar";
};
export const CASA_PADRAO: RegrasDaCasa = { criticoMaximo: false, salvaguardaNaturais: false, monstroAZero: "derrotado" };
export const regrasDaCasa = (c: Partial<RegrasDaCasa> | undefined): RegrasDaCasa => ({ ...CASA_PADRAO, ...c });

/** Expressão de dano do acerto crítico: padrão do livro (dados em dobro) ou a regra da casa (máximo dos dados + rolagem normal). */
export function expressaoCritica(expr: string, critico: boolean | undefined, casa?: Partial<RegrasDaCasa>): string {
  if (!critico) return expr;
  if (!regrasDaCasa(casa).criticoMaximo) return dobrarDados(expr);
  const maximo = [...expr.matchAll(/(\d*)d(\d+)/gi)].reduce((s, m) => s + (m[1] === "" ? 1 : Number(m[1])) * Number(m[2]), 0);
  return `${maximo}+${expr}`;
}

/** Sucesso da salvaguarda, com 20/1 naturais automáticos se a regra da casa estiver ligada. */
export function salvaguardaPassou(natural: number, total: number, cd: number, casa?: Partial<RegrasDaCasa>): boolean {
  if (regrasDaCasa(casa).salvaguardaNaturais) { if (natural === 20) return true; if (natural === 1) return false; }
  return total >= cd;
}

// ======================= macros =======================
export type AlvoMacro = "selecionado" | "inimigos" | "jogadores" | "todos";
export const ALVOS_MACRO: readonly AlvoMacro[] = ["selecionado", "inimigos", "jogadores", "todos"];
export const ROTULO_ALVO: Record<AlvoMacro, string> = { selecionado: "o token selecionado", inimigos: "todos os inimigos", jogadores: "todos os jogadores", todos: "todos" };

export type SalvaguardaMacro = { atributo: string; /** número ou {parametro} */ cd: string; aoSucesso: "metade" | "nada" };
export type PassoMacro =
  | { tipo: "dano"; alvo: AlvoMacro; /** ex.: "8d6" ou "{dano}" */ dado: string; tipoDano: string; salvaguarda?: SalvaguardaMacro }
  | { tipo: "cura"; alvo: AlvoMacro; dado: string }
  | { tipo: "condicao"; alvo: AlvoMacro; condicao: string; ligar: boolean; salvaguarda?: SalvaguardaMacro }
  | { tipo: "zona"; nome: string; forma: "esfera" | "cilindro" | "cubo" | "cone" | "linha"; metros: number; rodadas?: number; terrenoDificil?: boolean }
  | { tipo: "mensagem"; texto: string };

export type ParametroMacro = { id: string; rotulo: string; padrao: string };
export type Macro = { id: string; nome: string; descricao: string; parametros: ParametroMacro[]; passos: PassoMacro[]; criadoEm: number };

export const MAX_PASSOS = 20;
const t = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const FORMAS = ["esfera", "cilindro", "cubo", "cone", "linha"] as const;
const ATRIBUTOS = ["for", "des", "con", "int", "sab", "car"];

/** Troca `{id}` pelos valores dos parâmetros (o que não existe fica como está). */
export const resolverTexto = (texto: string, valores: Record<string, string>) => texto.replace(/\{(\w+)\}/g, (m, k: string) => (k in valores ? valores[k] : m));

const salvaguardaValida = (raw: unknown): SalvaguardaMacro | undefined | null => {
  if (raw === undefined) return undefined;
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  const cd = t(s.cd, 20);
  if (!ATRIBUTOS.includes(String(s.atributo)) || !cd || (s.aoSucesso !== "metade" && s.aoSucesso !== "nada")) return null;
  return { atributo: String(s.atributo), cd, aoSucesso: s.aoSucesso };
};

function passoValido(raw: unknown): PassoMacro | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Record<string, unknown>;
  const alvo = ALVOS_MACRO.find((a) => a === p.alvo);
  switch (p.tipo) {
    case "dano": {
      const dado = t(p.dado, 40);
      const sv = salvaguardaValida(p.salvaguarda);
      return alvo && dado && sv !== null ? { tipo: "dano", alvo, dado, tipoDano: t(p.tipoDano, 30), ...(sv ? { salvaguarda: sv } : {}) } : null;
    }
    case "cura": { const dado = t(p.dado, 40); return alvo && dado ? { tipo: "cura", alvo, dado } : null; }
    case "condicao": {
      const condicao = t(p.condicao, 40);
      const sv = salvaguardaValida(p.salvaguarda);
      return alvo && condicao && typeof p.ligar === "boolean" && sv !== null ? { tipo: "condicao", alvo, condicao, ligar: p.ligar, ...(sv ? { salvaguarda: sv } : {}) } : null;
    }
    case "zona": {
      const forma = FORMAS.find((f) => f === p.forma);
      const nome = t(p.nome, 60);
      const metros = typeof p.metros === "number" && p.metros >= 1.5 && p.metros <= 150 ? p.metros : null;
      const rodadas = typeof p.rodadas === "number" && Number.isInteger(p.rodadas) && p.rodadas >= 1 && p.rodadas <= 600 ? p.rodadas : undefined;
      return forma && nome && metros !== null ? { tipo: "zona", nome, forma, metros, ...(rodadas ? { rodadas } : {}), ...(p.terrenoDificil === true ? { terrenoDificil: true } : {}) } : null;
    }
    case "mensagem": { const texto = t(p.texto, 300); return texto ? { tipo: "mensagem", texto } : null; }
    default: return null;
  }
}

/** Valida uma macro vinda de fora (importação): qualquer passo ruim invalida tudo. Gera um id novo. */
export function validarMacro(raw: unknown, novoId: () => string): Macro | null {
  if (!raw || typeof raw !== "object") return null;
  const m = raw as Record<string, unknown>;
  const nome = t(m.nome, 60);
  if (!nome || !Array.isArray(m.passos) || m.passos.length === 0 || m.passos.length > MAX_PASSOS) return null;
  const passos = m.passos.map(passoValido);
  if (passos.some((p) => p === null)) return null;
  const parametros: ParametroMacro[] = [];
  for (const x of Array.isArray(m.parametros) ? m.parametros.slice(0, 8) : []) {
    const o = x as Record<string, unknown>;
    const id = typeof o?.id === "string" && /^\w{1,20}$/.test(o.id) ? o.id : "";
    if (!id || parametros.some((q) => q.id === id)) return null;
    parametros.push({ id, rotulo: t(o.rotulo, 40) || id, padrao: t(o.padrao, 40) });
  }
  return { id: novoId(), nome, descricao: t(m.descricao, 200), parametros, passos: passos as PassoMacro[], criadoEm: 0 };
}

/** Quem o passo atinge. "selecionado" sem seleção não atinge ninguém. Derrotados ficam de fora. */
export function alvosDoPasso(alvo: AlvoMacro, combatentes: readonly Combatente[], selecionadoId: string | null): Combatente[] {
  const vivos = combatentes.filter((c) => !c.derrotado);
  const jogador = (c: Combatente) => c.tipo === "jogador" || c.tipo === "aliado";
  switch (alvo) {
    case "selecionado": return vivos.filter((c) => c.id === selecionadoId);
    case "inimigos": return vivos.filter((c) => !jogador(c) && c.tipo !== "objeto");
    case "jogadores": return vivos.filter(jogador);
    case "todos": return vivos.filter((c) => c.tipo !== "objeto");
  }
}

// ======================= gatilhos sem código =======================
export type QuandoGatilho =
  | { tipo: "combate-inicia" }
  | { tipo: "rodada"; /** número da rodada; `null` = toda rodada */ n: number | null }
  | { tipo: "turno-de"; nome: string }
  | { tipo: "derrotado"; /** parte do nome; vazio = qualquer */ nome: string }
  | { tipo: "todos-inimigos-derrotados" }
  | { tipo: "vida-abaixo"; nome: string; pct: number };
export type EntaoGatilho =
  | { tipo: "macro"; macroId: string }
  | { tipo: "mensagem"; texto: string }
  | { tipo: "reforcos"; monstroId: string; qtd: number };
/** Condição extra sobre o estado atual do combate; todas precisam valer ("e"). */
export type CondicaoExtra =
  | { tipo: "rodada-minima"; n: number }
  | { tipo: "vida-abaixo"; nome: string; pct: number }
  | { tipo: "inimigos-vivos-ate"; n: number };
export type Gatilho = {
  id: string; nome: string; ativo: boolean;
  quando: QuandoGatilho;
  /** Outros "quando" que também disparam (ou). */
  ou?: QuandoGatilho[];
  /** Condições sobre o estado atual que precisam valer junto (e). */
  tambem?: CondicaoExtra[];
  entao: EntaoGatilho;
  /** dispara uma vez por combate e fica desativado */ umaVez: boolean; criadoEm: number;
};

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const contem = (nome: string, parte: string) => !parte.trim() || norm(nome).includes(norm(parte));

/** O evento do combate satisfaz o "quando" do gatilho? `segredos` e `combatentes` são o estado atual (para vida e fim dos inimigos). */
export function gatilhoDispara(q: QuandoGatilho, e: EventoCombate, ctx: ContextoGatilho): boolean {
  const nomeDe = (x: unknown) => String((x as { nome?: string } | undefined)?.nome ?? "");
  switch (q.tipo) {
    case "combate-inicia": return e.evento === "combate.iniciado";
    case "rodada": return e.evento === "rodada.avancada" && (q.n === null || e.dados.rodada === q.n);
    case "turno-de": return e.evento === "turno.iniciado" && contem(nomeDe(e.dados.combatente), q.nome);
    case "derrotado": return e.evento === "combatente.derrotado" && contem(nomeDe(e.dados.combatente), q.nome);
    case "todos-inimigos-derrotados": {
      if (e.evento !== "combatente.derrotado") return false;
      const inimigos = ctx.combatentes.filter((c) => c.tipo === "monstro");
      return inimigos.length > 0 && inimigos.every((c) => c.derrotado);
    }
    case "vida-abaixo": {
      if (e.evento !== "dano.aplicado" || !contem(nomeDe(e.dados.alvo), q.nome)) return false;
      const id = (e.dados.alvo as { id: string }).id;
      const s = ctx.segredos[id];
      return !!s && s.pvMax > 0 && s.pvAtual > 0 && (s.pvAtual / s.pvMax) * 100 < q.pct;
    }
  }
}

export type ContextoGatilho = { combatentes: readonly Combatente[]; segredos: Readonly<Record<string, SegredoCombatente>>; rodada?: number };

/** Uma condição extra vale no estado atual? */
export function condicaoExtraVale(c: CondicaoExtra, ctx: ContextoGatilho): boolean {
  switch (c.tipo) {
    case "rodada-minima": return (ctx.rodada ?? 0) >= c.n;
    case "inimigos-vivos-ate": return ctx.combatentes.filter((x) => x.tipo === "monstro" && !x.derrotado).length <= c.n;
    case "vida-abaixo": return ctx.combatentes.some((x) => contem(x.nome, c.nome) && !x.derrotado && (() => { const s = ctx.segredos[x.id]; return !!s && s.pvMax > 0 && (s.pvAtual / s.pvMax) * 100 < c.pct; })());
  }
}

/** Gatilho completo: o "quando" ou qualquer um dos "ou", e todas as condições "também". */
export function gatilhoCompostoDispara(g: Pick<Gatilho, "quando" | "ou" | "tambem">, e: EventoCombate, ctx: ContextoGatilho): boolean {
  const gatilhos = [g.quando, ...(g.ou ?? [])];
  return gatilhos.some((q) => gatilhoDispara(q, e, ctx)) && (g.tambem ?? []).every((c) => condicaoExtraVale(c, ctx));
}

export const ROTULO_QUANDO: Record<QuandoGatilho["tipo"], string> = {
  "combate-inicia": "o combate começa", rodada: "uma rodada começa", "turno-de": "começa o turno de…", derrotado: "alguém é derrotado", "todos-inimigos-derrotados": "todos os inimigos forem derrotados", "vida-abaixo": "a vida de… cair abaixo de…%",
};

function quandoValido(raw: unknown): QuandoGatilho | null {
  if (!raw || typeof raw !== "object") return null;
  const q = raw as Record<string, unknown>;
  switch (q.tipo) {
    case "combate-inicia": case "todos-inimigos-derrotados": return { tipo: q.tipo };
    case "rodada": return q.n === null ? { tipo: "rodada", n: null } : typeof q.n === "number" && Number.isInteger(q.n) && q.n >= 1 && q.n <= 999 ? { tipo: "rodada", n: q.n } : null;
    case "turno-de": case "derrotado": return typeof q.nome === "string" ? { tipo: q.tipo, nome: q.nome.trim().slice(0, 60) } : null;
    case "vida-abaixo": return typeof q.nome === "string" && typeof q.pct === "number" && q.pct > 0 && q.pct <= 100 ? { tipo: "vida-abaixo", nome: q.nome.trim().slice(0, 60), pct: q.pct } : null;
    default: return null;
  }
}
function extraValida(raw: unknown): CondicaoExtra | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Record<string, unknown>;
  const inteiro = (v: unknown, min: number, max: number) => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
  if (c.tipo === "rodada-minima") return inteiro(c.n, 1, 999) ? { tipo: "rodada-minima", n: c.n as number } : null;
  if (c.tipo === "inimigos-vivos-ate") return inteiro(c.n, 0, 99) ? { tipo: "inimigos-vivos-ate", n: c.n as number } : null;
  if (c.tipo === "vida-abaixo") return typeof c.nome === "string" && typeof c.pct === "number" && c.pct > 0 && c.pct <= 100 ? { tipo: "vida-abaixo", nome: c.nome.trim().slice(0, 60), pct: c.pct } : null;
  return null;
}
function entaoValido(raw: unknown): EntaoGatilho | null {
  if (!raw || typeof raw !== "object") return null;
  const e = raw as Record<string, unknown>;
  if (e.tipo === "macro") { const id = t(e.macroId, 80); return id ? { tipo: "macro", macroId: id } : null; }
  if (e.tipo === "mensagem") { const texto = t(e.texto, 300); return texto ? { tipo: "mensagem", texto } : null; }
  if (e.tipo === "reforcos") { const id = t(e.monstroId, 80); return id && typeof e.qtd === "number" && Number.isInteger(e.qtd) && e.qtd >= 1 && e.qtd <= 10 ? { tipo: "reforcos", monstroId: id, qtd: e.qtd } : null; }
  return null;
}

/** Valida um gatilho vindo de fora (importação), com id novo. */
export function validarGatilho(raw: unknown, novoId: () => string): Gatilho | null {
  if (!raw || typeof raw !== "object") return null;
  const g = raw as Record<string, unknown>;
  const nome = t(g.nome, 60);
  const quando = quandoValido(g.quando);
  const entao = entaoValido(g.entao);
  if (!nome || !quando || !entao) return null;
  const lista = (v: unknown) => (Array.isArray(v) ? v.slice(0, 6) : []);
  const ou = lista(g.ou).map(quandoValido);
  const tambem = lista(g.tambem).map(extraValida);
  if (ou.includes(null) || tambem.includes(null)) return null;
  return { id: novoId(), nome, ativo: g.ativo !== false, quando, ...(ou.length ? { ou: ou as QuandoGatilho[] } : {}), ...(tambem.length ? { tambem: tambem as CondicaoExtra[] } : {}), entao, umaVez: g.umaVez === true, criadoEm: 0 };
}

// ======================= prévia da macro =======================
/** O que a macro faria agora, sem aplicar nada: uma linha por passo, com quem seria atingido e avisos. */
export function preverMacro(macro: Pick<Macro, "passos">, valores: Record<string, string>, combatentes: readonly Combatente[], selecionadoId: string | null): { linhas: string[]; avisos: string[] } {
  const linhas: string[] = [];
  const avisos: string[] = [];
  const sel = combatentes.find((c) => c.id === selecionadoId);
  macro.passos.forEach((p, i) => {
    const n = i + 1;
    if (p.tipo === "mensagem") { linhas.push(`${n}. Mensagem: “${resolverTexto(p.texto, valores)}”`); return; }
    if (p.tipo === "zona") {
      if (!sel?.pos) avisos.push(`Passo ${n}: selecione um token no mapa, a zona nasce nele.`);
      linhas.push(`${n}. Zona ${resolverTexto(p.nome, valores)} (${p.forma}, ${p.metros} m)${sel ? ` em ${sel.nome}` : ""}`);
      return;
    }
    const alvos = alvosDoPasso(p.alvo, combatentes, selecionadoId);
    const quem = alvos.length ? alvos.map((c) => c.nome).join(", ") : "ninguém";
    if (!alvos.length) avisos.push(`Passo ${n}: sem alvos (${ROTULO_ALVO[p.alvo]}).`);
    if (p.tipo === "dano" || p.tipo === "cura") {
      const dado = resolverTexto(p.dado, valores);
      if (/\{\w+\}/.test(dado)) avisos.push(`Passo ${n}: parâmetro sem valor em “${dado}”.`);
    }
    if ((p.tipo === "dano" || p.tipo === "condicao") && p.salvaguarda) {
      const cd = resolverTexto(p.salvaguarda.cd, valores);
      if (!Number.isFinite(Number(cd.replace(",", ".")))) avisos.push(`Passo ${n}: CD inválida (“${cd}”).`);
    }
    const sv = (p.tipo === "dano" || p.tipo === "condicao") && p.salvaguarda ? `, salvaguarda ${p.salvaguarda.atributo.toUpperCase()} CD ${resolverTexto(p.salvaguarda.cd, valores)}` : "";
    if (p.tipo === "dano") linhas.push(`${n}. ${resolverTexto(p.dado, valores)} ${p.tipoDano || "de dano"} em ${quem}${sv}${p.salvaguarda ? ` (${p.salvaguarda.aoSucesso === "metade" ? "metade" : "nada"} no sucesso)` : ""}`);
    else if (p.tipo === "cura") linhas.push(`${n}. Cura ${resolverTexto(p.dado, valores)} em ${quem}`);
    else linhas.push(`${n}. ${p.ligar ? "Aplica" : "Remove"} ${p.condicao} em ${quem}${sv}`);
  });
  return { linhas, avisos };
}
