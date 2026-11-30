/* Painel GLC RR — tela de Decks comunitários: lista, cadastro, edição e exclusão.
   Grava em GLCRR data/decks-comunitarios.json. Aparece no site em #decks/comunitarios.
   A lista de cartas usa o montador de decklist (EditorCartas); o texto "Como jogar" é escrito pela comunidade. */
(function () {
  "use strict";

  const R = RegrasDecks;
  const ARQ = "data/decks-comunitarios.json";
  let recado = "";

  async function carregar() {
    const [dk, jog, cfg, dl, ev] = await Promise.all([
      GitHub.lerJSON("publico", ARQ, []),
      GitHub.lerJSON("publico", "data/jogadores.json"),
      GitHub.lerJSON("publico", "data/config.json", {}),
      GitHub.lerJSON("publico", "data/decklists.json", []),
      GitHub.lerJSON("publico", "data/eventos.json", [])
    ]);
    return { decks: Array.isArray(dk.dados) ? dk.dados : [], jogadores: jog.dados, tiposPokemon: cfg.dados.tipos_pokemon || [],
      decklists: dl.dados, eventos: ev.dados };
  }

  let banlistPromessa = null;
  const lerBanlist = () => banlistPromessa || (banlistPromessa = GitHub.lerJSON("publico", "data/banlist.json", { cartas: [] })
    .then(r => r.dados).catch(() => { banlistPromessa = null; return { cartas: [] }; }));

  function mostrarMensagem(el, texto, tipo) {
    el.textContent = texto;
    el.classList.toggle("erro", tipo === "erro");
    el.classList.toggle("ok", tipo === "ok");
  }

  const iconeTipo = tipo => {
    const s = slugTipo(tipo);
    return TIPOS_COM_ICONE.includes(s) ? `<img src="../assets/img/tipos/${s}.png" alt="" width="28" height="28">` : esc((tipo || "?").charAt(0));
  };

  /* ---------- Lista ---------- */

  async function lista(tela) {
    tela.innerHTML = `
      <div class="adm-topo">
        <div><p class="eyebrow">Site · Decks</p><h1 id="titulo-tela" tabindex="-1">Decks comunitários</h1></div>
        <a class="btn btn-ouro adm-btn-topo" href="#decks/novo">+ Novo deck</a>
      </div>
      <p class="adm-nota">Listas da comunidade, fora dos torneios. Aparecem no site em Decks → Comunitários, com a lista de cartas e o texto "Como jogar".</p>
      <p class="adm-msg" id="msg-lista" role="status" aria-live="polite">Carregando…</p>
      <div id="lista-decks" aria-busy="true"></div>`;
    const msg = tela.querySelector("#msg-lista");
    let d;
    try {
      d = await carregar();
    } catch (e) {
      if (tela.isConnected) mostrarMensagem(msg, e.message, "erro");
      return;
    }
    if (!tela.isConnected) return;
    mostrarMensagem(msg, recado, recado ? "ok" : "");
    recado = "";
    const caixa = tela.querySelector("#lista-decks");
    caixa.removeAttribute("aria-busy");
    const apelido = id => (d.jogadores.find(j => j.id === id) || {}).apelido || id;
    const decks = [...d.decks].sort((a, b) => String(a.tipo_pokemon || "").localeCompare(String(b.tipo_pokemon || ""), "pt-BR")
      || String(a.nome).localeCompare(String(b.nome), "pt-BR"));
    caixa.innerHTML = decks.length ? `<ol class="podio adm-decks-com">${decks.map(k => {
      const n = RegrasCartas.total(RegrasCartas.sanitizarCartas(k.cartas));
      const st = statusDeck(k);
      return `<li>
        <span class="pos cm-ic" aria-hidden="true">${iconeTipo(k.tipo_pokemon)}</span>
        <span class="quem"><b>${esc(k.nome)}</b>
          <span class="cm-status"><span class="pill ${st.reservado ? "reservado" : "abertas"}">${esc(st.texto)}</span></span>
          <small>${[k.tipo_pokemon, k.autor ? `por ${apelido(k.autor)}` : "", `${n} cartas`, k.resumo ? "com texto" : "sem texto",
            k.atualizado_em ? `atualizado em ${dataBR(k.atualizado_em)}` : ""].filter(Boolean).map(esc).join(" · ")}</small></span>
        <span class="acoes"><a class="btn btn-line btn-sm" href="#decks/${encodeURIComponent(k.id)}">Editar</a></span>
      </li>`;
    }).join("")}</ol>`
      : `<div class="empty"><b>Nenhum deck comunitário ainda.</b>Use o botão "+ Novo deck".</div>`;
  }

  /* ---------- Formulário ---------- */

  async function formulario(tela, id) {
    const novo = id === "novo";
    tela.innerHTML = `
      <a class="link-voltar" href="#decks">‹ Decks comunitários</a>
      <h1 id="titulo-tela" tabindex="-1">${novo ? "Novo deck" : "Carregando…"}</h1>
      <p class="adm-msg" id="msg-form" role="status" aria-live="polite"></p>`;
    const msgTopo = tela.querySelector("#msg-form");
    let d;
    try {
      d = await carregar();
    } catch (e) {
      if (tela.isConnected) mostrarMensagem(msgTopo, e.message, "erro");
      return;
    }
    if (!tela.isConnected) return;
    const atual = novo ? null : d.decks.find(k => k.id === id);
    if (!novo && !atual) {
      tela.querySelector("h1").textContent = "Deck não encontrado";
      mostrarMensagem(msgTopo, "Confira o endereço ou volte para a lista.", "erro");
      return;
    }
    tela.querySelector("h1").textContent = novo ? "Novo deck" : atual.nome;
    const apelido = jid => (d.jogadores.find(j => j.id === jid) || {}).apelido || jid;
    const jogadores = [...d.jogadores].sort((a, b) => a.apelido.localeCompare(b.apelido, "pt-BR"));
    const tipos = !atual || !atual.tipo_pokemon || d.tiposPokemon.includes(atual.tipo_pokemon) ? d.tiposPokemon : d.tiposPokemon.concat(atual.tipo_pokemon);
    const v = campo => esc(atual ? atual[campo] ?? "" : "");
    const st = statusDeck(atual);

    const form = document.createElement("form");
    form.className = "adm-form";
    form.noValidate = true;
    form.innerHTML = `
      <fieldset class="adm-grupo">
        <legend>Deck <small>aparece em Decks → Comunitários</small></legend>
        <label class="campo">
          <span>Nome do deck *</span>
          <input name="nome" maxlength="60" autocomplete="off" value="${v("nome")}" placeholder="Ex.: Psíquico com Dusknoir" required>
          <small class="adm-erro" data-erro="nome"></small>
        </label>
        <div class="adm-linha adm-linha-meio">
          <label class="campo">
            <span>Tipo do deck *</span>
            <select name="tipo_pokemon" required>
              <option value="">—</option>
              ${tipos.map(t => `<option ${atual && atual.tipo_pokemon === t ? "selected" : ""}>${esc(t)}</option>`).join("")}
            </select>
            <small class="adm-erro" data-erro="tipo_pokemon"></small>
          </label>
          <label class="campo">
            <span>Autor</span>
            <select name="autor">
              <option value="">Sem autor (liga)</option>
              ${jogadores.map(j => `<option value="${esc(j.id)}" ${atual && atual.autor === j.id ? "selected" : ""}>${esc(j.apelido)}</option>`).join("")}
            </select>
            <small>No site aparece só o apelido.</small>
            <small class="adm-erro" data-erro="autor"></small>
          </label>
        </div>
        <div class="adm-linha adm-linha-meio">
          <label class="campo">
            <span>Status</span>
            <select name="status">
              <option value="disponivel" ${st.reservado ? "" : "selected"}>Disponível</option>
              <option value="reservado" ${st.reservado ? "selected" : ""}>Reservado</option>
            </select>
            <small>Aparece no cartão do deck no site.</small>
          </label>
          <label class="campo" data-reserva ${st.reservado ? "" : "hidden"}>
            <span>Reservado para *</span>
            <input type="date" name="reservado_para" value="${esc(st.data)}" min="${esc(hojeBV())}">
            <small>Depois dessa data, o site volta a mostrar Disponível.</small>
            <small class="adm-erro" data-erro="reservado_para"></small>
          </label>
        </div>
        <label class="campo">
          <span>Como jogar</span>
          <textarea name="resumo" maxlength="${R.MAX_RESUMO}" rows="7" class="adm-texto" placeholder="Texto curto da comunidade sobre o deck. Deixe uma linha em branco entre os parágrafos.">${v("resumo")}</textarea>
          <small id="conta-resumo"></small>
          <small class="adm-erro" data-erro="resumo"></small>
        </label>
      </fieldset>
      <div class="adm-montar-resumo">
        <p class="adm-nota" data-resumo></p>
      </div>
      <small class="adm-erro" data-erro="cartas"></small>`;
    tela.appendChild(form);

    /* Montador fora do <form> (a busca de cartas tem o próprio formulário). opcoesEditor.tipo é lido a cada conferência:
       trocar o tipo no formulário vale para as conferências seguintes. */
    const cartasGravadas = () => RegrasCartas.sanitizarCartas(atual && atual.cartas);
    const opcoesEditor = { cartas: cartasGravadas(), tipo: atual ? atual.tipo_pokemon || "" : "", banlist: lerBanlist(),
      aoMudar: () => { form.querySelector("[data-erro=cartas]").textContent = ""; atualizarResumo(); },
      anteriores: R.listasDosEventos(d.decklists, d.eventos, apelido), textoAnteriores: "Partir de uma lista do Top 3 de um evento" };
    let editor = null;
    editor = EditorCartas.criar(opcoesEditor);
    tela.appendChild(editor.el);

    const fim = document.createElement("div");
    fim.className = "adm-form";
    fim.innerHTML = `
      <div class="adm-acoes">
        <button class="btn btn-ouro adm-btn" type="button" data-acao="salvar">${novo ? "Cadastrar deck" : "Salvar alterações"}</button>
        ${atual ? `<a class="btn btn-line adm-btn" href="../#decks/comunitarios" target="_blank" rel="noopener">Ver no site</a>` : ""}
      </div>
      <p class="adm-msg" id="msg-salvar" role="status" aria-live="polite"></p>`;
    tela.appendChild(fim);

    const msgSalvar = fim.querySelector("#msg-salvar");
    const conta = form.querySelector("#conta-resumo");
    const resumoCartas = form.querySelector("[data-resumo]");
    function atualizarResumo() {
      const n = RegrasCartas.total(editor ? editor.valor() : cartasGravadas());
      resumoCartas.textContent = n ? `Lista montada: ${n} ${n === 1 ? "carta" : "cartas"}. Monte ou ajuste abaixo.` : "Monte a lista de cartas abaixo (busca, lista anterior ou texto do TCG Live).";
      conta.textContent = `${form.resumo.value.length}/${R.MAX_RESUMO}`;
    }
    form.addEventListener("input", atualizarResumo);
    form.tipo_pokemon.addEventListener("change", () => { opcoesEditor.tipo = form.tipo_pokemon.value; });
    form.status.addEventListener("change", () => {
      const reservado = form.status.value === "reservado";
      form.querySelector("[data-reserva]").hidden = !reservado;
      if (reservado && !form.reservado_para.value) form.reservado_para.focus();
    });
    form.addEventListener("submit", e => { e.preventDefault(); salvar(); });
    fim.querySelector("[data-acao=salvar]").addEventListener("click", salvar);
    atualizarResumo();

    async function salvar() {
      form.querySelectorAll("[data-erro]").forEach(el => { el.textContent = ""; });
      form.querySelectorAll("[aria-invalid]").forEach(el => el.removeAttribute("aria-invalid"));
      const entrada = { nome: form.nome.value, tipo_pokemon: form.tipo_pokemon.value, autor: form.autor.value,
        resumo: form.resumo.value, status: form.status.value, reservado_para: form.reservado_para.value, cartas: editor.valor() };
      const { dados, erros } = R.validarDeck(entrada, tipos, d.jogadores.map(j => j.id), hojeBV());
      const campos = Object.keys(erros);
      if (campos.length) {
        campos.forEach(c => {
          form.querySelector(`[data-erro="${c}"]`).textContent = erros[c];
          if (form[c]) form[c].setAttribute("aria-invalid", "true");
        });
        if (form[campos[0]]) form[campos[0]].focus();
        else editor.el.querySelector("[name=termo]").focus();
        mostrarMensagem(msgSalvar, "Confira os campos marcados.", "erro");
        return;
      }
      const deckId = atual ? atual.id : R.idDeck(dados.nome, d.decks.map(k => k.id));
      /* Só o status mudou: mantém o "Atualizado em" (a data fala da lista de cartas) */
      const registro = R.registroDeck(deckId, dados, atual && atual.atualizado_em && R.mesmoDeck(atual, R.registroDeck(deckId, dados, ""), true)
        ? atual.atualizado_em : hojeBV());      if (atual && R.mesmoDeck(atual, registro)) { mostrarMensagem(msgSalvar, "Nada mudou.", "ok"); return; }
      const botao = fim.querySelector("[data-acao=salvar]");
      botao.disabled = true;
      mostrarMensagem(msgSalvar, "Gravando…");
      try {
        let idFinal = deckId;
        await GitHub.atualizarJSON("publico", ARQ, listaAtual => {
          const lista = Array.isArray(listaAtual) ? listaAtual : [];
          if (novo) {
            /* Outro organizador pode ter criado um deck com o mesmo id no meio: recalcula */
            idFinal = R.idDeck(dados.nome, lista.map(k => k.id));
            lista.push({ ...registro, id: idFinal });
          } else {
            const i = lista.findIndex(k => k.id === atual.id);
            if (i < 0) throw new Error("Este deck não existe mais no GitHub. Recarregue a lista.");
            lista[i] = registro;
          }
          return lista;
        }, () => novo ? `Cadastra deck comunitário ${idFinal}` : `Edita deck comunitário ${deckId}`, []);
        recado = novo ? `${dados.nome} cadastrado. O site atualiza em cerca de 1 minuto.` : "Alterações salvas. O site atualiza em cerca de 1 minuto.";
        location.hash = "#decks";
      } catch (e) {
        mostrarMensagem(msgSalvar, e.message, "erro");
      } finally {
        botao.disabled = false;
      }
    }

    if (!novo) tela.appendChild(blocoExclusao(atual));
    if (novo) form.nome.focus();
  }

  /* ---------- Exclusão (dois passos) ---------- */

  function blocoExclusao(atual) {
    const bloco = document.createElement("section");
    bloco.className = "adm-perigo";
    bloco.setAttribute("aria-labelledby", "t-excluir");
    bloco.innerHTML = `
      <h2 id="t-excluir">Excluir deck</h2>
      <p class="adm-nota">Remove o deck do site. Não dá para desfazer pelo painel.</p>
      <button class="btn adm-btn adm-btn-perigo" type="button" id="excluir">Excluir deck</button>
      <div class="adm-confirma" id="confirma-exclusao" hidden>
        <p><b>Excluir ${esc(atual.nome)} de vez?</b></p>
        <div class="adm-acoes">
          <button class="btn adm-btn adm-btn-perigo" type="button" id="excluir-sim">Sim, excluir</button>
          <button class="btn btn-line adm-btn" type="button" id="excluir-nao">Cancelar</button>
        </div>
      </div>
      <p class="adm-msg" id="msg-excluir" role="status" aria-live="polite"></p>`;
    const botao = bloco.querySelector("#excluir");
    const confirma = bloco.querySelector("#confirma-exclusao");
    const sim = bloco.querySelector("#excluir-sim");
    const msg = bloco.querySelector("#msg-excluir");
    botao.addEventListener("click", () => { botao.hidden = true; confirma.hidden = false; bloco.querySelector("#excluir-nao").focus(); });
    bloco.querySelector("#excluir-nao").addEventListener("click", () => { confirma.hidden = true; botao.hidden = false; botao.focus(); });
    sim.addEventListener("click", async () => {
      sim.disabled = true;
      mostrarMensagem(msg, "Excluindo…");
      try {
        await GitHub.atualizarJSON("publico", ARQ, lista => (Array.isArray(lista) ? lista : []).filter(k => k.id !== atual.id),
          `Exclui deck comunitário ${atual.id}`, []);
        recado = `${atual.nome} excluído. O site atualiza em cerca de 1 minuto.`;
        location.hash = "#decks";
      } catch (e) {
        mostrarMensagem(msg, e.message, "erro");
        sim.disabled = false;
      }
    });
    return bloco;
  }

  /* #decks = lista; #decks/novo = cadastro; #decks/<id> = edição */
  (window.TELAS_PAINEL = window.TELAS_PAINEL || {}).decks = (tela, secao, param) =>
    param ? formulario(tela, decodeURIComponent(param)) : lista(tela);
})();
