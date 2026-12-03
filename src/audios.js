// Aba Áudios (etapa 5): lista de áudios à esquerda e a comparação original × dublagem à direita.
//  - 1º menu: grupos do plugin · 2º menu: filtro do plugin (ex.: personagem)
//  - busca, status (sem dublagem · dublado · aprovado) e barra de progresso
//  - a fala ligada ao áudio (original e tradução, vindas da aba Textos)
//  - o comparador (src\som.js): ouvir, importar a dublagem, deslocamento, sincronia aprovada…
// As dublagens são as mesmas da aba Arquivos.
'use strict';
(function () {
  const A = {
    dados: null, grupo: null, filtro: '', busca: '', status: 'todos',
    sel: null, mostrar: 300, versaoTextos: -1, versao: -1, cmp: null,
  };
  const lado = $('#aLista');
  const ST = { pendente: 'Sem dublagem', dublado: 'Dublado', aprovado: 'Aprovado' };
  const porId = () => { if (!A._idx || A._idxN !== A.dados.itens) { A._idx = new Map(A.dados.itens.map(i => [i.id, i])); A._idxN = A.dados.itens; } return A._idx; };
  const atual = () => A.sel && A.dados ? porId().get(A.sel) : null;
  const semCodigos = (s) => String(s || '').replace(/\{[^{}]*\}/g, '');

  async function carregar() {
    lado.innerHTML = '<p class="note" style="padding:12px">Lendo os áudios do jogo…</p>';
    try {
      A.dados = await E.audiosListar();
      A.versaoTextos = window.E4T_VERSAO_TEXTOS || 0; A.versao = window.E4T_VERSAO_AUDIOS || 0;
      if (!A.grupo || !A.dados.grupos.some(g => g.id === A.grupo)) A.grupo = A.dados.grupos[0].id;
      montarMenus(); renderLista();
      if (A.sel && !atual()) A.sel = null;
      if (!A.sel) { const v = visiveis(); if (v.length) selecionar(v[0].id); else renderTrab(); }
      else renderTrab();
    } catch (e) { lado.innerHTML = `<div class="erros" style="padding:10px"><div>${esc(e.message)}</div></div>`; }
  }

  // ---------------- menus e filtros ----------------
  function montarMenus() {
    const d = A.dados;
    $('#aGrupo').innerHTML = d.grupos.map(g => `<option value="${esc(g.id)}" ${g.id === A.grupo ? 'selected' : ''} title="${esc(g.descricao)}">${esc(g.nome)} (${d.itens.filter(i => i.grupo === g.id).length})</option>`).join('');
    const usa = d.filtro && (!d.filtro.grupos || d.filtro.grupos.includes(A.grupo));
    const sel = $('#aFiltro');
    sel.hidden = !usa;
    if (usa) {
      const conta = new Map();
      for (const i of d.itens) if (i.grupo === A.grupo && i.filtro != null) conta.set(i.filtro, (conta.get(i.filtro) || 0) + 1);
      if (A.filtro && !conta.has(A.filtro)) A.filtro = '';
      sel.innerHTML = `<option value="">${esc(d.filtro.todos)}</option>` + [...conta].sort((a, b) => a[0].localeCompare(b[0], 'pt'))
        .map(([v, n]) => `<option value="${esc(v)}" ${v === A.filtro ? 'selected' : ''}>${esc(v)} (${n})</option>`).join('');
      sel.setAttribute('aria-label', d.filtro.nome);
    } else A.filtro = '';
  }
  const doGrupo = () => A.dados.itens.filter(i => i.grupo === A.grupo && (!A.filtro || i.filtro === A.filtro));
  function visiveis() {
    const b = A.busca.toLowerCase();
    return doGrupo().filter(i => {
      if (A.status !== 'todos' && i.status !== A.status) return false;
      if (!b) return true;
      return [i.nome, i.filtro, i.texto, i.nota, ...i.vpaths, ...i.falas.flatMap(f => [f.original, f.traducao])].some(x => x && String(x).toLowerCase().includes(b));
    });
  }
  $('#aGrupo').addEventListener('change', async (e) => { await A.cmp?.salvarPendente(); A.grupo = e.target.value; A.filtro = ''; A.mostrar = 300; montarMenus(); renderLista(); const v = visiveis(); if (v.length) selecionar(v[0].id); else { A.sel = null; renderTrab(); } });
  $('#aFiltro').addEventListener('change', (e) => { A.filtro = e.target.value; A.mostrar = 300; renderLista(); });
  let tb; $('#aBusca').addEventListener('input', (e) => { clearTimeout(tb); tb = setTimeout(() => { A.busca = e.target.value.trim(); A.mostrar = 300; renderLista(); }, 150); });
  $('#aStatus').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; A.status = b.dataset.v; A.mostrar = 300; renderLista(); });

  // ---------------- lista ----------------
  function resumoTexto(i) {
    const f = i.falas;
    if (f.length) return semCodigos(f.map(x => x.traducao || x.original).join(' / '));
    if (i.texto != null) return semCodigos(i.texto);
    return '';
  }
  function itemHtml(i) {
    const prev = resumoTexto(i);
    return `<button class="t-item a-item st-${i.status}${i.id === A.sel ? ' sel' : ''}" data-id="${esc(i.id)}">
      <span class="t-bola" title="${ST[i.status]}"></span>
      <span class="t-txt"><span class="t-quem">${i.filtro ? `<span class="a-quem">${esc(i.filtro)}</span> · ` : ''}<code>${esc(i.nome)}</code> · ${i.erro ? 'erro' : Som.fmtDur(i.duracao)}</span>
        <span class="t-prev">${prev ? esc(prev.replace(/\n/g, ' ')) : `<i>${i.erro ? esc(i.erro) : i.grupo && A.dados.grupos.find(g => g.id === i.grupo)?.nome || ''}</i>`}</span></span>
    </button>`;
  }
  function renderLista() {
    const todas = doGrupo(), v = visiveis();
    const conta = { todos: todas.length, pendente: 0, dublado: 0, aprovado: 0 };
    for (const i of todas) conta[i.status]++;
    for (const b of $$('#aStatus button')) { b.setAttribute('aria-pressed', b.dataset.v === A.status); b.querySelector('span').textContent = conta[b.dataset.v]; }
    const mostra = v.slice(0, A.mostrar);
    lado.innerHTML = mostra.map(itemHtml).join('')
      + (v.length > mostra.length ? `<button class="btn ghost t-mais" id="aMais">Mostrar mais ${Math.min(300, v.length - mostra.length)} (de ${v.length - mostra.length})</button>` : '')
      + (!v.length ? '<p class="note" style="padding:12px">Nenhum áudio com esse filtro.</p>' : '');
    rodape(conta, todas.length);
  }
  function rodape(conta, n) {
    const feitos = conta.dublado + conta.aprovado;
    $('#aBarra').style.width = n ? (feitos / n * 100) + '%' : '0';
    $('#aBarraRev').style.width = n ? (conta.aprovado / n * 100) + '%' : '0';
    $('#aResumo').textContent = `${feitos} de ${n} dublados (${n ? Math.floor(feitos / n * 100) : 0}%) · ${conta.aprovado} aprovados`;
  }
  function atualizarItem(i) {
    const b = lado.querySelector(`.a-item[data-id="${CSS.escape(i.id)}"]`);
    if (b) { const novo = document.createElement('div'); novo.innerHTML = itemHtml(i); b.replaceWith(novo.firstElementChild); }
    const todas = doGrupo(); const conta = { todos: todas.length, pendente: 0, dublado: 0, aprovado: 0 };
    for (const x of todas) conta[x.status]++;
    for (const bt of $$('#aStatus button')) bt.querySelector('span').textContent = conta[bt.dataset.v];
    rodape(conta, todas.length);
  }
  lado.addEventListener('click', (e) => {
    if (e.target.closest('#aMais')) { A.mostrar += 300; renderLista(); return; }
    const b = e.target.closest('.a-item'); if (b) selecionar(b.dataset.id);
  });

  // ---------------- área de trabalho ----------------
  async function selecionar(id) {
    if (A.cmp) await A.cmp.salvarPendente();
    A.sel = id;
    for (const b of lado.querySelectorAll('.a-item.sel')) b.classList.remove('sel');
    const b = lado.querySelector(`.a-item[data-id="${CSS.escape(id)}"]`);
    if (b) { b.classList.add('sel'); b.scrollIntoView({ block: 'nearest' }); }
    renderTrab();
  }
  function passo(d) {
    const v = visiveis(); if (!v.length) return;
    let p = v.findIndex(i => i.id === A.sel); p = p < 0 ? 0 : (p + d + v.length) % v.length;
    if (p >= A.mostrar) { A.mostrar = p + 100; renderLista(); }
    selecionar(v[p].id);
  }
  function falaHtml(i) {
    const grupo = A.dados.grupos.find(g => g.id === i.grupo);
    let corpo;
    if (i.falas.length) {
      const orig = i.falas.map(f => f.original).join('\n\n'), trs = i.falas.map(f => f.traducao);
      const tem = trs.some(Boolean);
      corpo = `<div class="a-falas"><div><span class="label">Original</span><div class="a-fala">${esc(semCodigos(orig))}</div></div>
        <div><span class="label">Tradução</span><div class="a-fala${tem ? '' : ' vazio'}">${tem ? esc(semCodigos(trs.map(t => t || '(ainda não traduzida)').join('\n\n'))) : 'Ainda não traduzida'}</div></div></div>`;
    } else if (i.texto != null) corpo = `<div class="a-falas"><div class="so"><span class="label">Texto no jogo</span><div class="a-fala">${esc(semCodigos(i.texto))}</div></div></div>`;
    else corpo = '';
    return `<section class="t-caixa"><div class="t-rot"><span class="label">${i.falas.length || i.texto != null ? 'Fala' : esc(grupo ? grupo.nome : 'Áudio')}</span>
        ${i.falas.length ? `<button class="btn peq ghost" id="aAbrirTexto" title="Abrir esta fala na aba Textos">Abrir na aba Textos</button>` : ''}</div>
      ${corpo}${i.nota ? `<p class="note a-nota">${esc(i.nota)}</p>` : ''}</section>`;
  }
  function renderTrab() {
    const i = atual(), w = $('#aTrab');
    if (!i) { if (A.cmp) A.cmp.parar(); w.innerHTML = '<div class="vis-vazio"><b>Nenhum áudio</b><span class="note">Escolha um áudio na lista.</span></div>'; return; }
    const v = visiveis(), pos = v.findIndex(x => x.id === i.id) + 1;
    const locais = i.vpaths.map(vp => `<code>${esc(vp.split('::').join(' › '))}</code>`).join('<br>');
    w.innerHTML = `
      <div class="t-cab">
        <div><h3>${esc(i.filtro || i.nome)} <span class="note">${pos ? pos + ' de ' + v.length : ''}</span></h3>
          <div class="note t-meta"><span><code>${esc(i.nome)}</code></span>${i.erro ? '' : ` · <span>${esc(i.codec)} · ${Som.fmtDur(i.duracao)}${i.laco ? ' · em laço' : ''}</span>`}</div>
          <div class="note a-locais">${locais}</div></div>
        <div class="t-nav"><button class="btn ghost" id="aAnt" title="Áudio anterior (Alt+↑)">‹ Anterior</button><button class="btn" id="aProx" title="Próximo áudio (Alt+↓)">Próximo ›</button></div>
      </div>
      <div class="t-corpo">
        ${falaHtml(i)}
        <div id="aAvisoDur"></div>
        ${i.erro ? `<div class="erros"><div>Não consegui ler este áudio: ${esc(i.erro)}</div></div>` : '<div id="aCmpLugar"></div>'}
      </div>`;
    if (!i.erro) {
      // o comparador é criado uma vez e só muda de lugar
      if (!A.cmp) { A.cmpEl = document.createElement('section'); A.cmpEl.className = 't-caixa'; A.cmp = Som.comparador(A.cmpEl, { aoMudar: (dub) => { const x = atual(); if (x) aoMudar(x, dub); } }); }
      $('#aCmpLugar').replaceWith(A.cmpEl);
      A.cmp.mostrar({ vpaths: i.vpaths, nome: i.nome, info: { codec: i.codec, taxa: i.taxa, canais: i.canais, duracao: i.duracao, problema: i.problema, patchavel: i.patchavel, dub: i.dub } });
    }
    avisoDuracao(i);
  }
  // aviso do plugin quando a dublagem (com o deslocamento) fica mais longa que o original
  function avisoDuracao(i) {
    const el = $('#aAvisoDur'); if (!el) return;
    const d = i.dub, dur = d ? d.duracao + (d.off || 0) / 1000 : 0;
    el.innerHTML = i.avisoDuracao && d && dur > i.duracao + 0.05
      ? `<div class="aviso a-aviso-dur">A dublagem tem ${Som.fmtDur(dur)}; o original, ${Som.fmtDur(i.duracao)}. ${esc(i.avisoDuracao)}</div>` : '';
  }
  function aoMudar(i, dub) {
    i.dub = dub; i.status = dub ? dub.status : 'pendente'; i.divergente = false;
    avisoDuracao(i);
    window.E4T_VERSAO_AUDIOS = (window.E4T_VERSAO_AUDIOS || 0) + 1; A.versao = window.E4T_VERSAO_AUDIOS;
    atualizarItem(i);
    if (window.Imagens) Imagens.atualizarPorcentagens();
  }
  $('#aTrab').addEventListener('click', (e) => {
    if (e.target.closest('#aAnt')) return passo(-1);
    if (e.target.closest('#aProx')) return passo(1);
    if (e.target.closest('#aAbrirTexto')) {
      const i = atual(); if (!i || !i.falas.length || !window.Textos) return;
      irParaTextos(i.falas[0].k);
    }
  });
  async function irParaTextos(k) {
    if (A.cmp) { A.cmp.parar(); await A.cmp.salvarPendente(); }
    const b = $('#abas button[data-aba="textos"]'); if (!b || b.disabled) return;
    mostrarAba('textos');
    Textos.irPara(k);
  }

  // ---------------- atalhos ----------------
  window.addEventListener('keydown', (e) => {
    if (ABA !== 'audios' || !PROJ || document.querySelector('dialog[open]')) return;
    if (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); passo(e.key === 'ArrowDown' ? 1 : -1); }
    else if (e.code === 'Space' && !/INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName) && A.cmp) { e.preventDefault(); A.cmp.alternar(); }
  });

  // ---------------- ciclo ----------------
  function aoMostrar() {
    if (!A.dados || A.versaoTextos !== (window.E4T_VERSAO_TEXTOS || 0) || A.versao !== (window.E4T_VERSAO_AUDIOS || 0)) carregar();
    else if (A.cmp) A.cmp.desenhar();
  }
  function aoSair() { if (A.cmp) A.cmp.parar(); }
  function iniciar() { A.dados = null; A.sel = null; A.grupo = null; A.filtro = ''; A.busca = ''; A.status = 'todos'; $('#aBusca').value = ''; $('#aTrab').innerHTML = ''; }
  function limpar() { Som.parar(); A.dados = null; lado.innerHTML = ''; $('#aTrab').innerHTML = ''; }
  async function salvarPendente() { if (A.cmp) await A.cmp.salvarPendente(); }

  window.Audios = { iniciar, limpar, aoMostrar, aoSair, salvarPendente };
})();
