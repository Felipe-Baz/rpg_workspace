import test from "node:test";
import assert from "node:assert/strict";
import { idPeloNome, imagemDoCombatente, tokenDoMonstro, urlTokenValida } from "./token.ts";

const INDICE = { goblin: "goblin.webp" };

test("urlTokenValida aceita data URL de imagem e caminho de token, e recusa o resto", () => {
  assert.ok(urlTokenValida("data:image/webp;base64,AAAA"));
  assert.ok(urlTokenValida("/tokens/monstros/goblin.webp"));
  assert.ok(!urlTokenValida("https://exemplo.com/a.png"));
  assert.ok(!urlTokenValida("javascript:alert(1)"));
  assert.ok(!urlTokenValida("data:image/svg+xml;base64,AAAA"));
  assert.ok(!urlTokenValida("/tokens/monstros/../x.webp"));
  assert.ok(!urlTokenValida(`data:image/webp;base64,${"A".repeat(70_000)}`));
  assert.ok(!urlTokenValida(undefined));
});

test("tokenDoMonstro só devolve o que existe no índice", () => {
  assert.equal(tokenDoMonstro("goblin", INDICE), "/tokens/monstros/goblin.webp");
  assert.equal(tokenDoMonstro("dragao", INDICE), undefined);
  assert.equal(tokenDoMonstro(undefined, INDICE), undefined);
});

test("imagemDoCombatente prefere a imagem própria e cai no token do monstro", () => {
  assert.equal(imagemDoCombatente({ imagem: "data:image/png;base64,AAAA", monstroId: "goblin" }, INDICE), "data:image/png;base64,AAAA");
  assert.equal(imagemDoCombatente({ monstroId: "goblin" }, INDICE), "/tokens/monstros/goblin.webp");
  assert.equal(imagemDoCombatente({ imagem: "https://x/y.png", monstroId: "dragao" }, INDICE), undefined);
});

test("monstro criado à mão pega o token do bestiário pelo nome; jogador e monstro com id não", () => {
  assert.equal(idPeloNome("Goblin 2"), "goblin");
  assert.equal(idPeloNome("Águia Gigante"), "aguia-gigante");
  assert.equal(imagemDoCombatente({ nome: "Goblin 3" }, INDICE), "/tokens/monstros/goblin.webp");
  assert.equal(imagemDoCombatente({ nome: "Goblin", uid: "u1" }, INDICE), undefined, "jogador não herda token de monstro");
  assert.equal(imagemDoCombatente({ nome: "Goblin", monstroId: "dragao" }, INDICE), undefined, "monstro do bestiário sem imagem mostra iniciais");
  assert.equal(imagemDoCombatente({ nome: "Desconhecido" }, INDICE), undefined);
});
