// Regras puras de resolver uma magia no combate: salvaguarda por alvo, metade/nada, divisão do total entre alvos
// ("balde") e círculos disponíveis. A interface e o Firestore ficam em components/combate e lib/combate.

export type AoSucesso = "metade" | "nada";

/** A salvaguarda tem sucesso quando o total iguala ou supera a CD. 1 natural não falha automaticamente (regra do livro). */
export const sucessoNaSalvaguarda = (total: number, cd: number) => total >= cd;

/** Dano que o alvo sofre: cheio se falhou; no sucesso, metade (arredondada para baixo) ou nada. */
export function danoPorSalvaguarda(dano: number, sucesso: boolean, aoSucesso: AoSucesso): number {
  const d = Math.max(0, Math.floor(dano));
  return !sucesso ? d : aoSucesso === "metade" ? Math.floor(d / 2) : 0;
}

/** "Sucesso: metade do dano" aparece na descrição; sem isso (ou sem dano) o sucesso anula o efeito. */
export const aoSucessoDaMagia = (descricao: string, temDano: boolean): AoSucesso => (temDano && /metade/i.test(descricao) ? "metade" : "nada");

/** Reparte `total` em `n` partes quase iguais (o resto vai para as primeiras). */
export function repartir(total: number, n: number): number[] {
  if (n <= 0) return [];
  const t = Math.max(0, Math.floor(total));
  const base = Math.floor(t / n);
  const resto = t - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < resto ? 1 : 0));
}

/** A divisão manual só vale com o resto zerado: o que sobra (ou falta) impede aplicar. */
export function conferirDivisao(total: number, partes: readonly number[]): { ok: boolean; resto: number } {
  const resto = Math.floor(total) - partes.reduce((s, p) => s + Math.max(0, Math.floor(p)), 0);
  return { ok: resto === 0, resto };
}

/** Bônus de salvaguarda de um monstro: o valor do livro se houver; senão, só o modificador do atributo. */
export function bonusSalvaguardaMonstro(m: { atributos: Record<string, number>; salvaguardas: Partial<Record<string, number>> }, atributo: string): number {
  return m.salvaguardas[atributo] ?? Math.floor(((m.atributos[atributo] ?? 10) - 10) / 2);
}

/** Reparte `total` em proporção aos `pesos` (ex.: dardos por alvo), em inteiros que somam exatamente o total; a sobra vai aos maiores pesos. */
export function partilhar(total: number, pesos: readonly number[]): number[] {
  const t = Math.max(0, Math.floor(total));
  const soma = pesos.reduce((s, p) => s + Math.max(0, p), 0);
  if (!pesos.length || soma <= 0) return pesos.map(() => 0);
  const partes = pesos.map((p) => Math.floor((t * Math.max(0, p)) / soma));
  let resto = t - partes.reduce((s, x) => s + x, 0);
  const ordem = pesos.map((p, i) => i).sort((a, b) => pesos[b] - pesos[a] || a - b);
  for (let k = 0; resto > 0; k = (k + 1) % ordem.length) { partes[ordem[k]] += 1; resto--; }
  return partes;
}

/**
 * Condições que a magia impõe a quem **falha** na salvaguarda (só as de efeito único e claro; as outras o mestre aplica à mão).
 * Ids de condição como em `CONDICOES`. Magias de escolha (Cegueira/Surdez), de limite de PV (Palavra de Poder) ou em etapas
 * (Carne para Pedra) ficam de fora de propósito.
 */
export const CONDICAO_POR_MAGIA: Record<string, readonly string[]> = {
  "imobilizar-pessoa": ["paralisado"],
  "imobilizar-monstro": ["paralisado"],
  "enfeiticar-pessoa": ["enfeiticado"],
  "dominar-pessoa": ["enfeiticado"],
  "dominar-monstro": ["enfeiticado"],
  "dominar-besta": ["enfeiticado"],
  medo: ["amedrontado"],
  "padrao-hipnotico": ["enfeiticado", "incapacitado"],
  "riso-histerico-de-tasha": ["caido", "incapacitado"],
  "raio-adoecente": ["envenenado"],
  "destruicao-cegante": ["cego"],
};
