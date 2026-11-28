// Gera src/data/dnd5e/mm/monstros.json (bestiário completo do Tracking de combate) a partir do bestiário em
// docs/referencias/bestiario/ (monstros, apêndice A e B). Rodar à mão: `node scripts/dnd5e/gerar-monstros.mjs`.
// Um monstro por "## Bloco de estatísticas: <nome>". Ações de covil (texto de ambientação) não entram nesta versão.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const RAIZ = new URL("../../", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const PASTAS = ["monstros", "apendice-a-criaturas-diversas", "apendice-b-personagens-do-mestre"].map((p) => join(RAIZ, "docs/referencias/bestiario", p));
const SAIDA_DIR = join(RAIZ, "src/data/dnd5e/mm");
const SAIDA = join(SAIDA_DIR, "monstros.json");

const num = (s) => Number(String(s).replace(/[–−]/g, "-").replace(",", ".").replace(/^\+/, ""));
const slug = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const ndNum = (s) => (s.includes("/") ? Number(s.split("/")[0]) / Number(s.split("/")[1]) : Number(s));
// o valor vai até o fim da linha ou até o próximo rótulo em negrito (algumas linhas do PDF juntam dois campos)
const campo = (txt, rotulo) => (new RegExp(`\\*\\*${rotulo}\\*\\*\\s*([^\\n]*)`).exec(txt)?.[1] ?? "").split(/(?:^|\s)\*\*[A-ZÀ-Ú]/)[0].trim();
const limpa = (s) => s.replace(/\*\*\*?|\*/g, "").replace(/\s+/g, " ").trim();
const TAMANHOS = { miúdo: "Miúdo", miúda: "Miúdo", pequeno: "Pequeno", pequena: "Pequeno", médio: "Médio", média: "Médio", grande: "Grande", enorme: "Enorme", imenso: "Imenso", imensa: "Imenso", colossal: "Imenso" };

/** "***Nome***. texto" (parágrafos) → [{ nome, texto }]. Aceita também linhas "**Nome**. texto" das ações lendárias. */
function paragrafos(bloco) {
  const out = [];
  for (const p of bloco.split(/\n\n|  \n/)) {
    const m = /^\*{2,3}([^*]+)\*{2,3}\.?\s*([\s\S]*)$/.exec(p.trim());
    if (m && m[2]) out.push({ nome: m[1].trim().replace(/\.$/, ""), texto: limpa(m[2]) });
  }
  return out;
}

/** "Ataque Corpo-a-Corpo com Arma: +5 para atingir, alcance 1,5 m, um alvo. Acerto: 10 (2d6 + 3) de dano cortante." */
function lerAtaque(nome, texto) {
  const m = /^Ataque (Corpo-a-Corpo|à Distância|Corpo-a-Corpo ou à Distância|Mágico[^:]*|com Magia[^:]*)[^:]*:\s*([+–−-]\d+) para atingir,\s*(.*?)\.\s*Acerto:\s*(.*)$/i.exec(texto);
  if (!m) return null;
  const d = /^(?:\d+\s*)?\((\d+d\d+)(?:\s*([+–−-])\s*(\d+))?\)\s*de dano\s+(?:de\s+)?(\p{L}+)/iu.exec(m[4]);
  const fixo = !d && /^(\d+)\s+de dano\s+(?:de\s+)?(\p{L}+)/iu.exec(m[4]);
  if (!d && !fixo) return null;
  return {
    nome, bonus: num(m[2]), alcance: m[3].replace(/, (um|uma) .*/i, ""),
    dano: d ? d[1] : fixo[1], bonusDano: d && d[3] ? (d[2] === "+" ? 1 : -1) * Number(d[3]) : 0, tipoDano: d ? d[4] : fixo[2],
  };
}

/** Divide o bloco nas seções "### …" (Ações, Reações, Ações Lendárias). */
function secoes(bloco) {
  const partes = bloco.split(/^### /m);
  const out = { cabeca: partes[0] };
  for (const p of partes.slice(1)) {
    const nl = p.indexOf("\n");
    out[p.slice(0, nl).trim().toLowerCase()] = p.slice(nl + 1);
  }
  return out;
}

function lerMonstro(bloco, nome) {
  const s = secoes(bloco);
  const cabeca = s.cabeca;
  const tipoLinha = /^\*([^*\n]+)\*\s*$/m.exec(cabeca)?.[1]?.trim();
  const ndTxt = campo(cabeca, "Nível de Desafio");
  const nd = /^(\S+)/.exec(ndTxt)?.[1];
  const xp = Number(String(/\(([\d.]+)\s*XP\)/.exec(ndTxt)?.[1] ?? "0").replace(/\./g, ""));
  const pvL = campo(cabeca, "Pontos de Vida");
  const pv = Number(/^(\d+)/.exec(pvL)?.[1]);
  const tab = /\|\s*(\d+) \(([^)]*)\)\s*\|\s*(\d+) \([^)]*\)\s*\|\s*(\d+) \([^)]*\)\s*\|\s*(\d+) \([^)]*\)\s*\|\s*(\d+) \([^)]*\)\s*\|\s*(\d+) \([^)]*\)\s*\|/.exec(cabeca);
  const ca = Number(/^(\d+)/.exec(campo(cabeca, "Classe de Armadura"))?.[1]);
  if (!tipoLinha || !nd || !pv || !tab || !ca) return { erro: `${nome}: ${[!tipoLinha && "tipo", !nd && "nd", !pv && "pv", !tab && "atributos", !ca && "ca"].filter(Boolean).join(", ")}` };
  const atr = { for: Number(tab[1]), des: Number(tab[3]), con: Number(tab[4]), int: Number(tab[5]), sab: Number(tab[6]), car: Number(tab[7]) };
  // "Humanoide Pequeno (goblinoide), neutro e mau": o tamanho é a primeira palavra de tamanho antes da vírgula
  const [tipoTam, tendencia = ""] = tipoLinha.split(/,\s*(.+)$/);
  const palavraTam = tipoTam.split(/\s+/).find((w) => TAMANHOS[w.toLowerCase()]);
  const tamanho = palavraTam ? TAMANHOS[palavraTam.toLowerCase()] : "Médio";
  const tipo = tipoTam.replace(palavraTam ?? "\u0000", "").replace(/\s+/g, " ").trim();
  const salvaguardas = {};
  for (const p of campo(cabeca, "Testes de Resistência").split(",")) { const m = /^\s*(For|Des|Con|Int|Sab|Car)\s+([+–−-]\d+)/i.exec(p); if (m) salvaguardas[m[1].toLowerCase()] = num(m[2]); }
  const pericias = {};
  for (const p of campo(cabeca, "Perícias").split(",")) { const m = /^\s*(.+?)\s+([+–−-]\d+)\s*$/.exec(p); if (m) pericias[m[1]] = num(m[2]); }

  // características: parágrafos "***Nome***. texto" antes das seções
  const depoisNd = cabeca.slice(cabeca.indexOf("**Nível de Desafio**"));
  const tracos = paragrafos(depoisNd.slice(depoisNd.indexOf("\n")));
  const acoes = [], ataques = [];
  for (const a of paragrafos(s["ações"] ?? "")) {
    const at = lerAtaque(a.nome, a.texto);
    if (at) ataques.push(at); else acoes.push(a);
  }
  const reacoes = paragrafos(s["reações"] ?? "");
  const lend = s["ações lendárias"];
  const lendarias = lend ? { intro: limpa(lend.split(/\n\n/)[0]), acoes: paragrafos(lend.split(/\n\n/).slice(1).join("\n\n")).map((a) => ({ ...a, custo: Number(/Custa (\d)/.exec(a.nome)?.[1] ?? 1), nome: a.nome.replace(/\s*\(Custa \d Ações?\)/, "") })) } : undefined;
  const defesas = (r) => campo(cabeca, r) || undefined;
  const deslocamento = campo(cabeca, "Deslocamento");
  return {
    id: slug(nome), nome, tamanho, tipo, tendencia,
    nd, ndNum: ndNum(nd), xp, ca, caTexto: campo(cabeca, "Classe de Armadura"), pv, pvTexto: pvL, pvDado: /\((\d+d\d+(?:\s*[+–−-]\s*\d+)?)\)/.exec(pvL)?.[1]?.replace(/\s+/g, "") ?? "",
    deslocamento, atributos: atr, salvaguardas, pericias,
    resistencias: defesas("Resistência a Dano"), vulnerabilidades: defesas("Vulnerabilidade a Dano"), imunidades: defesas("Imunidade a Dano"), imunidadesCondicao: defesas("Imunidade a Condição"),
    sentidos: campo(cabeca, "Sentidos"), idiomas: campo(cabeca, "Idiomas"),
    tracos, ataques, acoes, reacoes, ...(lendarias ? { lendarias } : {}),
  };
}

const monstros = [];
const erros = [];
const vistos = new Set();
for (const pasta of PASTAS) {
  for (const arq of readdirSync(pasta).filter((a) => a.endsWith(".md") && a !== "introducao.md").sort()) {
    const txt = readFileSync(join(pasta, arq), "utf8").split(String.fromCharCode(13)).join("");
    for (const parte of txt.split(/^## Bloco de estatísticas: /m).slice(1)) {
      const nome = parte.split("\n")[0].trim();
      const corpo = parte.slice(parte.indexOf("\n") + 1).split(/^## (?!#)/m)[0]; // até a próxima seção de nível 2
      const r = lerMonstro(corpo, nome);
      if (r.erro) { erros.push(r.erro); continue; }
      let id = r.id; for (let n = 2; vistos.has(id); n++) id = `${r.id}-${n}`;
      vistos.add(id);
      monstros.push({ ...r, id });
    }
  }
}
monstros.sort((a, b) => a.ndNum - b.ndNum || a.nome.localeCompare(b.nome, "pt"));
mkdirSync(SAIDA_DIR, { recursive: true });
writeFileSync(SAIDA, JSON.stringify(monstros) + "\n");
console.log(`${monstros.length} monstros → ${SAIDA}`);
if (erros.length) console.warn(`${erros.length} ignorados:\n  ${erros.join("\n  ")}`);
