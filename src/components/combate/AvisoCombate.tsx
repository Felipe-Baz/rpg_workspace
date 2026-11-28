"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { Swords } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useCombateAtivo } from "@/lib/combate/combates";
import { nativaLigadaVisivel } from "@/lib/extensoes/nativas";
import type { Mesa } from "@/lib/mesas";

/**
 * Lado do jogador (montado no ShellBase): quando o mestre inicia um combate, leva o jogador à tela de combate uma única vez
 * por combate (depois ele pode sair para a ficha ou o diário) e mantém um atalho visível enquanto o combate durar.
 */
export default function AvisoCombate({ mesa }: { mesa: Mesa }) {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const souMestre = mesa.donoUid === user?.uid;
  const ligada = nativaLigadaVisivel(mesa, "tracking-de-combate", "jogador") && !souMestre; // o mestre usa a mesa de controle
  const { combate } = useCombateAtivo(mesa.id, false, ligada);
  const destino = `/mesas/${mesa.id}/jogador/combate`;
  const naTela = pathname === destino;
  const cid = combate?.id;

  useEffect(() => {
    if (!cid || naTela) return;
    const chave = `rpg:combate-levado:${cid}`;
    try {
      if (sessionStorage.getItem(chave)) return;
      sessionStorage.setItem(chave, "1");
    } catch { /* sem storage: leva de novo a cada carga, sem prejuízo */ }
    router.push(destino);
  }, [cid, naTela, destino, router]);

  if (!combate || naTela) return null;
  return (
    <Link href={destino} role="status" className="fixed bottom-20 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-gold bg-card px-4 py-2 text-sm font-semibold text-gold shadow-xl shadow-black/30 hover:bg-card-2 sm:bottom-6">
      <Swords size={16} /> Combate em andamento · voltar ao mapa
    </Link>
  );
}
