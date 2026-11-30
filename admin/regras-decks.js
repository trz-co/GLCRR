/* Painel GLC RR — regras dos decks comunitários, sem DOM (testável no Node).
   Deck comunitário: lista montada pela comunidade, fora dos torneios, publicada em GLCRR data/decks-comunitarios.json.
   Campos: id, nome, tipo_pokemon, autor (id de jogador, opcional), resumo ("Como jogar", texto da comunidade),
   reservado_para (AAAA-MM-DD, opcional: status "Reservado"; sem ele ou com a data passada, "Disponível"),
   cartas (mesmo formato da decklist montada) e atualizado_em (AAAA-MM-DD). */
(function (raiz) {
  "use strict";

  const RJ = raiz.RegrasJogadores || (typeof require === "function" ? require("./regras-jogadores.js") : null);
  const RC = raiz.RegrasCartas || (typeof require === "function" ? require("./regras-cartas.js") : null);

  /* Mesmo formato aceito pelo site (DECK_COMUNITARIO_ID em assets/js/data.js; o teste site-dados.test.js confere) */
  const DECK_COMUNITARIO_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  const MAX_RESUMO = 2000;
  const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;
  const limpar = v => String(v ?? "").trim().replace(/\s+/g, " ");

  /* id = slug do nome; se já existir, -2, -3... O id não muda depois de criado. */
  function idDeck(nome, existentes) {
    const base = RJ.semAcento(nome).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "") || "deck";
    return RJ.idUnico(base, existentes || []);
  }

  /* Texto "Como jogar": quebras de linha mantidas (parágrafos separados por linha em branco), sem espaços sobrando
     e no máximo uma linha em branco seguida */
  function limparResumo(texto) {
    return String(texto ?? "").replace(/\r\n?/g, "\n").split("\n").map(l => l.replace(/[ \t]+/g, " ").trim()).join("\n")
      .replace(/\n{3,}/g, "\n\n").trim();
  }

  /* Confere o formulário. entrada: { nome, tipo_pokemon, autor, resumo, status ("disponivel" ou "reservado"),
     reservado_para (AAAA-MM-DD), cartas }; hoje (AAAA-MM-DD) recusa reserva com data passada.
     Devolve { dados, erros: { campo: texto } }. As conferências do GLC (60 cartas, singleton, tipo, banlist)
     são de RegrasCartas.conferirLista e só avisam. */
  function validarDeck(entrada, tiposPokemon, idsJogadores, hoje) {
    const reservado = entrada.status === "reservado";
    const dados = {
      nome: limpar(entrada.nome),
      tipo_pokemon: limpar(entrada.tipo_pokemon),
      autor: limpar(entrada.autor),
      resumo: limparResumo(entrada.resumo),
      reservado_para: reservado ? limpar(entrada.reservado_para) : "",
      cartas: RC.sanitizarCartas(entrada.cartas)
    };
    const erros = {};
    if (dados.nome.length < 3 || dados.nome.length > 60) erros.nome = "Use de 3 a 60 caracteres.";
    if (!dados.tipo_pokemon) erros.tipo_pokemon = "Escolha o tipo do deck.";
    else if (!(tiposPokemon || []).includes(dados.tipo_pokemon)) erros.tipo_pokemon = "Escolha um tipo da lista.";
    if (dados.autor && !(idsJogadores || []).includes(dados.autor)) erros.autor = "Escolha um jogador da lista.";
    if (dados.resumo.length > MAX_RESUMO) erros.resumo = `Use até ${MAX_RESUMO} caracteres (agora: ${dados.resumo.length}).`;
    if (reservado) {
      const data = dados.reservado_para;
      const [a, m, d] = data.split("-").map(Number);
      const real = DATA_ISO.test(data) && new Date(Date.UTC(a, m - 1, d)).toISOString().slice(0, 10) === data;
      if (!real) erros.reservado_para = "Informe a data da reserva.";
      else if (hoje && data < hoje) erros.reservado_para = "A data já passou. Escolha hoje ou uma data futura, ou marque Disponível.";
    }
    if (!dados.cartas.length) erros.cartas = "Monte a lista de cartas antes de salvar.";
    return { dados, erros };
  }

  /* Registro gravado no JSON (autor, resumo e reserva vazios ficam de fora) */
  function registroDeck(id, dados, hoje) {
    const r = { id, nome: dados.nome, tipo_pokemon: dados.tipo_pokemon };
    if (dados.autor) r.autor = dados.autor;
    if (dados.resumo) r.resumo = dados.resumo;
    if (dados.reservado_para) r.reservado_para = dados.reservado_para;
    r.cartas = dados.cartas;
    r.atualizado_em = hoje;
    return r;
  }

  /* Mesmo conteúdo (ignora a data de atualização). semStatus: ignora também a reserva, para que trocar só o
     status não mude o "Atualizado em" do deck (a data fala da lista, não do empréstimo). */
  function mesmoDeck(a, b, semStatus) {
    const sem = x => JSON.stringify({ ...(x || {}), atualizado_em: undefined, ...(semStatus ? { reservado_para: undefined } : {}) });
    return sem(a) === sem(b);
  }

  /* Listas montadas do Top 3 dos eventos, para servir de ponto de partida (da mais recente para a mais antiga) */
  function listasDosEventos(decklists, eventos, apelido) {
    const evento = id => (eventos || []).find(e => e.id === id);
    return (decklists || []).filter(d => evento(d.evento_id))
      .map(d => ({ evento_id: d.evento_id, data: evento(d.evento_id).data || "",
        nome: `${apelido ? apelido(d.jogador_id) : d.jogador_id} · ${evento(d.evento_id).nome || d.evento_id}`,
        cartas: RC.sanitizarCartas(d.cartas) }))
      .filter(x => x.cartas.length)
      .sort((a, b) => String(b.data).localeCompare(String(a.data)));
  }

  const api = { DECK_COMUNITARIO_ID, MAX_RESUMO, idDeck, limparResumo, validarDeck, registroDeck, mesmoDeck, listasDosEventos };
  if (typeof module === "object" && module.exports) module.exports = api;
  raiz.RegrasDecks = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
