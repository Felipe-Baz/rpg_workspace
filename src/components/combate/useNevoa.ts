"use client";

import { useEffect, useMemo, useState } from "react";
import type { Combate, Combatente } from "@/lib/combate/tipos";
import { celulasVisiveis, fontesDeVisao, somarExplorado, tokenAparece } from "@/lib/combate/visao";

const VAZIO: ReadonlySet<string> = new Set();
const chaveMemoria = (combateId: string, uid: string | undefined) => `rpg:combate:explorado:${combateId}:${uid ?? "-"}`;

function lerMemoria(k: string): ReadonlySet<string> {
  try {
    const bruto = JSON.parse(localStorage.getItem(k) ?? "[]");
    return Array.isArray(bruto) ? new Set(bruto.filter((x): x is string => typeof x === "string" && /^\d{1,3},\d{1,3}$/.test(x))) : VAZIO;
  } catch { return VAZIO; }
}

/**
 * Névoa de guerra do jogador: o que o grupo enxerga agora (recalculado quando token ou porta mudam) e o que já explorou.
 * A memória fica neste navegador (por combate e jogador): o servidor não guarda o que cada um viu. `undefined` = névoa desligada.
 */
export function useNevoa(combate: Combate | null | undefined, combatentes: readonly Combatente[], uid: string | undefined) {
  const ligada = !!combate?.nevoa;
  const cid = combate?.id;
  // enquanto o combate só se prepara, nada é memorizado: ao começar, vale só o que o grupo enxerga naquele instante
  const preparando = combate?.status === "preparando";
  const grade = combate?.grade;
  const paredes = combate?.paredes;
  const posicoes = combatentes.filter((c) => (c.tipo === "jogador" || c.tipo === "aliado") && !c.derrotado && c.pos).map((c) => `${c.pos!.col},${c.pos!.row}`).join("|");
  const visiveis = useMemo(() => {
    if (!ligada || !grade) return VAZIO;
    return celulasVisiveis(fontesDeVisao(combatentes as Combatente[]), grade, paredes);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só as posições do grupo importam, não o resto dos combatentes
  }, [ligada, grade, paredes, posicoes]);

  const [memoria, setMemoria] = useState<{ cid?: string; celulas: ReadonlySet<string> }>({ celulas: VAZIO });
  useEffect(() => {
    if (!ligada || !cid) return;
    if (preparando) { setMemoria({ cid, celulas: VAZIO }); try { localStorage.removeItem(chaveMemoria(cid, uid)); } catch { /* ok */ } return; }
    setMemoria((m) => {
      const antes = m.cid === cid ? m.celulas : lerMemoria(chaveMemoria(cid, uid));
      const depois = somarExplorado(antes, visiveis);
      if (m.cid === cid && depois === m.celulas) return m;
      if (depois !== antes || m.cid !== cid) { try { localStorage.setItem(chaveMemoria(cid, uid), JSON.stringify([...depois])); } catch { /* sem armazenamento: vale só nesta sessão */ } }
      return { cid, celulas: depois };
    });
  }, [ligada, cid, uid, visiveis, preparando]);

  // combatentes já avistados (ficam na iniciativa mesmo depois de sair da vista); também lembrados neste navegador
  const agora = combatentes.filter((c) => tokenAparece(c, visiveis)).map((c) => c.id).sort().join(",");
  const [vistos, setVistos] = useState<{ cid?: string; ids: ReadonlySet<string> }>({ ids: VAZIO });
  useEffect(() => {
    if (!ligada || !cid) return;
    const k = `${chaveMemoria(cid, uid)}:vistos`;
    if (preparando) { setVistos({ cid, ids: VAZIO }); try { localStorage.removeItem(k); } catch { /* ok */ } return; }
    setVistos((v) => {
      let antes = v.ids;
      if (v.cid !== cid) { try { const b = JSON.parse(localStorage.getItem(k) ?? "[]"); antes = new Set(Array.isArray(b) ? b.filter((x): x is string => typeof x === "string") : []); } catch { antes = VAZIO; } }
      const depois = somarExplorado(antes, new Set(agora ? agora.split(",") : []));
      if (v.cid === cid && depois === v.ids) return v;
      if (depois !== antes) { try { localStorage.setItem(k, JSON.stringify([...depois])); } catch { /* vale só nesta sessão */ } }
      return { cid, ids: depois };
    });
  }, [ligada, cid, uid, agora, preparando]);

  return useMemo(() => {
    if (!ligada) return undefined;
    // a vista atual já conta como explorada mesmo antes de o efeito gravar
    const ids = new Set(vistos.cid === cid && !preparando ? vistos.ids : []);
    for (const id of agora ? agora.split(",") : []) ids.add(id);
    return { visiveis, explorado: memoria.cid === cid && !preparando ? somarExplorado(memoria.celulas, visiveis) : visiveis, vistos: ids as ReadonlySet<string> };
  }, [ligada, visiveis, memoria, vistos, agora, cid, preparando]);
}
