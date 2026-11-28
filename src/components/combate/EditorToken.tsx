"use client";

import { useRef, useState } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { ImagePlus, Trash2 } from "lucide-react";
import { db } from "@/lib/firebase";
import { urlTokenValida } from "@/lib/combate/token";
import { prepararToken } from "@/lib/combate/prepararToken";
import { definirFotoPersonagem } from "@/lib/mesas";
import { useMesaAtual } from "../shell/MesaContext";
import { toast } from "../ui/Toasts";

/** Token do personagem: o jogador envia uma imagem (recortada em quadrado) que vira o token dele no mapa e na ordem de iniciativa. */
export default function EditorToken({ mesaId, uid, atual }: { mesaId: string; uid: string; atual?: string }) {
  const arquivo = useRef<HTMLInputElement>(null);
  const [ocupado, setOcupado] = useState(false);
  const imagem = urlTokenValida(atual) ? atual : undefined;

  const mesa = useMesaAtual();
  const jogador = mesa.jogadores.find((j) => j.uid === uid);

  async function salvar(valor: string) {
    setOcupado(true);
    try {
      await updateDoc(doc(db, "mesas", mesaId, "personagens", uid), { tokenImagem: valor });
      // o token também é a foto de perfil do jogador (ao remover, só apaga a foto se ela for este token)
      if (jogador && (valor || jogador.foto === imagem)) await definirFotoPersonagem(mesaId, jogador.id, valor).catch(() => {});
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
        <p>Seu token no mapa e foto de perfil. A imagem é recortada em quadrado.</p>
        <div className="mt-1.5 flex flex-wrap gap-2">
          <button type="button" disabled={ocupado} onClick={() => arquivo.current?.click()} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-foreground hover:border-accent-hover disabled:opacity-50"><ImagePlus size={12} /> {imagem ? "Trocar imagem" : "Escolher imagem"}</button>
          {imagem && <button type="button" disabled={ocupado} onClick={() => void salvar("")} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 hover:text-danger disabled:opacity-50"><Trash2 size={12} /> Remover</button>}
        </div>
        <input ref={arquivo} type="file" accept="image/*" className="hidden" onChange={(e) => { void escolher(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
    </div>
  );
}
