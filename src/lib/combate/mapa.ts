// Grade do combate sobre um mapa. Puro (testado). A calibração fina da grade sobre imagem é a Fase 3 do plano.
import type { GradeCombate } from "./tipos.ts";

export const COLUNAS_MIN = 6;
export const COLUNAS_MAX = 60;

/** Grade quadrada para uma imagem: `colunas` células na largura e as linhas que mantêm a célula quadrada. */
export function gradeParaImagem(colunas: number, largura: number, altura: number): GradeCombate {
  const c = Math.min(COLUNAS_MAX, Math.max(COLUNAS_MIN, Math.round(colunas) || COLUNAS_MIN));
  if (!(largura > 0) || !(altura > 0)) return { colunas: c, linhas: Math.max(COLUNAS_MIN, Math.round(c * 0.6)) };
  return { colunas: c, linhas: Math.min(COLUNAS_MAX, Math.max(1, Math.round((c * altura) / largura))) };
}
