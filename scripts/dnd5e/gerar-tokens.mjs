// Gera os tokens dos monstros do Tracking de combate: public/tokens/monstros/<id>.webp (quadrado, 160 px) e o índice
// src/data/dnd5e/mm/tokens.json ({ id → arquivo }). Usa as ilustrações do bestiário em docs/referencias/bestiario/imagens/.
// Rodar à mão: `node scripts/dnd5e/gerar-tokens.mjs`. O id é o mesmo de gerar-monstros.mjs (slug do nome do bloco de estatísticas).
//
// Qual imagem vale para cada monstro, no .md da família:
//   1) a imagem entre o título (###) da criatura e o bloco de estatísticas dela;
//   2) senão, a primeira imagem do arquivo (a ilustração da família).
// Monstro de um arquivo sem nenhuma imagem fica sem token (a tela mostra as iniciais).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const RAIZ = new URL("../../", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const BASE = join(RAIZ, "docs/referencias/bestiario");
const PASTAS = ["monstros", "apendice-a-criaturas-diversas", "apendice-b-personagens-do-mestre"];
const SAIDA_IMG = join(RAIZ, "public/tokens/monstros");
const SAIDA_JSON = join(RAIZ, "src/data/dnd5e/mm/tokens.json");
const LADO = 160;

const slug = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const RE_IMG = /!\[[^\]]*\]\(\.\.\/imagens\/([^)]+)\)/;

/** nome (slug) → arquivo da imagem, para um .md. */
function imagensDoArquivo(txt) {
  const linhas = txt.split(/\r?\n/);
  const primeira = linhas.map((l) => RE_IMG.exec(l)?.[1]).find(Boolean);
  const out = new Map();
  let ultimoTitulo = 0; // linha do último título (#, ##, ###) que NÃO é bloco de estatísticas
  linhas.forEach((l, i) => {
    const bloco = /^##\s+Bloco de estatísticas:\s*(.+)$/.exec(l);
    if (bloco) {
      const entre = linhas.slice(ultimoTitulo, i).map((x) => RE_IMG.exec(x)?.[1]).filter(Boolean);
      out.set(slug(bloco[1].trim()), entre.length ? entre[entre.length - 1] : primeira);
    } else if (/^#{1,3}\s/.test(l) && !/^###\s+(Ações|Reações|Ações Lendárias|Ações de Covil)/.test(l)) ultimoTitulo = i;
  });
  return out;
}

mkdirSync(SAIDA_IMG, { recursive: true });
const indice = {};
const fonte = {}; // id → "ilustração" | "manual" | "alias: base" | "gerado: ícone"
let semImagem = 0;
for (const pasta of PASTAS) {
  for (const arq of readdirSync(join(BASE, pasta)).filter((f) => f.endsWith(".md"))) {
    const mapa = imagensDoArquivo(readFileSync(join(BASE, pasta, arq), "utf8"));
    for (const [id, img] of mapa) {
      if (!img || !existsSync(join(BASE, "imagens", img))) { semImagem++; continue; }
      if (indice[id]) continue; // mesmo id em dois lugares: vale o primeiro
      // recorte quadrado: em ilustração "em pé" parte do topo (cabeça e tronco); em paisagem, do centro. Fundo branco mantido.
      const origem = join(BASE, "imagens", img);
      const { width: w, height: h } = await sharp(origem).metadata();
      const lado = Math.min(w, h);
      const topo = h > w ? Math.round((h - w) * 0.12) : Math.round((h - lado) / 2);
      const esq = Math.round((w - lado) / 2);
      await sharp(origem).extract({ left: esq, top: topo, width: lado, height: lado }).resize(LADO, LADO).webp({ quality: 78 }).toFile(join(SAIDA_IMG, `${id}.webp`));
      indice[id] = `${id}.webp`;
      fonte[id] = "ilustração";
    }
  }
}
const monstros = JSON.parse(readFileSync(join(RAIZ, "src/data/dnd5e/mm/monstros.json"), "utf8"));

// arte própria: basta soltar `docs/referencias/bestiario/tokens-manuais/<id>.(webp|png|jpg)`; vale mais que qualquer outra origem
const MANUAIS = join(BASE, "tokens-manuais");
if (existsSync(MANUAIS)) {
  for (const arq of readdirSync(MANUAIS)) {
    const m = /^(.+)\.(webp|png|jpe?g)$/i.exec(arq);
    if (!m || !monstros.some((x) => x.id === m[1])) continue;
    const origemImg = join(MANUAIS, arq);
    const { width: w, height: h } = await sharp(origemImg).metadata();
    const lado = Math.min(w, h);
    await sharp(origemImg).extract({ left: Math.round((w - lado) / 2), top: Math.round((h - lado) / 2), width: lado, height: lado }).resize(LADO, LADO).webp({ quality: 80 }).toFile(join(SAIDA_IMG, `${m[1]}.webp`));
    indice[m[1]] = `${m[1]}.webp`;
    fonte[m[1]] = "manual";
  }
}

// variantes do mesmo bicho sem ilustração própria: usam a da forma comum ou a da forma gigante
const ALIAS = { "escorpiao-gigante": "escorpiao", "lobo-atroz": "lobo", rato: "rato-gigante", "enxame-de-ratos": "rato-gigante", aguia: "aguia-gigante", aranha: "aranha-gigante", gorila: "gorila-gigante" };
for (const [alias, base] of Object.entries(ALIAS)) if (!indice[alias] && indice[base]) { indice[alias] = indice[base]; fonte[alias] = `alias: ${base}`; }

// o resto (animais comuns e PdMs dos apêndices não têm ilustração): token gerado com o ícone do bicho sobre uma cor do tipo
const ICONES = [
  [/aranha|besouro|inseto/, "bug"], [/rato|ratos/, "rat"], [/arminho|texugo/, "squirrel"], [/gato|pantera|leao|tigre|sabre/, "cat"], [/mastim|hiena|chacal|worg|cao|lobo/, "dog"],
  [/aguia|abutre|corvo|coruja|falcao|morcego/, "bird"], [/tubarao|piranha|baleia|polvo|cavalo-marinho/, "fish"], [/cobra|serpente|centopeia/, "worm"],
  [/caranguejo/, "shell"], [/sapo|^ra-|lagarto|crocodilo/, "turtle"],
];
const iconeDe = (m) => /^Planta/.test(m.tipo) ? "leaf" : /^Humanoide/.test(m.tipo) ? "user" : (ICONES.find(([re]) => re.test(m.id))?.[1] ?? "paw-print");
const corDe = (m) => /^Planta/.test(m.tipo) ? "#3d7a4a" : /^Humanoide/.test(m.tipo) ? "#3f5a7a" : /^Enxame/.test(m.tipo) ? "#8a5a2b" : /^Besta/.test(m.tipo) ? "#566b3c" : "#5a4a7a";
async function noIcone(nome) {
  // o ícone vem do lucide-react (já é dependência): lê a lista de traços do arquivo do ícone
  const txt = readFileSync(join(RAIZ, `node_modules/lucide-react/dist/esm/icons/${nome}.mjs`), "utf8");
  const bruto = /node:\s*(\[[\s\S]*\])\s*,?\s*\n\};/.exec(txt)?.[1];
  if (!bruto) throw new Error(`ícone ${nome} não reconhecido`);
  const traços = new Function(`return ${bruto}`)();
  return traços.map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).filter(([k]) => k !== "key").map(([k, v]) => `${k}="${v}"`).join(" ")}/>`).join("");
}
let gerados = 0;
for (const m of monstros) {
  if (indice[m.id]) continue;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${LADO}" height="${LADO}" viewBox="0 0 ${LADO} ${LADO}"><defs><radialGradient id="g" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="${corDe(m)}" stop-opacity=".75"/><stop offset="1" stop-color="${corDe(m)}"/></radialGradient></defs><rect width="${LADO}" height="${LADO}" fill="url(#g)"/><g transform="translate(${LADO * 0.2} ${LADO * 0.2}) scale(${(LADO * 0.6) / 24})" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" opacity=".92">${await noIcone(iconeDe(m))}</g></svg>`;
  await sharp(Buffer.from(svg)).webp({ quality: 80 }).toFile(join(SAIDA_IMG, `${m.id}.webp`));
  indice[m.id] = `${m.id}.webp`;
  fonte[m.id] = `gerado: ${iconeDe(m)}`;
  gerados++;
}
console.log(`${gerados} tokens genéricos (ícone do bicho) para monstros sem ilustração.`);
writeFileSync(SAIDA_JSON, JSON.stringify(Object.fromEntries(Object.entries(indice).sort(([a], [b]) => a.localeCompare(b))), null, 1) + "\n");
console.log(`${Object.keys(indice).length} tokens gerados; ${semImagem} bloco(s) sem imagem.`);

// relatório do que ainda não tem arte própria (docs/planejamento/imagens-faltantes-bestiario.md)
const faltam = monstros.filter((m) => fonte[m.id] !== "ilustração" && fonte[m.id] !== "manual");
const grupos = new Map();
for (const m of faltam) {
  const tipo = m.tipo.replace(/\s*\(.*\)/, "");
  grupos.set(tipo, [...(grupos.get(tipo) ?? []), m]);
}
const linhas = [
  "# Bestiário: monstros sem ilustração própria no token",
  "",
  `Gerado por \`node scripts/dnd5e/gerar-tokens.mjs\` (não editar à mão). ${monstros.length} monstros no total; **${faltam.length}** ainda sem arte própria (${monstros.length - faltam.length} têm).`,
  "",
  "Todos têm token no mapa: os de origem `alias` usam a ilustração de uma forma próxima, e os `gerado` mostram um ícone do bicho sobre uma cor do tipo.",
  "",
  "## Como preencher",
  "",
  "Solte a imagem em `docs/referencias/bestiario/tokens-manuais/<id>.webp` (ou `.png`/`.jpg`), com o **id** da tabela abaixo, e rode o script de novo. Ela é recortada em quadrado pelo centro e substitui o token atual. Quanto mais próxima de quadrada e com o bicho centralizado, melhor.",
  "",
];
for (const [tipo, lista] of [...grupos].sort(([a], [b]) => a.localeCompare(b))) {
  linhas.push(`## ${tipo} (${lista.length})`, "", "| Monstro | id | ND | Hoje usa |", "|---|---|---|---|");
  for (const m of lista.sort((a, b) => a.nome.localeCompare(b.nome))) linhas.push(`| ${m.nome} | \`${m.id}\` | ${m.nd} | ${fonte[m.id]} |`);
  linhas.push("");
}
writeFileSync(join(RAIZ, "docs/planejamento/imagens-faltantes-bestiario.md"), linhas.join("\n"));
console.log(`Relatório: ${faltam.length} monstros sem arte própria.`);
