import { MAX_TOKEN_DATA_URL, urlTokenValida } from "./token";

const LADO = 128;

/** Recorta o centro da imagem num quadrado e reduz até caber no limite do token (WebP; JPEG se o navegador não gerar WebP). Só no navegador. */
export async function prepararToken(arquivo: File): Promise<string> {
  const bmp = await createImageBitmap(arquivo);
  const lado = Math.min(bmp.width, bmp.height);
  const c = document.createElement("canvas");
  c.width = c.height = LADO;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("sem canvas");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, LADO, LADO);
  ctx.drawImage(bmp, (bmp.width - lado) / 2, (bmp.height - lado) / 2, lado, lado, 0, 0, LADO, LADO);
  for (const [tipo, q] of [["image/webp", 0.85], ["image/webp", 0.65], ["image/jpeg", 0.7], ["image/jpeg", 0.5]] as const) {
    const url = c.toDataURL(tipo, q);
    if (urlTokenValida(url) && url.length <= MAX_TOKEN_DATA_URL) return url;
  }
  throw new Error("imagem grande demais");
}
