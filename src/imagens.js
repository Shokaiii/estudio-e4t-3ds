// Aba Imagens (etapa 6): arquivos com texturas à esquerda; grade, original × editada à direita.
//  - 1º menu: grupos do plugin · 2º menu: filtro do plugin (ex.: pasta) · busca · status
//  - status: sem status · pendente (marcado à mão) · editada (automático ao importar)
//  - Original | Editada (PNG ou "No jogo"), zoom, "Alternar" (as duas no mesmo lugar)
//  - importar arrastando o PNG ou escolhendo; exportar; desfazer; exportar todas do arquivo
// As edições são as mesmas da aba Arquivos.
'use strict';
(function () {
  const I = {
    dados: null, grupo: null, filtro: '', busca: '', status: 'todos', sel: null, mostrar: 300,
    arq: null, tex: null, verA: 'original', verB: 'png', zoom: 'auto', alternar: false, alt: 'b', avisos: null, token: 0, versao: -1,
  };
  const lado = $('#iLista'), trab = $('#iTrab');
  const urls = new Map();          // vpath#i#qual -> dataURL (as originais não mudam; as editadas são esquecidas ao mudar)
  const chave = (v, i, q) => v + '#' + i + '#' + q;
  async function png(v, i, q) {
    const k = chave(v, i, q);
    if (urls.has(k)) return urls.get(k);
    const u = await E.imagemPng(v, i, q);
    if (urls.size > 400) urls.delete(urls.keys().next().value);
    urls.set(k, u);
    return u;
  }
  const esquecer = (v, i) => { for (const q of ['editada', 'jogo']) urls.delete(chave(v, i, q)); };
  const porVpath = () => { if (!I._idx || I._idxN !== I.dados.arquivos) { I._idx = new Map(I.dados.arquivos.map(a => [a.vpath, a])); I._idxN = I.dados.arquivos; } return I._idx; };
  const atual = () => I.sel && I.dados ? porVpath().get(I.sel) : null;
  const IC_VOLTAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m15 18-6-6 6-6"/></svg>';
  const IC_IR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 18 6-6-6-6"/></svg>';
  const tamanho = (n) => n == null ? '' : n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';

  async function carregar() {
    lado.innerHTML = '<p class="note" style="padding:12px">Procurando as imagens do jogo…</p>';
    try {
      I.dados = await E.imagensListar(); I.versao = window.E4T_VERSAO_IMAGENS || 0;
      if (!I.grupo || !I.dados.grupos.some(g => g.id === I.grupo)) I.grupo = I.dados.grupos[0].id;
      montarMenus(); renderLista();
      if (I.sel && !atual()) I.sel = null;
      if (!I.sel) { const v = visiveis(); if (v.length) selecionar(v[0].vpath); else renderTrab(); }
      else if (!I.arq || I.arq.vpath !== I.sel) selecionar(I.sel);
      atualizarPorcentagens();
    } catch (e) { lado.innerHTML = `<div class="erros" style="padding:10px"><div>${esc(e.message)}</div></div>`; }
  }

  // ---------------- menus e filtros ----------------
  function montarMenus() {
    const d = I.dados;
    $('#iGrupo').innerHTML = d.grupos.map(g => `<option value="${esc(g.id)}" ${g.id === I.grupo ? 'selected' : ''} title="${esc(g.descricao)}">${esc(g.nome)} (${d.arquivos.filter(a => a.grupo === g.id).length})</option>`).join('');
    const usa = d.filtro && (!d.filtro.grupos || d.filtro.grupos.includes(I.grupo));
    const sel = $('#iFiltro'); sel.hidden = !usa;
    if (usa) {
      const conta = new Map();
      for (const a of d.arquivos) if (a.grupo === I.grupo && a.filtro != null) conta.set(a.filtro, (conta.get(a.filtro) || 0) + 1);
      if (I.filtro && !conta.has(I.filtro)) I.filtro = '';
      sel.innerHTML = `<option value="">${esc(d.filtro.todos)}</option>` + [...conta].sort((a, b) => a[0].localeCompare(b[0], 'pt'))
        .map(([v, n]) => `<option value="${esc(v)}" ${v === I.filtro ? 'selected' : ''}>${esc(v)} (${n})</option>`).join('');
      sel.setAttribute('aria-label', d.filtro.nome);
    } else I.filtro = '';
  }
  const doGrupo = () => I.dados.arquivos.filter(a => a.grupo === I.grupo && (!I.filtro || a.filtro === I.filtro));
  const statusArq = (a) => a.pendentes ? 'pendente' : a.editadas ? 'editada' : 'nenhum';
  function visiveis() {
    const b = I.busca.toLowerCase();
    return doGrupo().filter(a => {
      if (I.status === 'pendente' && !a.pendentes) return false;
      if (I.status === 'editada' && !a.editadas) return false;
      return !b || a.vpath.toLowerCase().includes(b);
    });
  }
  $('#iGrupo').addEventListener('change', (e) => { I.grupo = e.target.value; I.filtro = ''; I.mostrar = 300; montarMenus(); renderLista(); const v = visiveis(); if (v.length) selecionar(v[0].vpath); else { I.sel = null; renderTrab(); } });
  $('#iFiltro').addEventListener('change', (e) => { I.filtro = e.target.value; I.mostrar = 300; renderLista(); });
  let tb; $('#iBusca').addEventListener('input', (e) => { clearTimeout(tb); tb = setTimeout(() => { I.busca = e.target.value.trim(); I.mostrar = 300; renderLista(); }, 150); });
  $('#iStatus').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; I.status = b.dataset.v; I.mostrar = 300; renderLista(); });

  // ---------------- lista ----------------
  function itemHtml(a) {
    const st = statusArq(a);
    return `<button class="t-item i-item st-${st}${a.vpath === I.sel ? ' sel' : ''}" data-v="${esc(a.vpath)}">
      <span class="t-bola" title="${st === 'pendente' ? 'Tem imagens pendentes' : st === 'editada' ? 'Imagens editadas' : 'Sem status'}"></span>
      <span class="t-txt"><span class="t-quem"><code>${esc(a.pasta.replace(/^romfs\//, ''))}</code>${a.tamanho != null ? ' · ' + tamanho(a.tamanho) : ''}</span>
        <span class="t-prev i-nome">${esc(a.nome)}${a.pendentes ? ` <span class="i-cont pend">${a.pendentes} pend.</span>` : ''}${a.editadas ? ` <span class="i-cont ed">${a.editadas} edit.</span>` : ''}</span></span>
    </button>`;
  }
  function renderLista() {
    const todos = doGrupo(), v = visiveis();
    const conta = { todos: todos.length, pendente: todos.filter(a => a.pendentes).length, editada: todos.filter(a => a.editadas).length };
    for (const b of $$('#iStatus button')) { b.setAttribute('aria-pressed', b.dataset.v === I.status); b.querySelector('span').textContent = conta[b.dataset.v]; }
    const mostra = v.slice(0, I.mostrar);
    lado.innerHTML = mostra.map(itemHtml).join('')
      + (v.length > mostra.length ? `<button class="btn ghost t-mais" id="iMais">Mostrar mais ${Math.min(300, v.length - mostra.length)} (de ${v.length - mostra.length})</button>` : '')
      + (!v.length ? '<p class="note" style="padding:12px">Nenhum arquivo com esse filtro.</p>' : '');
    rodape();
  }
  function rodape() {
    const todos = doGrupo();
    let ed = 0, pend = 0; for (const a of todos) { ed += a.editadas; pend += a.pendentes; }
    const n = ed + pend;
    $('#iBarra').style.width = n ? (ed / n * 100) + '%' : '0';
    $('#iResumo').textContent = n ? `${ed} de ${n} imagens editadas (${Math.floor(ed / n * 100)}%) · ${pend} pendentes` : 'Nenhuma imagem marcada como pendente neste grupo';
  }
  function atualizarItem(a) {
    const b = lado.querySelector(`.i-item[data-v="${CSS.escape(a.vpath)}"]`);
    if (b) { const n = document.createElement('div'); n.innerHTML = itemHtml(a); b.replaceWith(n.firstElementChild); }
    const todos = doGrupo();
    const conta = { todos: todos.length, pendente: todos.filter(x => x.pendentes).length, editada: todos.filter(x => x.editadas).length };
    for (const bt of $$('#iStatus button')) bt.querySelector('span').textContent = conta[bt.dataset.v];
    rodape();
  }
  lado.addEventListener('click', (e) => {
    if (e.target.closest('#iMais')) { I.mostrar += 300; renderLista(); return; }
    const b = e.target.closest('.i-item'); if (b) selecionar(b.dataset.v);
  });

  // ---------------- arquivo selecionado ----------------
  async function selecionar(vpath, tex) {
    I.sel = vpath; I.avisos = null;
    for (const b of lado.querySelectorAll('.i-item.sel')) b.classList.remove('sel');
    const b = lado.querySelector(`.i-item[data-v="${CSS.escape(vpath)}"]`);
    if (b) { b.classList.add('sel'); b.scrollIntoView({ block: 'nearest' }); }
    const tk = ++I.token;
    trab.innerHTML = '<p class="note" style="padding:18px">Abrindo…</p>';
    try {
      const r = await E.imagensTexturas(vpath);
      if (tk !== I.token) return;
      I.arq = r; I.mostrarGrade = 240;
      I.tex = tex != null && r.texturas.some(t => t.i === tex) ? tex : (r.texturas[0] ? r.texturas[0].i : null);
      renderTrab();
    } catch (e) { if (tk === I.token) { I.arq = null; trab.innerHTML = `<div class="erros" style="margin:14px"><div>${esc(e.message)}</div></div>`; } }
  }
  function passoArquivo(d) {
    const v = visiveis(); if (!v.length) return;
    let p = v.findIndex(a => a.vpath === I.sel); p = p < 0 ? 0 : (p + d + v.length) % v.length;
    if (p >= I.mostrar) { I.mostrar = p + 100; renderLista(); }
    selecionar(v[p].vpath);
  }
  function passoTextura(d) {
    if (!I.arq || I.arq.texturas.length < 2) return passoArquivo(d);
    const ts = I.arq.texturas; let p = ts.findIndex(t => t.i === I.tex);
    p = (p + d + ts.length) % ts.length;
    selecionarTextura(ts[p].i);
  }

  function renderTrab() {
    const a = atual();
    if (!a || !I.arq || I.arq.vpath !== a.vpath) { if (!a) trab.innerHTML = '<div class="vis-vazio"><b>Nenhum arquivo</b><span class="note">Escolha um arquivo na lista.</span></div>'; return; }
    const r = I.arq, ts = r.texturas;
    const formatos = [...new Set(ts.map(t => t.formato))].join(', ');
    const v = visiveis(), pos = v.findIndex(x => x.vpath === a.vpath) + 1;
    trab.innerHTML = `
      <div class="t-cab">
        <div><h3>${esc(a.nome)} <span class="note">${pos ? pos + ' de ' + v.length : ''}</span></h3>
          <div class="note t-meta"><code>${esc(a.vpath.split('::').join(' › '))}</code> · ${ts.length} textura${ts.length === 1 ? '' : 's'}${r.quadros !== ts.length ? ` (${r.quadros} quadros)` : ''}${formatos ? ' · ' + esc(formatos) : ''}${r.patchavel ? '' : ' · <b>só para ver</b> (fora do LayeredFS)'}</div></div>
        <div class="t-nav">
          ${ts.length ? '<button class="btn ghost" id="iExpTodas" title="Exportar todas as texturas deste arquivo (PNG) para uma pasta">Exportar todas</button>' : ''}
          <button class="btn ghost" id="iArqAnt" title="Arquivo anterior">‹ Anterior</button><button class="btn" id="iArqProx" title="Próximo arquivo">Próximo ›</button></div>
      </div>
      <div class="t-corpo">
        ${ts.length > 1 ? `<section class="t-caixa"><div class="t-rot"><span class="label">Texturas (${ts.length})</span><span class="note" id="iGradeNota"></span>
            ${r.patchavel ? `<span class="i-esp"></span><button class="btn peq ghost" id="iMarcarTodas" title="Marcar todas as texturas deste arquivo como pendentes">Marcar todas como pendentes</button><button class="btn peq ghost" id="iDesmarcarTodas" title="Tirar o status pendente de todas (as editadas continuam editadas)">Desmarcar todas</button>` : ''}</div>
          <div class="i-grade" id="iGrade"></div></section>` : ''}
        ${ts.length ? '<section class="t-caixa" id="iTex"></section>' : '<div class="vis-vazio"><b>Nenhuma textura</b><span class="note">Este arquivo não tem imagens.</span></div>'}
      </div>`;
    if (ts.length > 1) renderGrade();
    if (ts.length) renderTextura();
  }

  // ---------------- grade ----------------
  let obs = null;
  function renderGrade() {
    const g = $('#iGrade'); if (!g) return;
    const ts = I.arq.texturas, mostra = ts.slice(0, I.mostrarGrade);
    const ed = ts.filter(t => t.status === 'editada').length, pend = ts.filter(t => t.status === 'pendente').length;
    $('#iGradeNota').textContent = [ed && `${ed} editada${ed > 1 ? 's' : ''}`, pend && `${pend} pendente${pend > 1 ? 's' : ''}`].filter(Boolean).join(' · ');
    g.innerHTML = mostra.map(t => `<button class="i-thumb st-${t.status || 'nenhum'}${t.i === I.tex ? ' sel' : ''}" data-i="${t.i}" title="${esc(t.nome)} · ${t.W}×${t.H}${t.iguais ? ` · usada em ${t.iguais + 1} quadros` : ''}">
        <span class="i-mini xadrez"><img data-i="${t.i}" alt=""></span><span class="nm">${esc(t.nome)}</span>
        <span class="i-row"><span class="dim">${t.W}×${t.H}</span>${t.status === 'editada' ? '<span class="i-marca ed">editada</span>' : t.status === 'pendente' ? '<span class="i-marca pend">pendente</span>' : t.problema ? '<span class="i-marca">?</span>' : ''}</span></button>`).join('')
      + (ts.length > mostra.length ? `<button class="btn ghost" id="iGradeMais" style="grid-column:1/-1">Mostrar mais (${ts.length - mostra.length} restantes)</button>` : '');
    if (obs) obs.disconnect();
    const vp = I.arq.vpath;
    obs = new IntersectionObserver((es) => es.forEach(e => {
      if (!e.isIntersecting) return; obs.unobserve(e.target);
      const t = I.arq && I.arq.vpath === vp && I.arq.texturas.find(x => x.i === +e.target.dataset.i);
      if (!t || t.problema) return;
      png(vp, t.i, t.status === 'editada' ? 'editada' : 'original').then(u => { if (u) e.target.src = u; }).catch(() => {});
    }), { root: g, rootMargin: '200px' });
    for (const im of g.querySelectorAll('img[data-i]')) obs.observe(im);
  }
  function atualizarThumb(t) {
    const b = $(`#iGrade .i-thumb[data-i="${t.i}"]`); if (!b) return;
    b.className = `i-thumb st-${t.status || 'nenhum'}${t.i === I.tex ? ' sel' : ''}`;
    const row = b.querySelector('.i-row');
    row.innerHTML = `<span class="dim">${t.W}×${t.H}</span>${t.status === 'editada' ? '<span class="i-marca ed">editada</span>' : t.status === 'pendente' ? '<span class="i-marca pend">pendente</span>' : ''}`;
    const img = b.querySelector('img'); png(I.arq.vpath, t.i, t.status === 'editada' ? 'editada' : 'original').then(u => { if (u) img.src = u; }).catch(() => {});
    const ts = I.arq.texturas, ed = ts.filter(x => x.status === 'editada').length, pend = ts.filter(x => x.status === 'pendente').length;
    const n = $('#iGradeNota'); if (n) n.textContent = [ed && `${ed} editada${ed > 1 ? 's' : ''}`, pend && `${pend} pendente${pend > 1 ? 's' : ''}`].filter(Boolean).join(' · ');
  }
  function selecionarTextura(i) {
    I.tex = i; I.avisos = null;
    for (const b of $$('#iGrade .i-thumb')) b.classList.toggle('sel', +b.dataset.i === i);
    const b = $(`#iGrade .i-thumb[data-i="${i}"]`);
    if (!b && I.arq.texturas.findIndex(t => t.i === i) >= I.mostrarGrade) { I.mostrarGrade = I.arq.texturas.findIndex(t => t.i === i) + 100; renderGrade(); }
    const c = $(`#iGrade .i-thumb[data-i="${i}"]`); if (c) c.scrollIntoView({ block: 'nearest' });
    renderTextura();
  }

  // ---------------- textura ----------------
  const texAtual = () => I.arq && I.arq.texturas.find(t => t.i === I.tex);
  function renderTextura() {
    const el = $('#iTex'), t = texAtual(); if (!el || !t) return;
    const r = I.arq, pode = r.patchavel && !t.problema, ts = r.texturas;
    const pos = ts.findIndex(x => x.i === t.i) + 1;
    const statusHtml = t.status === 'editada'
      ? '<span class="pilula">Editada</span>'
      : `<div class="seg" id="iSt" title="Marque como pendente as imagens que precisam ser editadas"><button type="button" data-v="" aria-pressed="${!t.status}">Sem status</button><button type="button" data-v="pendente" aria-pressed="${t.status === 'pendente'}">Pendente</button></div>`;
    const avisos = I.avisos && I.avisos.i === t.i ? I.avisos.lista : [];
    if (t.problema) {
      el.innerHTML = `<div class="i-tex-cab"><div><b>${esc(t.nome)}</b> <span class="note">${t.W || '?'}×${t.H || '?'} · ${esc(t.formato || '')}</span></div></div>
        <div class="erros"><div>Esta textura não pode ser lida: ${esc(t.problema)}.</div></div>`;
      return;
    }
    el.innerHTML = `
      <div class="i-tex-cab">
        <div class="i-tex-tit"><b>${esc(t.nome)}</b>${ts.length > 1 ? ` <span class="note">${pos} de ${ts.length}</span>` : ''}
          <div class="note">${t.W}×${t.H} · ${esc(t.formato)}${t.descricaoFormato ? ' — ' + esc(t.descricaoFormato) : ''}${t.detalhe ? ' · ' + esc(t.detalhe) : ''}${t.iguais ? ` · usada em ${t.iguais + 1} quadros` : ''}</div></div>
        <span class="i-esp"></span>
        ${r.patchavel ? statusHtml : ''}
        ${ts.length > 1 ? `<button class="btn ghost peq" id="iTexAnt" title="Textura anterior (Alt+↑)">${IC_VOLTAR}</button><button class="btn ghost peq" id="iTexProx" title="Próxima textura (Alt+↓)">${IC_IR}</button>` : ''}
        <button class="btn peq${I.alternar ? ' on' : ''}" id="iAlternar" title="Mostra a original e a editada no mesmo lugar: clique na imagem (ou Espaço) para trocar" ${t.status === 'editada' ? '' : 'disabled'}>Alternar</button>
        <div class="seg peq" id="iZoom">${['auto', '1', '2', '4'].map(z => `<button type="button" data-z="${z}" aria-pressed="${I.zoom === z}">${z === 'auto' ? 'Ajustar' : z + '×'}</button>`).join('')}</div>
      </div>
      ${avisos.length ? `<div class="avisos-img">${avisos.map(x => `<div class="aviso">${esc(x)}</div>`).join('')}</div>` : ''}
      ${I.alternar && t.status === 'editada' ? `
        <figure class="i-fig i-alt"><figcaption><span class="label" id="iAltRot">${I.alt === 'a' ? 'Original' : I.verB === 'jogo' ? 'Editada — no jogo' : 'Editada'}</span><span class="note">Clique na imagem ou aperte Espaço para trocar</span></figcaption>
          <div class="i-quadro xadrez" id="iQAlt"><img id="iImgAlt" alt=""></div></figure>` : `
      <div class="i-cols">
        <figure class="i-fig"><figcaption>${(r.referencias || []).length
              ? `<div class="seg peq" id="iVerA" title="Compare com a mesma imagem em outro idioma"><button type="button" data-v="original" aria-pressed="${I.verA === 'original'}">Original</button>${r.referencias.map((n, k) => `<button type="button" data-v="ref:${k}" aria-pressed="${I.verA === 'ref:' + k}">${esc(n)}</button>`).join('')}</div>`
              : '<span class="label">Original</span><span class="note">pasta do jogo</span>'}
            <span class="i-esp"></span><button class="btn peq ghost" data-acao="exp-orig">Exportar ${I.verA === 'original' || !(r.referencias || []).length ? 'original' : 'esta'}</button></figcaption>
          <div class="i-quadro xadrez"><img id="iImgA" alt="Textura original"></div></figure>
        <figure class="i-fig${pode ? ' soltar' : ''}" id="iSoltar"><figcaption><span class="label">Editada</span>
            ${t.status === 'editada' ? `<div class="seg peq" id="iVerB" title="“No jogo” mostra a imagem depois de passar pelo formato da textura (cores, transparência e compressão como o jogo vai mostrar)"><button type="button" data-v="png" aria-pressed="${I.verB === 'png'}">PNG</button><button type="button" data-v="jogo" aria-pressed="${I.verB === 'jogo'}">No jogo</button></div>` : ''}
            <span class="i-esp"></span>
            ${t.status === 'editada' ? '<button class="btn peq ghost" data-acao="exp-ed">Exportar editada</button>' : ''}</figcaption>
          <div class="i-quadro xadrez" id="iQB">${t.status === 'editada' ? '<img id="iImgB" alt="Textura editada">'
            : pode ? '<div class="i-vazio"><b>Arraste o PNG editado aqui</b><span class="note">ou</span><button class="btn peq" data-acao="importar">Escolher PNG…</button><span class="note">Mesmo tamanho da original: ' + t.W + '×' + t.H + '</span></div>'
            : '<div class="i-vazio note">Este arquivo fica fora do LayeredFS: só dá para ver.</div>'}</div>
          ${t.status === 'editada' && pode ? '<div class="tex-botoes"><button class="btn peq" data-acao="importar">Trocar PNG…</button><button class="btn peq ghost perigo" data-acao="desfazer">Desfazer edição</button></div>' : ''}
        </figure>
      </div>`}`;
    carregarImagens(t);
  }
  // o que aparece no quadro da original: a original ou uma referência (se o arquivo tiver)
  const verA = () => (I.verA !== 'original' && I.arq && (I.arq.referencias || []).length > +I.verA.slice(4) ? I.verA : 'original');
  async function carregarImagens(t) {
    const vp = I.arq.vpath, tk = I.token, qB = I.verB === 'jogo' ? 'jogo' : 'editada';
    const pegar = async (id, q) => { const im = $('#' + id); if (!im) return; try { const u = await png(vp, t.i, q); if (tk === I.token && I.tex === t.i && u) { im.src = u; aplicarZoom(im, t); } } catch (e) { im.replaceWith(Object.assign(document.createElement('span'), { className: 'note', textContent: e.message })); } };
    if (I.alternar && t.status === 'editada') return pegar('iImgAlt', I.alt === 'a' ? 'original' : qB);
    pegar('iImgA', verA());
    if (t.status === 'editada') pegar('iImgB', qB);
  }
  function aplicarZoom(im, t) {
    if (I.zoom === 'auto') {
      // cabe no quadro: imagens pequenas aumentam em passos inteiros (pixels nítidos), grandes diminuem
      const q = im.parentElement, larg = Math.max(100, (q ? q.clientWidth : 400) - 22), alt = Math.max(180, window.innerHeight - 360);
      let f = Math.min(larg / t.W, alt / t.H); if (f >= 1) f = Math.max(1, Math.min(8, Math.floor(f)));
      im.style.maxWidth = 'none'; im.style.maxHeight = 'none'; im.style.width = Math.round(t.W * f) + 'px'; im.style.height = Math.round(t.H * f) + 'px';
    }
    else { im.style.maxWidth = 'none'; im.style.maxHeight = 'none'; im.style.width = (t.W * +I.zoom) + 'px'; im.style.height = (t.H * +I.zoom) + 'px'; }
  }
  function trocarAlternado() {
    const t = texAtual(); if (!I.alternar || !t || t.status !== 'editada') return;
    I.alt = I.alt === 'a' ? 'b' : 'a';
    const rot = $('#iAltRot'); if (rot) rot.textContent = I.alt === 'a' ? 'Original' : I.verB === 'jogo' ? 'Editada — no jogo' : 'Editada';
    carregarImagens(t);
  }

  // ---------------- ações ----------------
  function aplicarContagem(r) {
    const a = atual(); if (!a) return;
    a.editadas = r.editadas; a.pendentes = r.pendentes;
    if (r.resumo) I.dados.resumo = r.resumo;
    atualizarItem(a);
    if (r.salvo) mostrarSalvo(r.salvo);
    atualizarPorcentagens();
  }
  async function marcar(lista, pendente) {
    try {
      const r = await E.imagensMarcar(I.arq.vpath, lista, pendente);
      for (const t of I.arq.texturas) if (lista.includes(t.i) && t.status !== 'editada') { t.status = pendente ? 'pendente' : null; atualizarThumb(t); }
      aplicarContagem(r);
      renderTextura();
    } catch (e) { toast(e.message, true); }
  }
  async function depoisDeEditar(t, res) {
    esquecer(I.arq.vpath, t.i);
    const novo = await E.imagensTexturas(I.arq.vpath);
    const n = novo.texturas.find(x => x.i === t.i);
    Object.assign(t, n);
    window.E4T_VERSAO_IMAGENS = (window.E4T_VERSAO_IMAGENS || 0) + 1; I.versao = window.E4T_VERSAO_IMAGENS;
    if (res && res.estado) atualizarProjeto(res.estado);
    const ed = novo.texturas.filter(x => x.status === 'editada').length, pend = novo.texturas.filter(x => x.status === 'pendente').length;
    // a contagem do arquivo vem da mesma regra do núcleo
    const a = atual(); if (a) { a.editadas = ed; a.pendentes = pend; atualizarItem(a); }
    atualizarThumb(t); renderTextura(); atualizarPorcentagens();
  }
  async function importar(caminho) {
    const t = texAtual(); if (!t) return;
    try {
      const r = await E.imagemEscolher(I.arq.vpath, t.i, caminho || null);
      if (!r) return;
      const s = await E.imagemSalvar(I.arq.vpath, t.i, r.png);
      I.avisos = { i: t.i, lista: (s.avisos || []).filter(x => !/igual à original/.test(x)) };
      await depoisDeEditar(t, s);
      if (s.avisos && s.avisos.length) I.avisos = { i: t.i, lista: s.avisos };
      renderTextura();
      toast(s.igual ? 'A imagem é igual à original: nada foi alterado.' : `Imagem salva no projeto (${r.nomeArquivo}).`);
    } catch (e) { mostrarResultado('Não deu para usar esta imagem', e.message, []); }
  }

  trab.addEventListener('click', async (e) => {
    if (!I.arq) return;
    const t = texAtual();
    if (e.target.closest('#iArqAnt')) return passoArquivo(-1);
    if (e.target.closest('#iArqProx')) return passoArquivo(1);
    if (e.target.closest('#iTexAnt')) return passoTextura(-1);
    if (e.target.closest('#iTexProx')) return passoTextura(1);
    if (e.target.closest('#iGradeMais')) { I.mostrarGrade += 480; renderGrade(); return; }
    const th = e.target.closest('.i-thumb'); if (th) return selecionarTextura(+th.dataset.i);
    if (e.target.closest('#iMarcarTodas')) return marcar(I.arq.texturas.filter(x => x.status !== 'editada' && !x.problema).map(x => x.i), true);
    if (e.target.closest('#iDesmarcarTodas')) return marcar(I.arq.texturas.filter(x => x.status === 'pendente').map(x => x.i), false);
    if (e.target.closest('#iExpTodas')) {
      try { const r = await E.imagensExportarArquivo(I.arq.vpath); if (!r) return;
        mostrarResultado('Imagens exportadas', `${r.exportadas} imagem(ns) em ${r.pasta}`, r.erros || []);
      } catch (err) { toast(err.message, true); }
      return;
    }
    const st = e.target.closest('#iSt button'); if (st && t) return marcar([t.i], st.dataset.v === 'pendente');
    const z = e.target.closest('#iZoom button');
    if (z) { I.zoom = z.dataset.z; for (const b of $$('#iZoom button')) b.setAttribute('aria-pressed', b === z); for (const im of trab.querySelectorAll('.i-quadro img')) aplicarZoom(im, t); return; }
    const vb = e.target.closest('#iVerB button'); if (vb) { I.verB = vb.dataset.v; renderTextura(); return; }
    const va = e.target.closest('#iVerA button'); if (va) { I.verA = va.dataset.v; renderTextura(); return; }
    if (e.target.closest('#iAlternar')) { I.alternar = !I.alternar; I.alt = 'b'; renderTextura(); return; }
    if (e.target.closest('#iQAlt')) return trocarAlternado();
    const b = e.target.closest('[data-acao]'); if (!b || !t) return;
    const nome = t.nome;
    switch (b.dataset.acao) {
      case 'importar': return importar(null);
      case 'exp-orig': try { if (await E.imagemExportar(I.arq.vpath, t.i, verA(), nome)) toast('Imagem exportada.'); } catch (err) { toast(err.message, true); } return;
      case 'exp-ed': try { if (await E.imagemExportar(I.arq.vpath, t.i, I.verB === 'jogo' ? 'jogo' : 'editada', nome)) toast('Imagem exportada.'); } catch (err) { toast(err.message, true); } return;
      case 'desfazer': {
        const r = await perguntar('Desfazer edição', 'A imagem editada sai do projeto e a textura volta a ser a original (depois do próximo SALVAR). O status volta a pendente.', [['nao', 'Cancelar', 'ghost'], ['sim', 'Desfazer edição', 'primary']]);
        if (r !== 'sim') return;
        try { const s = await E.imagemDesfazer(I.arq.vpath, t.i); I.alternar = false; await depoisDeEditar(t, s); toast('Edição desfeita.'); } catch (err) { toast(err.message, true); }
      }
    }
  });
  // arrastar o PNG para "Editada"
  trab.addEventListener('dragover', (e) => { const s = e.target.closest('.i-fig.soltar'); if (s && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); e.stopPropagation(); s.classList.add('sobre'); } });
  trab.addEventListener('dragleave', (e) => { const s = e.target.closest('.i-fig.soltar'); if (s) s.classList.remove('sobre'); });
  trab.addEventListener('drop', (e) => {
    const s = e.target.closest('.i-fig.soltar'); if (!s) return;
    e.preventDefault(); e.stopPropagation(); s.classList.remove('sobre');
    const f = e.dataTransfer.files[0], c = f && E.caminhoDoArquivo(f);
    if (c) importar(c);
  });
  window.addEventListener('resize', () => { if (ABA === 'imagens' && I.zoom === 'auto') { const t = texAtual(); if (t) for (const im of trab.querySelectorAll('.i-quadro img')) aplicarZoom(im, t); } });

  // ---------------- porcentagem nas abas (Textos, Imagens, Áudios) ----------------
  async function atualizarPorcentagens() {
    const abas = { textos: '#abaPct', imagens: '#abaPctImg', audios: '#abaPctAud' };
    const ligada = CFG.porcentagemNaAba !== false && PROJ && PROJ.abas;
    if (!ligada) { for (const s of Object.values(abas)) { const el = $(s); if (el) el.hidden = true; } return; }
    let r; try { r = await E.porcentagens(); } catch { return; }
    for (const [k, s] of Object.entries(abas)) {
      const el = $(s); if (!el) continue;
      const v = PROJ && PROJ.abas[k] ? r[k] : null;
      el.hidden = v == null; if (v != null) el.textContent = v + '%';
    }
  }

  // ---------------- atalhos ----------------
  window.addEventListener('keydown', (e) => {
    if (ABA !== 'imagens' || !PROJ || document.querySelector('dialog[open]')) return;
    if (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); passoTextura(e.key === 'ArrowDown' ? 1 : -1); }
    else if (e.code === 'Space' && I.alternar && !/INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName)) { e.preventDefault(); trocarAlternado(); }
  });

  // ---------------- ciclo ----------------
  function aoMostrar() {
    if (!I.dados || I.versao !== (window.E4T_VERSAO_IMAGENS || 0)) { urls.clear(); carregar(); }
  }
  function iniciar() { I.dados = null; I.sel = null; I.arq = null; I.grupo = null; I.filtro = ''; I.busca = ''; I.status = 'todos'; I.alternar = false; urls.clear(); $('#iBusca').value = ''; trab.innerHTML = ''; atualizarPorcentagens(); }
  function limpar() { I.dados = null; I.arq = null; urls.clear(); lado.innerHTML = ''; trab.innerHTML = ''; for (const s of ['#abaPctImg', '#abaPctAud']) { const el = $(s); if (el) el.hidden = true; } }

  window.Imagens = { iniciar, limpar, aoMostrar, atualizarPorcentagens };
})();
