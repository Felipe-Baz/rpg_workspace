// Trilha sonora do combate (Fase 9): o mestre escolhe um link de áudio por fase; o site troca de fase sozinho nos eventos do combate.
// Puro e testado; tocar o áudio fica em components/combate/useTrilha. Nada de mídia trafega pelo Firestore: só o link e a fase atual.
import type { EventoCombate } from "./eventosCombate.ts";
import type { Combatente, FaseTrilha, SegredoCombatente, TrilhaConfig } from "./tipos.ts";

export const FASES_TRILHA: readonly FaseTrilha[] = ["inicio", "chefe", "vitoria"];
export const ROTULO_FASE: Record<FaseTrilha, string> = { inicio: "Início do combate", chefe: "Chefe abaixo de 50%", vitoria: "Vitória" };

/** Só https (ou caminho do próprio site), sem espaços, até 500 caracteres. */
export function urlAudioValida(u: unknown): u is string {
  if (typeof u !== "string" || u.length === 0 || u.length > 500 || /\s/.test(u)) return false;
  if (u.startsWith("/") && !u.startsWith("//")) return true;
  try { return new URL(u).protocol === "https:"; } catch { return false; }
}

/** Mesma regra para imagens e GIFs dos efeitos personalizados. */
export const urlImagemValida = urlAudioValida;

/** Normaliza a configuração vinda do formulário: links inválidos somem. */
export function trilhaValida(raw: Partial<Record<keyof TrilhaConfig, unknown>>): TrilhaConfig {
  const t: TrilhaConfig = {};
  for (const f of FASES_TRILHA) { const v = typeof raw[f] === "string" ? (raw[f] as string).trim() : ""; if (urlAudioValida(v)) t[f] = v; }
  if (typeof raw.chefeId === "string" && raw.chefeId) t.chefeId = raw.chefeId;
  return t;
}

/** Fase que o evento do combate dispara (ou null se não muda a trilha). `atual` evita repetir a fase que já toca. */
export function faseDaTrilha(e: EventoCombate, ctx: { combatentes: readonly Combatente[]; segredos: Readonly<Record<string, SegredoCombatente>> }, cfg: TrilhaConfig, atual: FaseTrilha | null): FaseTrilha | null {
  let fase: FaseTrilha | null = null;
  if (e.evento === "combate.iniciado") fase = "inicio";
  else if (e.evento === "dano.aplicado" && cfg.chefeId && (e.dados.alvo as { id?: string } | undefined)?.id === cfg.chefeId) {
    const s = ctx.segredos[cfg.chefeId];
    if (s && s.pvMax > 0 && s.pvAtual > 0 && s.pvAtual / s.pvMax < 0.5) fase = "chefe";
  } else if (e.evento === "combatente.derrotado") {
    const inimigos = ctx.combatentes.filter((c) => c.tipo === "monstro");
    if (inimigos.length > 0 && inimigos.every((c) => c.derrotado)) fase = "vitoria";
  }
  return fase && fase !== atual && cfg[fase] ? fase : null;
}
