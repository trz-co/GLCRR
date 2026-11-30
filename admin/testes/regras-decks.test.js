/* Testes das regras dos decks comunitários. Rodar com: node --test admin/testes/*.test.js */
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const R = require("../regras-decks.js");

const TIPOS = ["Planta", "Fogo", "Psíquico"];
const IDS = ["rosso", "saymon"];
const CARTAS = [{ qtd: 1, nome: "Duskull", colecao: "SFA", numero: "18", categoria: "Pokémon" },
  { qtd: 7, nome: "Psychic Energy", colecao: "SVE", numero: "5", categoria: "Energia", basica: true }];

test("id do deck: slug do nome, sem repetir", () => {
  assert.strictEqual(R.idDeck("Psíquico com Dusknoir!", []), "psiquico-com-dusknoir");
  assert.strictEqual(R.idDeck("Psíquico com Dusknoir", ["psiquico-com-dusknoir"]), "psiquico-com-dusknoir-2");
  assert.strictEqual(R.idDeck("!!!", []), "deck");
  assert.ok(R.DECK_COMUNITARIO_ID.test(R.idDeck("Água & Gelo — versão 2", [])));
});

test("deck válido", () => {
  const r = R.validarDeck({ nome: "  Psíquico   Dusknoir ", tipo_pokemon: "Psíquico", autor: "rosso",
    resumo: "Primeiro  parágrafo.\r\n\r\n\r\n\r\nSegundo.  ", cartas: CARTAS }, TIPOS, IDS);
  assert.deepStrictEqual(r.erros, {});
  assert.strictEqual(r.dados.nome, "Psíquico Dusknoir");
  assert.strictEqual(r.dados.resumo, "Primeiro parágrafo.\n\nSegundo.");
  assert.strictEqual(r.dados.cartas.length, 2);
  const reg = R.registroDeck("psiquico-dusknoir", r.dados, "2026-11-28");
  assert.deepStrictEqual(Object.keys(reg), ["id", "nome", "tipo_pokemon", "autor", "resumo", "cartas", "atualizado_em"]);
});

test("deck inválido", () => {
  const r = R.validarDeck({ nome: "X", tipo_pokemon: "Outro", autor: "ninguem", resumo: "a".repeat(R.MAX_RESUMO + 1), cartas: [{ nome: "", qtd: 1 }] }, TIPOS, IDS);
  assert.deepStrictEqual(Object.keys(r.erros).sort(), ["autor", "cartas", "nome", "resumo", "tipo_pokemon"]);
  assert.ok(R.validarDeck({ nome: "Deck", tipo_pokemon: "", cartas: CARTAS }, TIPOS, IDS).erros.tipo_pokemon);
});

test("registro sem autor e sem resumo; mesmo deck ignora a data", () => {
  const { dados } = R.validarDeck({ nome: "Deck Fogo", tipo_pokemon: "Fogo", autor: "", resumo: "", cartas: CARTAS }, TIPOS, IDS);
  const a = R.registroDeck("deck-fogo", dados, "2026-11-01");
  assert.ok(!("autor" in a) && !("resumo" in a));
  assert.ok(R.mesmoDeck(a, R.registroDeck("deck-fogo", dados, "2026-11-28")));
  assert.ok(!R.mesmoDeck(a, { ...a, nome: "Outro" }));
});

test("listas dos eventos como ponto de partida", () => {
  const eventos = [{ id: "e1", nome: "1º Torneio", data: "2026-05-31" }, { id: "e2", nome: "2º Torneio", data: "2026-07-26" }];
  const decklists = [{ evento_id: "e1", jogador_id: "rosso", cartas: CARTAS }, { evento_id: "e2", jogador_id: "saymon", cartas: CARTAS },
    { evento_id: "e2", jogador_id: "rosso", imagem: "x.jpg" }, { evento_id: "zz", jogador_id: "rosso", cartas: CARTAS }];
  const l = R.listasDosEventos(decklists, eventos, id => id.toUpperCase());
  assert.deepStrictEqual(l.map(x => x.nome), ["SAYMON · 2º Torneio", "ROSSO · 1º Torneio"]);
});

test("status do deck: reserva com data", () => {
  const base = { nome: "Psíquico", tipo_pokemon: "Psíquico", cartas: CARTAS };
  const ok = R.validarDeck({ ...base, status: "reservado", reservado_para: "2026-12-05" }, TIPOS, IDS, "2026-11-30");
  assert.deepStrictEqual(ok.erros, {});
  const reg = R.registroDeck("psiquico", ok.dados, "2026-11-30");
  assert.deepStrictEqual(Object.keys(reg), ["id", "nome", "tipo_pokemon", "reservado_para", "cartas", "atualizado_em"]);
  assert.strictEqual(reg.reservado_para, "2026-12-05");
  /* hoje vale; data passada, vazia ou inexistente não */
  assert.deepStrictEqual(R.validarDeck({ ...base, status: "reservado", reservado_para: "2026-11-30" }, TIPOS, IDS, "2026-11-30").erros, {});
  ["2026-11-29", "", "2026-02-30", "05/12/2026"].forEach(data =>
    assert.ok(R.validarDeck({ ...base, status: "reservado", reservado_para: data }, TIPOS, IDS, "2026-11-30").erros.reservado_para, data));
  /* Disponível descarta a data */
  const disp = R.validarDeck({ ...base, status: "disponivel", reservado_para: "2026-12-05" }, TIPOS, IDS, "2026-11-30");
  assert.strictEqual("reservado_para" in R.registroDeck("psiquico", disp.dados, "2026-11-30"), false);
});

test("mesmoDeck pode ignorar só a reserva", () => {
  const a = { id: "x", nome: "X", reservado_para: "2026-12-05", atualizado_em: "2026-11-01" };
  const b = { id: "x", nome: "X", atualizado_em: "2026-11-30" };
  assert.strictEqual(R.mesmoDeck(a, b), false);
  assert.strictEqual(R.mesmoDeck(a, b, true), true);
  assert.strictEqual(R.mesmoDeck(a, { ...b, nome: "Y" }, true), false);
});
