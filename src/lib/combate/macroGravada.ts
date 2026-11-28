// Gravar macro (Fase 8, fechamento): transforma o que o mestre fez no registro (dano, cura, condição) em passos de macro.
// Valores já saem fixos (o dano efetivo aplicado), então a macro repete o mesmo efeito; o mestre pode editar depois.
import { MAX_PASSOS, type AlvoMacro, type PassoMacro } from "./automacao.ts";
import type { Evento } from "./tipos.ts";

const grupo = (contra: Evento["contra"]): AlvoMacro => (contra === "inimigos" ? "inimigos" : contra === "jogadores" ? "jogadores" : "selecionado");

/** Eventos gravados (do mais antigo ao mais novo) → passos. Ignora o que foi desfeito, o que veio de macros/extensões e o que não é dano, cura ou condição. */
export function macroDeEventos(eventos: readonly Evento[]): PassoMacro[] {
  const ordem = [...eventos].sort((a, b) => a.em - b.em || a.id.localeCompare(b.id)).filter((e) => !e.desfeito && !e.origem);
  const brutos: { chave: string; passo: PassoMacro; contra: Evento["contra"]; n: number }[] = [];
  for (const e of ordem) {
    let passo: PassoMacro | null = null;
    let chave = "";
    if (e.tipo === "dano" && typeof e.valor === "number" && e.valor > 0) { passo = { tipo: "dano", alvo: "selecionado", dado: String(e.valor), tipoDano: e.tipoDano ?? "" }; chave = `d:${e.valor}:${e.tipoDano ?? ""}:${e.contra ?? ""}`; }
    else if (e.tipo === "cura" && typeof e.valor === "number" && e.valor > 0) { passo = { tipo: "cura", alvo: "selecionado", dado: String(e.valor) }; chave = `c:${e.valor}:${e.contra ?? ""}`; }
    else if (e.tipo === "condicao" && e.condicao && typeof e.ligar === "boolean") { passo = { tipo: "condicao", alvo: "selecionado", condicao: e.condicao, ligar: e.ligar }; chave = `k:${e.condicao}:${e.ligar}:${e.contra ?? ""}`; }
    if (!passo) continue;
    const ult = brutos[brutos.length - 1];
    if (ult && ult.chave === chave) ult.n++; else brutos.push({ chave, passo, contra: e.contra, n: 1 });
  }
  // o mesmo efeito em vários alvos seguidos vira um passo só, para o grupo todo
  return brutos.slice(0, MAX_PASSOS).map(({ passo, contra, n }) => (n > 1 && "alvo" in passo ? { ...passo, alvo: grupo(contra) } : passo));
}
