"use client";

// Sons curtos dos efeitos, gerados na hora (sem arquivos): um tom por tipo de efeito e o sinal de "sua vez".
let ctx: AudioContext | null = null;
const FREQ: Record<string, [number, number]> = { dano: [180, 0.18], cura: [660, 0.22], area: [120, 0.3], projetil: [520, 0.12], vez: [880, 0.25] };

/** Toca o som do tipo (se `ligado`). Falha em silêncio (navegador sem áudio ou ainda sem interação do usuário). */
export function tocarSom(tipo: keyof typeof FREQ | string, ligado: boolean) {
  if (!ligado || typeof window === "undefined") return;
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    ctx ??= new Ctor();
    const [freq, dur] = FREQ[tipo] ?? FREQ.dano;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = tipo === "cura" || tipo === "vez" ? "sine" : "triangle";
    o.frequency.setValueAtTime(freq, ctx.currentTime);
    if (tipo === "dano" || tipo === "area") o.frequency.exponentialRampToValueAtTime(freq / 2, ctx.currentTime + dur);
    g.gain.setValueAtTime(0.08, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + dur);
  } catch { /* sem áudio */ }
}
