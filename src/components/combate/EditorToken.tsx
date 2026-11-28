"use client";

import { useRef, useState } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { ImagePlus, Trash2 } from "lucide-react";
import { db } from "@/lib/firebase";
import { MAX_TOKEN_DATA_URL, urlTokenValida } from "@/lib/combate/token";
import { toast } from "../ui/Toasts";

const LADO = 128;

/** Recorta o centro da imagem num quadrado e reduz até caber no limite do token (WebP; JPEG se o navegador não gerar WebP). */
async function prepararToken(arquivo: File): Promise<string> {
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

/** Token do personagem: o jogador envia uma imagem (recortada em quadrado) que vira o token dele no mapa e na ordem de iniciativa. */
export default function EditorToken({ mesaId, uid, atual }: { mesaId: string; uid: string; atual?: string }) {
  const arquivo = useRef<HTMLInputElement>(null);
  const [ocupado, setOcupado] = useState(false);
  const imagem = urlTokenValida(atual) ? atual : undefined;

  async function salvar(valor: string) {
    setOcupado(true);
    try {
      await updateDoc(doc(db, "mesas", mesaId, "personagens", uid), { tokenImagem: valor });
      toast(valor ? "Token atualizado." : "Token removido.");
    } catch { toast("Não foi possível salvar o token.", "erro"); } finally { setOcupado(false); }
  }
  async function escolher(f: File | undefined) {
    if (!f) return;
    if (!f.type.startsWith("image/")) return toast("Escolha um arquivo de imagem.", "erro");
    try { await salvar(await prepararToken(f)); } catch { toast("Não foi possível usar essa imagem.", "erro"); }
  }

  return (
    <div className="mb-3 flex items-center gap-3">
      <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-gold bg-card-2 text-xs text-muted">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {imagem ? <img src={imagem} alt="Seu token" className="h-full w-full object-cover" /> : "sem token"}
      </span>
      <div className="min-w-0 text-xs text-muted">
        <p>Seu token no mapa. A imagem é recortada em quadrado.</p>
        <div className="mt-1.5 flex flex-wrap gap-2">
          <button type="button" disabled={ocupado} onClick={() => arquivo.current?.click()} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-foreground hover:border-accent-hover disabled:opacity-50"><ImagePlus size={12} /> {imagem ? "Trocar imagem" : "Escolher imagem"}</button>
          {imagem && <button type="button" disabled={ocupado} onClick={() => void salvar("")} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 hover:text-danger disabled:opacity-50"><Trash2 size={12} /> Remover</button>}
        </div>
        <input ref={arquivo} type="file" accept="image/*" className="hidden" onChange={(e) => { void escolher(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
    </div>
  );
}
