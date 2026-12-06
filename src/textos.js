// Aba Textos (etapa 4): lista de mensagens à esquerda e editor à direita.
//  - 1º menu: grupos do plugin · 2º menu: filtro do plugin (ex.: personagem)
//  - busca, status (pendente · traduzido · revisado) e barra de progresso
//  - tradução salva sozinha enquanto digita; "Revisado" marca a mensagem como revisada
//  - botões dos códigos de controle do jogo e a prévia desenhada pelo plugin
// As traduções são as mesmas da aba Arquivos.
'use strict';
(function () {
  const T = {
    dados: null,            // { grupos, filtro, codigos, previa, entradas }
    grupo: null, filtro: '', busca: '', status: 'todas',
    sel: null,              // chave da mensagem selecionada
    mostrar: 300,
    versao: -1,
    previa: null,           // objeto da prévia do plugin
    timer: null, enviando: null,
  };
  const lado = $('#tLista');
  const PAL = ['#C2416E', '#2F8F7A', '#6B4BA8', '#C87B22', '#3D6FB5', '#8C6B2E', '#B8325F', '#4E7A2B', '#A0452E', '#3B6E8F'];
  const corDe = (n) => { if (!n) return 'var(--muted)'; let h = 0; for (const c of n) h = (h * 31 + c.charCodeAt(0)) >>> 0; return PAL[h % PAL.length]; };
  const destacar = (s) => esc(s).replace(/\{\/?[^{}]*\}/g, (m) => `<span class="cod">${m}</span>`).replace(/\n/g, '<span class="quebra">↵</span>\n');
  const bytesUtf16 = (s) => s.length * 2;

  // prefixo escolhido no editor (ex.: artigo dos itens do ACNL): { def, regex } da mensagem ou null
  function prefixoDe(e) {
    for (const d of (T.dados && T.dados.prefixos) || []) {
      const re = new RegExp(d.regex);
      if (re.test(e.original)) return { def: d, re };
    }
    return null;
  }
  // texto do campo (sem o prefixo) -> texto completo guardado
  function compor(e, campo) {
    const px = prefixoDe(e); if (!px || !campo) return campo;
    const sel = $('#tPrefixo');
    return (sel ? sel.value : px.def.padrao) + campo;
  }
  const semPrefixo = (e, s) => { const px = prefixoDe(e); if (!px || !s) return s || ''; const m = px.re.exec(s); return m && m.index === 0 ? s.slice(m[0].length) : s; };
  const refCache = new Map();
  let refQual = null;

  const porChave = () => { if (!T._idx || T._idxN !== T.dados.entradas) { T._idx = new Map(T.dados.entradas.map(e => [e.k, e])); T._idxN = T.dados.entradas; } return T._idx; };
  const atual = () => T.sel && T.dados ? porChave().get(T.sel) : null;

  // ---------------- carregar ----------------
  function carregar() { T.carregando = carregarAgora(); return T.carregando; }
  async function carregarAgora() {
    $('#tLista').innerHTML = '<p class="note" style="padding:12px">Lendo os textos do jogo…</p>';
    try {
      T.dados = await E.textosListar();
      refCache.clear();
      T.versao = window.E4T_VERSAO_TEXTOS || 0;
      if (!T.grupo || !T.dados.grupos.some(g => g.id === T.grupo)) T.grupo = T.dados.grupos[0].id;
      if (T.dados.erros.length) toast(`Não consegui ler ${T.dados.erros.length} arquivo(s) de texto — veja o log.`, true);
      montarMenus(); renderLista();
      if (T.sel && !atual()) T.sel = null;
      if (!T.sel) { const v = visiveis(); if (v.length) selecionar(v[0].k); else renderEditor(); }
      else renderEditor();
      atualizarPorcentagem();
    } catch (e) { $('#tLista').innerHTML = `<div class="erros" style="padding:10px"><div>${esc(e.message)}</div></div>`; }
  }

  // ---------------- menus e filtros ----------------
  function montarMenus() {
    const d = T.dados;
    $('#tGrupo').innerHTML = d.grupos.map(g => `<option value="${esc(g.id)}" ${g.id === T.grupo ? 'selected' : ''}>${esc(g.nome)} (${d.entradas.filter(e => e.grupo === g.id).length})</option>`).join('');
    const usa = !d.filtro.grupos || d.filtro.grupos.includes(T.grupo);
    const sel = $('#tFiltro');
    sel.hidden = !usa;
    if (usa) {
      const conta = new Map();
      for (const e of d.entradas) if (e.grupo === T.grupo && e.filtro != null) conta.set(e.filtro, (conta.get(e.filtro) || 0) + 1);
      const vals = [...conta].sort((a, b) => a[0].localeCompare(b[0], 'pt'));
      if (T.filtro && !conta.has(T.filtro)) T.filtro = '';
      sel.innerHTML = `<option value="">${esc(d.filtro.todos)}</option>` + vals.map(([v, n]) => `<option value="${esc(v)}" ${v === T.filtro ? 'selected' : ''}>${esc(v)} (${n})</option>`).join('');
      sel.setAttribute('aria-label', d.filtro.nome);
    } else T.filtro = '';
  }
  function doGrupo() { return T.dados.entradas.filter(e => e.grupo === T.grupo && (!T.filtro || e.filtro === T.filtro)); }
  function visiveis() {
    const b = T.busca.toLowerCase();
    return doGrupo().filter(e => {
      if (T.status !== 'todas' && e.status !== T.status) return false;
      if (!b) return true;
      return e.original.toLowerCase().includes(b) || (e.traducao || '').toLowerCase().includes(b) || e.id.toLowerCase().includes(b)
        || (e.rotulo || '').toLowerCase().includes(b) || (e.filtro || '').toLowerCase().includes(b);
    });
  }
  $('#tGrupo').addEventListener('change', (e) => { T.grupo = e.target.value; T.filtro = ''; T.mostrar = 300; montarMenus(); renderLista(); const v = visiveis(); if (v.length) selecionar(v[0].k); });
  $('#tFiltro').addEventListener('change', (e) => { T.filtro = e.target.value; T.mostrar = 300; renderLista(); });
  let tb; $('#tBusca').addEventListener('input', (e) => { clearTimeout(tb); tb = setTimeout(() => { T.busca = e.target.value.trim(); T.mostrar = 300; renderLista(); }, 150); });
  $('#tStatus').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; T.status = b.dataset.v; T.mostrar = 300; renderLista(); });

  // ---------------- lista ----------------
  function rotuloDe(e) { return e.info && e.info.personagem ? e.info.personagem : e.filtro && T.dados.filtro.grupos ? e.filtro : (e.rotulo || 'ID ' + e.id); }
  function renderLista() {
    const todas = doGrupo(), v = visiveis();
    const conta = { todas: todas.length, pendente: 0, traduzido: 0, revisado: 0 };
    for (const e of todas) conta[e.status]++;
    for (const b of $$('#tStatus button')) { b.setAttribute('aria-pressed', b.dataset.v === T.status); b.querySelector('span').textContent = conta[b.dataset.v]; }
    const mostra = v.slice(0, T.mostrar);
    lado.innerHTML = mostra.map(e => {
      const quem = rotuloDe(e);
      return `<button class="t-item st-${e.status}${e.k === T.sel ? ' sel' : ''}" data-k="${esc(e.k)}">
        <span class="t-bola" title="${e.status}"></span>
        <span class="t-txt"><span class="t-quem" style="color:${corDe(e.info && e.info.personagem)}">${esc(quem)}</span><span class="t-prev">${esc((e.traducao || e.original).replace(/\{[^{}]*\}/g, '').replace(/\n/g, ' ') || '—')}</span></span>
      </button>`;
    }).join('') + (v.length > mostra.length ? `<button class="btn ghost t-mais" id="tMais">Mostrar mais ${Math.min(300, v.length - mostra.length)} (de ${v.length - mostra.length})</button>` : '')
      + (!v.length ? '<p class="note" style="padding:12px">Nenhuma mensagem com esse filtro.</p>' : '');
    const feitos = conta.traduzido + conta.revisado;
    $('#tBarra').style.width = todas.length ? (feitos / todas.length * 100) + '%' : '0';
    $('#tBarraRev').style.width = todas.length ? (conta.revisado / todas.length * 100) + '%' : '0';
    $('#tResumo').textContent = `${feitos} de ${todas.length} traduzidas (${todas.length ? Math.floor(feitos / todas.length * 100) : 0}%) · ${conta.revisado} revisadas`;
  }
  lado.addEventListener('click', (e) => {
    if (e.target.closest('#tMais')) { T.mostrar += 300; renderLista(); return; }
    const b = e.target.closest('.t-item'); if (b) selecionar(b.dataset.k);
  });
  function marcarItem(e) {
    const b = lado.querySelector(`.t-item[data-k="${CSS.escape(e.k)}"]`); if (!b) return;
    b.className = `t-item st-${e.status}${e.k === T.sel ? ' sel' : ''}`;
    b.querySelector('.t-prev').textContent = (e.traducao || e.original).replace(/\{[^{}]*\}/g, '').replace(/\n/g, ' ') || '—';
  }

  // ---------------- editor ----------------
  async function selecionar(k) {
    await enviarAgora();
    if (vozToque && Som.estaTocando(vozToque)) Som.parar();
    T.sel = k;
    for (const b of lado.querySelectorAll('.t-item.sel')) b.classList.remove('sel');
    const b = lado.querySelector(`.t-item[data-k="${CSS.escape(k)}"]`);
    if (b) { b.classList.add('sel'); b.scrollIntoView({ block: 'nearest' }); }
    renderEditor();
  }
  function passo(d) {
    const v = visiveis(); if (!v.length) return;
    let p = v.findIndex(e => e.k === T.sel); p = p < 0 ? 0 : (p + d + v.length) % v.length;
    if (p >= T.mostrar) { T.mostrar = p + 100; renderLista(); }
    selecionar(v[p].k);
  }
  function contadores(s) {
    const ls = s.split('\n');
    return `${s.length} caracteres · ${ls.length} linha${ls.length > 1 ? 's' : ''} · ${bytesUtf16(s)} bytes`;
  }
  function renderEditor() {
    const e = atual(), w = $('#tTrab');
    if (!e) { w.innerHTML = '<div class="vis-vazio"><b>Nenhuma mensagem</b><span class="note">Escolha uma mensagem na lista.</span></div>'; return; }
    const info = e.info || {};
    const meta = [info.personagem ? `<span style="color:${corDe(info.personagem)};font-weight:700">${esc(info.personagem)}</span>` : '',
      info.vozes && info.vozes.length ? `Voz ${esc(info.vozes.join(', '))}` : '', info.cena != null ? `Cena ${info.cena}` : '',
      `<code>${esc(e.vpath.split('::').join(' › '))}</code>`, `ID <code>${esc(e.id)}</code>`].filter(Boolean).join(' · ');
    const cods = T.dados.codigos;
    const px = prefixoDe(e);
    let pxHtml = '';
    if (px) {
      const m = e.traducao ? px.re.exec(e.traducao) : null;
      const atualV = m && m.index === 0 ? m[0] : px.def.padrao;
      const ops = px.def.opcoes.some(o => o.valor === atualV) ? px.def.opcoes : [...px.def.opcoes, { valor: atualV, nome: 'Outro: ' + atualV }];
      pxHtml = `<label class="t-prefixo" title="${esc(px.def.descricao)}">${esc(px.def.nome)}
        <select id="tPrefixo" ${e.patchavel ? '' : 'disabled'}>${ops.map(o => `<option value="${esc(o.valor)}" ${o.valor === atualV ? 'selected' : ''}>${esc(o.nome)}</option>`).join('')}</select></label>`;
    }
    const campo = semPrefixo(e, e.traducao || '');
    w.innerHTML = `
      <div class="t-cab">
        <div><h3>${esc(T.dados.grupos.find(g => g.id === e.grupo).nome)} <span class="note">${visiveis().findIndex(x => x.k === e.k) + 1} de ${visiveis().length}</span></h3><div class="note t-meta">${meta}</div>${info.nota ? `<div class="t-nota note">${esc(info.nota)}</div>` : ''}</div>
        <div class="t-nav"><button class="btn ghost" id="tAnt" title="Mensagem anterior (Alt+↑)">‹ Anterior</button><button class="btn" id="tProx" title="Próxima mensagem (Alt+↓)">Próxima ›</button></div>
      </div>
      <div class="t-corpo">
        ${e.vozes && e.vozes.length ? `<div class="voz" id="tVoz">${e.vozes.map(v => vozHtml(v)).join('<span class="voz-sep"></span>')}</div>` : ''}
        <section class="t-caixa"><div class="t-rot"><span class="label">Original</span><span class="note">${contadores(e.original)}</span></div>
          <div class="t-orig">${destacar(e.original)}</div></section>
        ${T.dados.referencias ? '<section class="t-caixa"><div class="t-rot"><span class="label">Referência</span><div class="seg" id="tRefQual"></div></div><div class="t-orig t-ref" id="tRef"><span class="note">Lendo…</span></div></section>' : ''}
        <section class="t-caixa"><div class="t-rot"><span class="label">Tradução (PT-BR)</span>
            ${pxHtml}
            <span class="salvando" id="tEstado"></span>
            <label class="chk"><input type="checkbox" id="tRevisado" ${e.status === 'revisado' ? 'checked' : ''} ${e.patchavel ? '' : 'disabled'}> Revisado</label></div>
          <textarea class="t-tr" id="tTr" spellcheck="true" lang="pt-BR" placeholder="Digite a tradução… (vazio = fica o original)" ${e.patchavel ? '' : 'disabled'}>${esc(campo)}</textarea>
          <div class="t-rodape"><span class="note" id="tConta">${contadores(campo)}</span>
            <span class="t-botoes">${cods.map(c => `<button class="btn peq" data-cod="${esc(c.codigo)}" title="${esc(c.descricao || c.nome)}">${esc(c.nome)} <code>${esc(c.codigo)}</code></button>`).join('')}
            <button class="btn peq ghost" id="tCopiar" title="Copiar o texto original para a tradução">Copiar original</button></span></div>
          <div class="txt-erro" id="tErro" hidden></div></section>
        ${T.dados.previa ? '<section class="t-caixa"><div class="t-rot"><span class="label">Prévia</span></div><div id="tPrevia"></div></section>' : ''}
      </div>`;
    const ta = $('#tTr');
    ajustar(ta);
    if (e.vozes && e.vozes.length) conferirVozes(e);
    if (T.dados.referencias) carregarReferencia(e);
    if (T.dados.previa) montarPrevia().then(() => T.previa && T.previa.mostrar(e, e.traducao || ''));
  }
  // o mesmo texto em outros idiomas (pedido ao plugin quando a mensagem é aberta)
  async function carregarReferencia(e) {
    let r = refCache.get(e.k);
    if (!r) {
      try { r = await E.textosReferencias(e.vpath, e.id); } catch (err) { r = { erro: err.message }; }
      refCache.set(e.k, r); if (refCache.size > 300) refCache.delete(refCache.keys().next().value);
    }
    if (T.sel !== e.k) return;
    const el = $('#tRef'), seg = $('#tRefQual'); if (!el) return;
    if (r.erro) { el.innerHTML = `<span class="note">${esc(r.erro)}</span>`; seg.innerHTML = ''; return; }
    if (!r.length) { el.innerHTML = '<span class="note">Sem referência para esta mensagem.</span>'; seg.innerHTML = ''; return; }
    const q = r.find(x => x.nome === refQual) || r[0];
    seg.innerHTML = r.map(x => `<button type="button" data-v="${esc(x.nome)}" aria-pressed="${x === q}">${esc(x.nome)}</button>`).join('');
    el.innerHTML = q.texto ? destacar(q.texto) : '<span class="note">(vazio)</span>';
  }
  const ajustar = (t) => { t.style.height = 'auto'; t.style.height = Math.max(90, Math.min(t.scrollHeight + 2, 360)) + 'px'; };

  $('#tTrab').addEventListener('input', (ev) => {
    if (ev.target.id !== 'tTr') return;
    const e = atual(); if (!e) return;
    ajustar(ev.target);
    $('#tConta').textContent = contadores(ev.target.value);
    $('#tErro').hidden = true;
    const texto = compor(e, ev.target.value);
    if (T.previa) T.previa.mostrar(e, texto);
    agendar(e, () => ({ texto }));
  });
  $('#tTrab').addEventListener('change', (ev) => {
    if (ev.target.id === 'tPrefixo') {
      const e = atual(); if (!e) return;
      const texto = compor(e, $('#tTr').value);
      if (T.previa) T.previa.mostrar(e, texto);
      if (texto) agendar(e, () => ({ texto }), 0);
      return;
    }
    if (ev.target.id !== 'tRevisado') return;
    const e = atual(); if (!e) return;
    const texto = compor(e, $('#tTr').value);
    const revisado = ev.target.checked;
    // revisar sem tradução = o original fica como está, e está revisado
    agendar(e, () => ({ texto: texto || (revisado ? e.original : ''), status: revisado ? 'revisado' : 'traduzido' }), 0);
  });
  $('#tTrab').addEventListener('click', (ev) => {
    if (ev.target.closest('#tAnt')) return passo(-1);
    if (ev.target.closest('#tProx')) return passo(1);
    const c = ev.target.closest('[data-cod]');
    const ta = $('#tTr');
    if (c && ta && !ta.disabled) { const a = ta.selectionStart, b = ta.selectionEnd; ta.setRangeText(c.dataset.cod, a, b, 'end'); ta.focus(); ta.dispatchEvent(new Event('input', { bubbles: true })); return; }
    const rq = ev.target.closest('#tRefQual button');
    if (rq) { refQual = rq.dataset.v; const e = atual(); if (e) carregarReferencia(e); return; }
    if (ev.target.closest('#tCopiar') && ta && !ta.disabled) { const e = atual(); ta.value = semPrefixo(e, e.original); ta.focus(); ta.dispatchEvent(new Event('input', { bubbles: true })); }
  });

  // ---------------- voz da fala (Original / Dublada / Juntas) ----------------
  const nomeVoz = (v) => v.split('::').pop().split('/').pop().replace(/\.[^.]+$/, '');
  function vozHtml(v) {
    return `<span class="vlabel">Voz</span><span class="vname">${esc(nomeVoz(v))}</span>
      <button class="vbtn" data-k="original" data-v="${esc(v)}"><span class="ic">${Som.IC.play}</span>Original</button>
      <button class="vbtn dub" data-k="dublagem" data-v="${esc(v)}" disabled title="Procurando a dublagem…"><span class="ic">${Som.IC.play}</span>Dublada</button>
      <button class="vbtn juntas" data-k="juntas" data-v="${esc(v)}" disabled><span class="ic">${Som.IC.play}</span>Juntas</button>`;
  }
  const infoVoz = new Map();         // vpath -> { versão, info }
  async function conferirVozes(e) {
    for (const v of e.vozes) {
      let i = infoVoz.get(v);
      if (!i || i.versao !== (window.E4T_VERSAO_AUDIOS || 0)) {
        try { i = { versao: window.E4T_VERSAO_AUDIOS || 0, info: await E.audioInfo(v) }; } catch (err) { i = { versao: -1, info: { erro: err.message } }; }
        infoVoz.set(v, i);
      }
      if (T.sel !== e.k) return;
      const dub = i.info.dub;
      for (const b of $$(`#tVoz .vbtn[data-v="${CSS.escape(v)}"]`)) {
        if (b.dataset.k === 'original') { b.disabled = !!i.info.erro; if (i.info.erro) b.title = i.info.erro; continue; }
        b.disabled = !dub;
        b.title = dub ? (b.dataset.k === 'dublagem' ? 'Tocar ' + dub.arquivo : 'Tocar o original e a dublagem juntos (com o deslocamento)') : 'Esta voz ainda não tem dublagem (importe na aba Áudios).';
      }
    }
  }
  let vozToque = null, vozBotao = null;
  function soltarBotao() { if (vozBotao) { vozBotao.classList.remove('on'); vozBotao.querySelector('.ic').innerHTML = Som.IC.play; vozBotao = null; } }
  $('#tTrab').addEventListener('click', async (ev) => {
    const b = ev.target.closest('.vbtn'); if (!b || b.disabled) return;
    const era = vozBotao === b && Som.estaTocando(vozToque);
    if (vozToque) Som.parar();
    soltarBotao();
    if (era) return;
    const v = b.dataset.v, k = b.dataset.k;
    try {
      const inf = (infoVoz.get(v) || {}).info || {};
      const dub = inf.dub;
      const [A, B] = await Promise.all([k !== 'dublagem' ? Som.carregar(v, 'original') : null, k !== 'original' && dub ? Som.carregar(v, 'dublagem', Som.versaoDub(dub)) : null]);
      const off = dub ? dub.off / 1000 : 0, faixas = [];
      if (A) faixas.push([A.buf, k === 'juntas' ? Math.max(0, -off) : 0, 1]);
      if (B) faixas.push(k === 'juntas' ? [B.buf, Math.max(0, off), 1] : [B.buf, Math.max(0, off), 1, Math.max(0, -off)]);
      if (!faixas.length) return;
      vozBotao = b; b.classList.add('on'); b.querySelector('.ic').innerHTML = Som.IC.stop;
      vozToque = Som.tocar(faixas, { aoParar: () => { if (vozBotao === b) soltarBotao(); } });
      if (k === 'juntas' && A && B) { const d = (B.dur + off) - A.dur; toast(Math.abs(d) < 0.05 ? 'Mesma duração' : `Dublada ${Som.fmt(Math.abs(d))} s ${d > 0 ? 'mais longa' : 'mais curta'}`); }
    } catch (err) { soltarBotao(); toast('Não consegui tocar: ' + err.message, true); }
  });

  // Abre uma mensagem vinda de outra aba (ex.: "Abrir na aba Textos" da aba Áudios).
  async function irPara(k) {
    if (T.carregando) await T.carregando;
    if (!T.dados || T.versao !== (window.E4T_VERSAO_TEXTOS || 0)) await carregar();
    const e = porChave().get(k); if (!e) { toast('Mensagem não encontrada na aba Textos.', true); return; }
    T.grupo = e.grupo; T.filtro = ''; T.busca = ''; T.status = 'todas'; $('#tBusca').value = '';
    montarMenus();
    const p = visiveis().findIndex(x => x.k === k);
    if (p >= T.mostrar) T.mostrar = p + 100;
    renderLista();
    selecionar(k);
  }

  // ---------------- salvamento automático ----------------
  function agendar(e, valorFn, espera = 450) {
    clearTimeout(T.timer);
    T.pendente = { e, valorFn };
    estado('salvando');
    T.timer = setTimeout(() => enviarAgora(), espera);
  }
  async function enviarAgora() {
    clearTimeout(T.timer); T.timer = null;
    if (T.enviando) await T.enviando;
    const p = T.pendente; if (!p) return true;
    T.pendente = null;
    const valor = p.valorFn();
    T.enviando = (async () => {
      try {
        const r = await E.textoDefinir(p.e.vpath, p.e.id, valor);
        if (r.erro) { if (T.sel === p.e.k) { $('#tErro').textContent = r.erro; $('#tErro').hidden = false; } estado('erro'); return false; }
        p.e.traducao = r.traducao === undefined ? p.e.traducao : r.traducao;
        p.e.status = r.status;
        window.E4T_VERSAO_TEXTOS = (window.E4T_VERSAO_TEXTOS || 0) + 1;
        T.versao = window.E4T_VERSAO_TEXTOS;
        marcarItem(p.e);
        if (T.sel === p.e.k) {
          const cb = $('#tRevisado'); if (cb) cb.checked = p.e.status === 'revisado';
          // revisado sem tradução: o texto original passa a ser a tradução (aparece no campo)
          const ta = $('#tTr');
          if (ta && !ta.value && p.e.traducao) { ta.value = semPrefixo(p.e, p.e.traducao); ajustar(ta); $('#tConta').textContent = contadores(ta.value); if (T.previa) T.previa.mostrar(p.e, p.e.traducao); }
        }
        renderResumoLeve();
        if (PROJ && PROJ.patch) { PROJ.patch.pendente = r.pendente; mostrarPendente(); }
        if (r.salvo) mostrarSalvo(r.salvo);
        estado('salvo');
        return true;
      } catch (err) { toast(err.message, true); estado(''); return false; }
      finally { T.enviando = null; }
    })();
    return T.enviando;
  }
  function estado(s) {
    const el = $('#tEstado'); if (!el) return;
    el.className = 'salvando' + (s === 'erro' ? ' erro' : '');
    el.textContent = s === 'salvando' ? 'Salvando…' : s === 'salvo' ? 'Salvo ✓' : s === 'erro' ? 'Não salvo: corrija o erro' : '';
  }
  function renderResumoLeve() {
    const todas = doGrupo(); const feitos = todas.filter(e => e.status !== 'pendente').length, rev = todas.filter(e => e.status === 'revisado').length;
    $('#tBarra').style.width = todas.length ? (feitos / todas.length * 100) + '%' : '0';
    $('#tBarraRev').style.width = todas.length ? (rev / todas.length * 100) + '%' : '0';
    $('#tResumo').textContent = `${feitos} de ${todas.length} traduzidas (${todas.length ? Math.floor(feitos / todas.length * 100) : 0}%) · ${rev} revisadas`;
    const conta = { todas: todas.length, pendente: 0, traduzido: 0, revisado: 0 };
    for (const e of todas) conta[e.status]++;
    for (const b of $$('#tStatus button')) b.querySelector('span').textContent = conta[b.dataset.v];
    atualizarPorcentagem();
  }

  // ---------------- prévia do plugin ----------------
  const scriptsCarregados = new Map();
  function carregarScript(src) {
    if (!scriptsCarregados.has(src)) scriptsCarregados.set(src, new Promise((ok, falha) => {
      const s = document.createElement('script'); s.src = '../' + src; s.onload = ok; s.onerror = () => falha(new Error('Não consegui carregar a prévia do plugin: ' + src));
      document.head.appendChild(s);
    }));
    return scriptsCarregados.get(src);
  }
  async function montarPrevia() {
    if (!$('#tPrevia') || !PROJ.plugin || !PROJ.plugin.previa) return;
    try {
      await carregarScript(PROJ.plugin.previa);
      const p = window.E4TPrevias && window.E4TPrevias[PROJ.plugin.id];
      if (!p) throw new Error('O plugin não registrou a prévia.');
      // a prévia é criada uma vez só e muda de lugar quando o editor é redesenhado
      if (!T.previaPronta) { T.previaEl = document.createElement('div'); T.previaPronta = p.iniciar(T.previaEl, { recurso: (nome, ...args) => E.previaRecurso(nome, args) }); }
      await T.previaPronta;
      const el = $('#tPrevia'); if (el && T.previaEl.parentNode !== el) el.appendChild(T.previaEl);
      T.previa = p;
    } catch (e) { const el = $('#tPrevia'); if (el) el.innerHTML = `<div class="erros"><div>${esc(e.message)}</div></div>`; T.previa = null; T.previaPronta = null; }
  }

  // ---------------- porcentagem na aba ----------------
  async function atualizarPorcentagem() {
    const el = $('#abaPct'); if (!el) return;
    const mostrar = CFG.porcentagemNaAba !== false && PROJ && PROJ.abas && PROJ.abas.textos;
    if (!mostrar) { el.hidden = true; return; }
    let pct;
    if (T.dados && T.versao === (window.E4T_VERSAO_TEXTOS || 0)) { const l = T.dados.entradas; pct = l.length ? Math.floor(l.filter(e => e.status !== 'pendente').length / l.length * 100) : 0; }
    else { try { pct = (await E.textosResumo()).porcentagem; } catch { el.hidden = true; return; } }
    el.textContent = pct + '%'; el.hidden = false;
  }

  // ---------------- atalhos ----------------
  window.addEventListener('keydown', (e) => {
    if (ABA !== 'textos' || !PROJ || document.querySelector('dialog[open]')) return;
    if (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); passo(e.key === 'ArrowDown' ? 1 : -1); }
  });

  // ---------------- ciclo ----------------
  function aoMostrar() {
    if (!T.dados || T.versao !== (window.E4T_VERSAO_TEXTOS || 0)) carregar();
    else { const e = atual(); if (e && e.vozes) conferirVozes(e); }
  }
  function iniciar() { T.dados = null; T.sel = null; T.grupo = null; T.filtro = ''; T.busca = ''; T.status = 'todas'; T.previa = null; T.previaEl = null; T.previaPronta = null; $('#tBusca').value = ''; $('#tTrab').innerHTML = ''; atualizarPorcentagem(); }
  function limpar() { infoVoz.clear(); refCache.clear(); clearTimeout(T.timer); T.pendente = null; T.dados = null; lado.innerHTML = ''; $('#tTrab').innerHTML = ''; T.previaEl = null; T.previaPronta = null; $('#abaPct').hidden = true; }

  window.Textos = { iniciar, limpar, aoMostrar, salvarPendente: enviarAgora, atualizarPorcentagem, irPara };
})();
