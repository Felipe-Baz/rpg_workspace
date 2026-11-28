// Construtor de encontros do Guia do Mestre: XP por ND, limiares por nível, multiplicador por número de monstros e dificuldade.
// Puro e testado.

export type Dificuldade = "trivial" | "facil" | "media" | "dificil" | "mortal";
export const ROTULO_DIFICULDADE: Record<Dificuldade, string> = { trivial: "Trivial", facil: "Fácil", media: "Média", dificil: "Difícil", mortal: "Mortal" };

/** XP por ND (DMG, "Experience Points by Challenge Rating"). */
export const XP_POR_ND: Record<string, number> = {
  "0": 10, "1/8": 25, "1/4": 50, "1/2": 100, "1": 200, "2": 450, "3": 700, "4": 1100, "5": 1800, "6": 2300, "7": 2900, "8": 3900, "9": 5000, "10": 5900,
  "11": 7200, "12": 8400, "13": 10000, "14": 11500, "15": 13000, "16": 15000, "17": 18000, "18": 20000, "19": 22000, "20": 25000,
  "21": 33000, "22": 41000, "23": 50000, "24": 62000, "25": 75000, "26": 90000, "27": 105000, "28": 120000, "29": 135000, "30": 155000,
};

/** Limiares de XP por personagem: [fácil, média, difícil, mortal], índice 0 = nível 1. */
export const LIMIARES: readonly (readonly [number, number, number, number])[] = [
  [25, 50, 75, 100], [50, 100, 150, 200], [75, 150, 225, 400], [125, 250, 375, 500], [250, 500, 750, 1100],
  [300, 600, 900, 1400], [350, 750, 1100, 1700], [450, 900, 1400, 2100], [550, 1100, 1600, 2400], [600, 1200, 1900, 2800],
  [800, 1600, 2400, 3600], [1000, 2000, 3000, 4500], [1100, 2200, 3400, 5100], [1250, 2500, 3800, 5700], [1400, 2800, 4300, 6400],
  [1600, 3200, 4800, 7200], [2000, 3900, 5900, 8800], [2100, 4200, 6300, 9500], [2400, 4900, 7300, 10900], [2800, 5700, 8500, 12700],
];

const DEGRAUS = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5];

/** Multiplicador pelo número de monstros; grupo com menos de 3 personagens sobe um degrau e com 6 ou mais desce um. */
export function multiplicador(monstros: number, personagens: number): number {
  if (monstros <= 0) return 0;
  const base = monstros === 1 ? 1 : monstros === 2 ? 2 : monstros <= 6 ? 3 : monstros <= 10 ? 4 : monstros <= 14 ? 5 : 6; // índice em DEGRAUS
  const ajuste = personagens < 3 ? 1 : personagens >= 6 ? -1 : 0;
  return DEGRAUS[Math.min(DEGRAUS.length - 1, Math.max(0, base + ajuste))];
}

export type ResultadoEncontro = {
  xpBruto: number;
  multiplicador: number;
  xpAjustado: number;
  limiares: { facil: number; media: number; dificil: number; mortal: number };
  dificuldade: Dificuldade;
  /** XP bruto dividido pelo grupo (o que cada personagem recebe). */
  xpPorPersonagem: number;
};

/** Dificuldade de um encontro: `monstros` = XP de cada monstro (um item por criatura); `niveis` = nível de cada personagem. */
export function avaliarEncontro(monstros: readonly number[], niveis: readonly number[]): ResultadoEncontro {
  const xpBruto = monstros.reduce((s, x) => s + x, 0);
  const mult = multiplicador(monstros.length, niveis.length);
  const xpAjustado = Math.round(xpBruto * mult);
  const lim = { facil: 0, media: 0, dificil: 0, mortal: 0 };
  for (const n of niveis) {
    const t = LIMIARES[Math.min(20, Math.max(1, Math.trunc(n) || 1)) - 1];
    lim.facil += t[0]; lim.media += t[1]; lim.dificil += t[2]; lim.mortal += t[3];
  }
  const dificuldade: Dificuldade = !monstros.length || xpAjustado < lim.facil ? "trivial" : xpAjustado < lim.media ? "facil" : xpAjustado < lim.dificil ? "media" : xpAjustado < lim.mortal ? "dificil" : "mortal";
  return { xpBruto, multiplicador: mult, xpAjustado, limiares: lim, dificuldade, xpPorPersonagem: niveis.length ? Math.floor(xpBruto / niveis.length) : 0 };
}
