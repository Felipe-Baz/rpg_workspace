// Ações de combate que uma extensão pode pedir (permissão `usar:combate`, só quando o MESTRE usa a extensão). Puro e testado:
// validação do que vem do iframe e o resumo mostrado no registro.

export type FormaZonaExt = "esfera" | "cilindro" | "cubo" | "cone" | "linha";
export const FORMAS_ZONA_EXT: readonly FormaZonaExt[] = ["esfera", "cilindro", "cubo", "cone", "linha"];

export type AcaoCombate =
  | { tipo: "mover"; combatente: string; col: number; row: number }
  | { tipo: "dano"; combatente: string; valor: number; tipoDano?: string }
  | { tipo: "cura"; combatente: string; valor: number }
  | { tipo: "condicao"; combatente: string; condicao: string; ligar: boolean }
  | { tipo: "zona"; nome: string; forma: FormaZonaExt; metros: number; col: number; row: number; direcaoCol?: number; direcaoRow?: number; cor?: string; rodadas?: number; terrenoDificil?: boolean }
  | { tipo: "mensagem"; texto: string };

export const MAX_ACOES_COMBATE_POR_MINUTO = 30;

const texto = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const inteiro = (v: unknown, min: number, max: number): number | null => (typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : null);
const COR = /^#[0-9a-fA-F]{6}$/;

/** Valida e normaliza a ação vinda da extensão; qualquer coisa fora do formato vira `null`. */
export function validarAcaoCombate(bruto: unknown): AcaoCombate | null {
  if (!bruto || typeof bruto !== "object") return null;
  const a = bruto as Record<string, unknown>;
  const combatente = texto(a.combatente, 80);
  switch (a.tipo) {
    case "mover": {
      const col = inteiro(a.col, 0, 199);
      const row = inteiro(a.row, 0, 199);
      return combatente && col !== null && row !== null ? { tipo: "mover", combatente, col, row } : null;
    }
    case "dano": {
      const valor = inteiro(a.valor, 0, 1000);
      const tipoDano = texto(a.tipoDano, 30);
      return combatente && valor !== null ? { tipo: "dano", combatente, valor, ...(tipoDano ? { tipoDano } : {}) } : null;
    }
    case "cura": {
      const valor = inteiro(a.valor, 0, 1000);
      return combatente && valor !== null ? { tipo: "cura", combatente, valor } : null;
    }
    case "condicao": {
      const condicao = texto(a.condicao, 40);
      return combatente && condicao && typeof a.ligar === "boolean" ? { tipo: "condicao", combatente, condicao, ligar: a.ligar } : null;
    }
    case "zona": {
      const forma = FORMAS_ZONA_EXT.find((f) => f === a.forma);
      const nome = texto(a.nome, 60);
      const metros = typeof a.metros === "number" && a.metros >= 1.5 && a.metros <= 150 ? a.metros : null;
      const col = inteiro(a.col, 0, 199);
      const row = inteiro(a.row, 0, 199);
      if (!forma || !nome || metros === null || col === null || row === null) return null;
      const dc = a.direcaoCol === undefined ? undefined : inteiro(a.direcaoCol, 0, 199);
      const dr = a.direcaoRow === undefined ? undefined : inteiro(a.direcaoRow, 0, 199);
      if (dc === null || dr === null) return null;
      const rodadas = a.rodadas === undefined ? undefined : inteiro(a.rodadas, 1, 600);
      if (rodadas === null) return null;
      const cor = typeof a.cor === "string" && COR.test(a.cor) ? a.cor : undefined;
      return { tipo: "zona", nome, forma, metros, col, row, ...(dc !== undefined && dr !== undefined ? { direcaoCol: dc, direcaoRow: dr } : {}), ...(cor ? { cor } : {}), ...(rodadas ? { rodadas } : {}), ...(a.terrenoDificil === true ? { terrenoDificil: true } : {}) };
    }
    case "mensagem": {
      const t = texto(a.texto, 300);
      return t ? { tipo: "mensagem", texto: t } : null;
    }
    default:
      return null;
  }
}

/** Frase curta para o registro do combate e o histórico da extensão. */
export function resumoAcaoCombate(a: AcaoCombate): string {
  switch (a.tipo) {
    case "mover": return `mover ${a.combatente} para ${a.col + 1},${a.row + 1}`;
    case "dano": return `${a.valor} de dano${a.tipoDano ? ` (${a.tipoDano})` : ""} em ${a.combatente}`;
    case "cura": return `${a.valor} de cura em ${a.combatente}`;
    case "condicao": return `${a.ligar ? "aplicar" : "remover"} ${a.condicao} em ${a.combatente}`;
    case "zona": return `criar a zona ${a.nome}`;
    case "mensagem": return `mensagem: ${a.texto}`;
  }
}
