// Aba Arquivos (etapa 3): árvore da ROM à esquerda e visualizador à direita.
//  - texto (MSBT...): editar as mensagens (salvas sozinhas no projeto)
//  - imagem (BCLIM, CGFX, BCFNT...): exportar a original e importar a editada (salva sozinha no projeto)
//  - áudio (HCA, CWAV...): ouvir, exportar e importar a dublagem (o mesmo comparador da aba Áudios)
//  - pacote (DARC, UMSBT...): lista do que tem dentro (também aparece na árvore)
//  - desconhecido: visualizador hexadecimal (qualquer arquivo pode ser visto em hexadecimal)
// O que é salvo aqui é o mesmo que as abas Textos, Imagens e Áudios usam.
'use strict';
(function () {
  const SEP = '::';
  const A = {
    lista: [], conteineres: [], editados: new Set(),
    abertas: new Set(['romfs']),          // pastas/pacotes abertos na árvore
    filhos: new Map(),                     // vpath do pacote -> [{ nome, tamanho, vpath }]
    sel: null,                             // vpath selecionado
    info: null,                            // resultado de arquivoAbrir
    modo: 'visual',                        // 'visual' | 'hex'
    sujo: new Map(),                       // textos alterados ainda não salvos (ou com erro): id -> texto
    avisosImg: null,                       // { i, avisos } da última imagem importada
    texturaSel: 0,
    carregado: false,
  };
  const arvoreEl = $('#arvore'), visEl = $('#arqVis');

  const kb = (n) => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
  const ext = (nome) => { const m = /\.[^./]+$/.exec(nome); return m ? m[0].toLowerCase() : ''; };
  const ehConteiner = (nome) => A.conteineres.includes(ext(nome));
  const editadoAbaixo = (vp) => { for (const k of A.editados) if (k === vp || k.startsWith(vp + SEP) || k.startsWith(vp + '/')) return true; return false; };

  const ICONES = {
    pasta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/></svg>',
    pacote: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m21 8-9-5-9 5 9 5 9-5Z"/><path d="M3 8v8l9 5 9-5V8M12 13v8"/></svg>',
    texto: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
    imagem: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/></svg>',
    audio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg>',
    arquivo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z"/><path d="M14 3v6h6"/></svg>',
    seta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m9 6 6 6-6 6"/></svg>',
  };
  const TIPO_EXT = { '.msbt': 'texto', '.bclyt': 'texto', '.umsbt': 'pacote', '.bclim': 'imagem', '.bcres': 'imagem', '.cgfx': 'imagem', '.bcfnt': 'imagem', '.icn': 'imagem',
    '.bcstm': 'audio', '.bcwav': 'audio', '.cwav': 'audio', '.bcsar': 'audio', '.hca': 'audio', '.hcamx': 'audio', '.wav': 'audio' };
  const iconeDe = (nome) => ICONES[ehConteiner(nome) ? 'pacote' : TIPO_EXT[ext(nome)] || 'arquivo'];

  // ======================= árvore =======================
  // monta a estrutura de pastas a partir da lista de caminhos
  let raiz = null;
  function montarEstrutura() {
    raiz = { nome: '', caminho: '', pastas: new Map(), arquivos: [] };
    for (const a of A.lista) {
      const partes = a.rel.split('/');
      let no = raiz;
      for (let k = 0; k < partes.length - 1; k++) {
        const c = partes.slice(0, k + 1).join('/');
        if (!no.pastas.has(partes[k])) no.pastas.set(partes[k], { nome: partes[k], caminho: c, pastas: new Map(), arquivos: [] });
        no = no.pastas.get(partes[k]);
      }
      no.arquivos.push(a);
    }
  }

  function linha({ vp, nome, nivel, tipo, aberto, tamanho, expansivel, editado, foraPatch, titulo }) {
    return `<div class="no${A.sel === vp ? ' sel' : ''}${foraPatch ? ' fora' : ''}" role="treeitem" tabindex="-1" data-vp="${esc(vp)}" data-tipo="${tipo}"
      ${expansivel ? `aria-expanded="${!!aberto}"` : ''} style="--n:${nivel}" title="${esc(titulo || vp)}">
      <span class="seta${expansivel ? '' : ' vazia'}${aberto ? ' aberta' : ''}">${expansivel ? ICONES.seta : ''}</span>
      <span class="ic">${tipo === 'pasta' ? ICONES.pasta : iconeDe(nome)}</span>
      <span class="nm">${esc(nome)}</span>${editado ? '<span class="marca" title="Alterado"></span>' : ''}
      ${tamanho != null ? `<span class="tam">${kb(tamanho)}</span>` : ''}</div>`;
  }

  function renderArvore() {
    const busca = $('#arqBusca').value.trim().toLowerCase();
    const soAlt = $('#arqSoAlterados').checked;
    const out = [];
    if (busca || soAlt) {
      // lista plana com o que combina
      let n = 0;
      const lista = [];
      for (const a of A.lista) {
        if (busca && !a.rel.toLowerCase().includes(busca)) continue;
        if (soAlt && !editadoAbaixo(a.rel)) continue;
        lista.push(a);
      }
      for (const v of (soAlt ? [...A.editados].filter(k => k.includes(SEP) && (!busca || k.toLowerCase().includes(busca))) : [])) lista.push({ rel: v, interno: true });
      for (const a of lista) {
        if (++n > 800) { out.push(`<div class="note" style="padding:8px 12px">Mostrando os primeiros 800 resultados. Refine a busca.</div>`); break; }
        const nome = a.interno ? a.rel.split(SEP).pop() : a.rel.split('/').pop();
        out.push(linha({ vp: a.rel, nome: a.interno ? a.rel.split(SEP).map(x => x.split('/').pop()).join(' › ') : a.rel, nivel: 0, tipo: 'arquivo', tamanho: a.tamanho, editado: editadoAbaixo(a.rel), foraPatch: a.patchavel === false, titulo: a.rel }));
        void nome;
      }
      if (!lista.length) out.push(`<div class="note" style="padding:10px 12px">${soAlt && !busca ? 'Nenhum arquivo alterado ainda.' : 'Nenhum arquivo encontrado.'}</div>`);
    } else {
      const andar = (no, nivel) => {
        const pastas = [...no.pastas.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt', { numeric: true }));
        for (const p of pastas) {
          const ab = A.abertas.has(p.caminho);
          out.push(linha({ vp: p.caminho, nome: p.nome, nivel, tipo: 'pasta', aberto: ab, expansivel: true, editado: editadoAbaixo(p.caminho) }));
          if (ab) andar(p, nivel + 1);
        }
        for (const a of no.arquivos) arquivoNaArvore(a.rel, a.rel.split('/').pop(), a.tamanho, nivel, a.patchavel === false);
      };
      const arquivoNaArvore = (vp, nome, tamanho, nivel, foraPatch) => {
        const exp = ehConteiner(nome) || A.filhos.has(vp);
        const ab = exp && A.abertas.has(vp);
        out.push(linha({ vp, nome, nivel, tipo: 'arquivo', aberto: ab, expansivel: exp, tamanho, editado: editadoAbaixo(vp), foraPatch,
          titulo: foraPatch ? vp + ' — fora do LayeredFS (só visualização)' : vp }));
        if (ab) {
          const f = A.filhos.get(vp);
          if (!f) out.push(`<div class="no carregando" style="--n:${nivel + 1}"><span class="note">abrindo…</span></div>`);
          else if (!f.length) out.push(`<div class="no vazio-no" style="--n:${nivel + 1}"><span class="note">${f.erro ? esc(f.erro) : 'pacote vazio'}</span></div>`);
          else for (const c of f) arquivoNaArvore(c.vpath, c.nome, c.tamanho, nivel + 1, foraPatch);
        }
      };
      andar(raiz, 0);
    }
    arvoreEl.innerHTML = out.join('');
    $('#arqConta').textContent = `${A.lista.length} arquivos no jogo${A.editados.size ? ` · ${[...new Set([...A.editados].map(k => k.split(SEP)[0]))].length} alterado(s)` : ''}`;
  }

  async function carregarFilhos(vp) {
    if (A.filhos.has(vp)) return;
    try {
      const info = await E.arquivoAbrir(vp);
      const f = info.filhos ? info.filhos.map(x => ({ nome: x.nome, tamanho: x.tamanho, vpath: x.vpath })) : [];
      if (!info.filhos) f.erro = info.erro || info.erroFormato || 'não é um pacote';
      A.filhos.set(vp, f);
    } catch (e) { const f = []; f.erro = e.message; A.filhos.set(vp, f); }
  }

  async function alternar(vp) {
    if (A.abertas.has(vp)) A.abertas.delete(vp);
    else { A.abertas.add(vp); renderArvore(); if (vp.includes('.') || vp.includes(SEP)) await carregarFilhosSePacote(vp); }
    renderArvore();
    focar(vp);
  }
  async function carregarFilhosSePacote(vp) {
    const no = arvoreEl.querySelector(`.no[data-vp="${CSS.escape(vp)}"]`);
    if (no && no.dataset.tipo === 'arquivo') await carregarFilhos(vp);
  }
  // abre as pastas e pacotes até um caminho
  async function revelar(vp) {
    const [rel, ...dentro] = vp.split(SEP);
    const partes = rel.split('/');
    for (let k = 1; k < partes.length; k++) A.abertas.add(partes.slice(0, k).join('/'));
    let atual = rel;
    for (const d of dentro) { A.abertas.add(atual); await carregarFilhos(atual); atual += SEP + d; }
    renderArvore();
    focar(vp, true);
  }
  function focar(vp, rolar) {
    const el = arvoreEl.querySelector(`.no[data-vp="${CSS.escape(vp)}"]`);
    if (el) { el.focus({ preventScroll: !rolar }); if (rolar) el.scrollIntoView({ block: 'nearest' }); }
  }

  arvoreEl.addEventListener('click', async (e) => {
    const no = e.target.closest('.no[data-vp]'); if (!no) return;
    const vp = no.dataset.vp;
    if (no.dataset.tipo === 'pasta') { alternar(vp); return; }
    if (e.target.closest('.seta') && no.hasAttribute('aria-expanded')) { alternar(vp); return; }
    selecionar(vp);
  });
  arvoreEl.addEventListener('dblclick', (e) => { const no = e.target.closest('.no[data-vp]'); if (no && no.hasAttribute('aria-expanded') && no.dataset.tipo === 'arquivo') alternar(no.dataset.vp); });
  arvoreEl.addEventListener('keydown', (e) => {
    const no = e.target.closest('.no[data-vp]'); if (!no) return;
    const nos = [...arvoreEl.querySelectorAll('.no[data-vp]')];
    const i = nos.indexOf(no);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const p = nos[i + (e.key === 'ArrowDown' ? 1 : -1)]; if (p) p.focus(); }
    else if (e.key === 'ArrowRight' && no.getAttribute('aria-expanded') === 'false') { e.preventDefault(); alternar(no.dataset.vp); }
    else if (e.key === 'ArrowLeft' && no.getAttribute('aria-expanded') === 'true') { e.preventDefault(); alternar(no.dataset.vp); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (no.dataset.tipo === 'pasta') alternar(no.dataset.vp); else selecionar(no.dataset.vp); }
  });
  arvoreEl.addEventListener('focusin', (e) => { for (const x of arvoreEl.querySelectorAll('.no[tabindex="0"]')) x.tabIndex = -1; const n = e.target.closest('.no'); if (n) n.tabIndex = 0; });
  let tBusca; $('#arqBusca').addEventListener('input', () => { clearTimeout(tBusca); tBusca = setTimeout(renderArvore, 120); });
  $('#arqSoAlterados').addEventListener('change', renderArvore);

  // ======================= visualizador =======================
  async function selecionar(vp, { forcar = false } = {}) {
    if (vp === A.sel && !forcar) return;
    if (!(await podeSair())) return;
    A.sel = vp; A.sujo.clear(); A.avisosImg = null; A.texturaSel = 0;
    renderArvore(); focar(vp);
    visEl.innerHTML = '<div class="vis-vazio"><span class="note">Abrindo…</span></div>';
    try {
      A.info = await E.arquivoAbrir(vp);
      if (A.sel !== vp) return;
      A.modo = A.info.formato ? 'visual' : 'hex';
      if (A.info.filhos && !A.filhos.has(vp)) A.filhos.set(vp, A.info.filhos.map(x => ({ nome: x.nome, tamanho: x.tamanho, vpath: x.vpath })));
      renderVis();
    } catch (e) { visEl.innerHTML = `<div class="vis-vazio"><div class="erros"><div>${esc(e.message)}</div></div></div>`; }
  }

  function cabecalho() {
    const i = A.info;
    const caminho = i.vpath.split(SEP).map((p, k) => `<span>${esc(k ? p : p)}</span>`).join('<i>›</i>');
    const chips = [];
    if (i.formato) chips.push(`<span class="chip-s ok">${esc(i.formato.nome)}</span>`);
    else if (!i.erro) chips.push('<span class="chip-s">Formato desconhecido</span>');
    for (const e of i.envelopes || []) chips.push(`<span class="chip-s">${esc(e)}</span>`);
    chips.push(`<span class="chip-s mono">${kb(i.tamanho)}${i.tamanhoAberto && i.tamanhoAberto !== i.tamanho ? ' → ' + kb(i.tamanhoAberto) : ''}</span>`);
    if (i.editado) chips.push('<span class="chip-s alt">Alterado</span>');
    if (!i.patchavel) chips.push('<span class="chip-s aviso-c" title="O LayeredFS só aplica code.bin, exheader.bin e o romfs">Fora do LayeredFS: só visualização</span>');
    const temVisual = !!i.formato;
    return `<div class="vis-cab">
      <div class="vis-tit"><b>${esc(i.nome)}</b><div class="caminho-vp">${caminho}</div><div class="chips-l">${chips.join('')}</div></div>
      <div class="vis-acoes">
        ${temVisual ? `<div class="seg" id="visModo"><button type="button" data-m="visual" aria-pressed="${A.modo === 'visual'}">${{ texto: 'Textos', imagem: 'Imagens', audio: 'Áudio', conteiner: 'Conteúdo' }[i.formato.tipo] || 'Visualização'}</button><button type="button" data-m="hex" aria-pressed="${A.modo === 'hex'}">Hexadecimal</button></div>` : ''}
        <button class="btn peq" id="visExportar" title="Salvar uma cópia do arquivo original${i.envelopes && i.envelopes.length ? ' (descomprimido)' : ''}">Exportar arquivo</button>
        ${i.editado ? '<button class="btn peq perigo" id="visDesfazer">Desfazer alterações</button>' : ''}
      </div></div>`;
  }

  function renderVis() {
    const i = A.info;
    if (!i) { visEl.innerHTML = vazio(); return; }
    let corpo;
    if (i.erro) corpo = `<div class="vis-corpo"><div class="erros"><div>${esc(i.erro)}</div></div></div>`;
    else if (A.modo === 'hex') corpo = '<div class="vis-corpo hex-wrap" id="hexWrap"></div>';
    else if (i.erroFormato) corpo = `<div class="vis-corpo"><div class="erros"><div>Não consegui abrir como ${esc(i.formato.nome)}: ${esc(i.erroFormato)}</div></div><p class="note">Use o modo Hexadecimal para ver o conteúdo.</p></div>`;
    else if (i.filhos) corpo = corpoPacote();
    else if (i.texto) corpo = corpoTexto();
    else if (i.imagem) corpo = corpoImagem();
    else if (i.audio) corpo = '<div class="vis-corpo"><div id="arqCmpLugar"></div></div>';
    else corpo = '<div class="vis-corpo hex-wrap" id="hexWrap"></div>';
    if (A.cmp) A.cmp.parar();
    visEl.innerHTML = cabecalho() + corpo;
    if (i.audio && A.modo === 'visual') ligarAudio();
    if ($('#hexWrap')) Hex.montar($('#hexWrap'), i);
    if (i.texto && A.modo === 'visual') ligarTexto();
    if (i.imagem && A.modo === 'visual') ligarImagem();
  }
  const vazio = () => `<div class="vis-vazio"><div class="ic-grande">${ICONES.arquivo}</div><b>Escolha um arquivo</b><span class="note">Textos e imagens podem ser editados aqui (tudo é salvo sozinho no projeto); o resto aparece em hexadecimal.<br>Pacotes (.arc, .umsbt…) abrem como pastas na árvore.</span></div>`;

  visEl.addEventListener('click', async (e) => {
    const m = e.target.closest('#visModo button');
    if (m) { if (m.dataset.m !== A.modo) { if (!(await podeSair())) return; A.modo = m.dataset.m; A.sujo.clear(); A.avisosImg = null; renderVis(); } return; }
    if (e.target.closest('#visExportar')) { try { const c = await E.arquivoExportar(A.sel, true); if (c) toast('Arquivo exportado.'); } catch (err) { toast(err.message, true); } return; }
    if (e.target.closest('#visDesfazer')) {
      const r = await perguntar('Desfazer alterações', `Todas as alterações de "${A.info.nome}"${A.info.filhos ? ' e dos arquivos dentro dele' : ''} vão ser descartadas e ele volta ao original. O arquivo sai do patch no próximo SALVAR.`, [['nao', 'Cancelar', 'ghost'], ['sim', 'Desfazer alterações', 'primary']]);
      if (r !== 'sim') return;
      try { const x = await E.arquivoDesfazer(A.sel); aplicarResultado(x); toast('Alterações desfeitas.'); } catch (err) { toast(err.message, true); }
      return;
    }
    const f = e.target.closest('[data-abrir-vp]');
    if (f) { await revelar(f.dataset.abrirVp); selecionar(f.dataset.abrirVp); }
  });

  // atualiza a tela depois de salvar/desfazer
  function aplicarResultado(r) {
    if (r.estado) atualizarProjeto(r.estado);
    if (r.arquivo && r.arquivo.imagem) { window.E4T_VERSAO_IMAGENS = (window.E4T_VERSAO_IMAGENS || 0) + 1; if (window.Imagens) Imagens.atualizarPorcentagens(); }
    if (r.arquivo) A.info = r.arquivo;
    atualizarMarcas();
    renderVis();
  }
  async function atualizarMarcas() {
    try { const l = await E.arquivosListar(); A.editados = new Set(l.editados); renderArvore(); } catch {}
  }

  // ---------------- pacote ----------------
  function corpoPacote() {
    const f = A.info.filhos;
    return `<div class="vis-corpo"><p class="note">${f.length} arquivo(s) dentro deste pacote. Clique para abrir.</p>
      <div class="lista-pacote">${f.map(x => `<button class="item-pac" data-abrir-vp="${esc(x.vpath)}"><span class="ic">${iconeDe(x.nome)}</span><span class="nm">${esc(x.nome)}</span>${x.editado ? '<span class="marca"></span>' : ''}<span class="tam">${kb(x.tamanho)}</span></button>`).join('')}</div></div>`;
  }

  // ---------------- texto ----------------
  let filtroTexto = { busca: '', so: 'todas' };
  function corpoTexto() {
    const e = A.info.texto.entradas;
    const alt = e.filter(x => x.traducao != null).length;
    return `<div class="vis-corpo texto-corpo">
      <div class="txt-barra">
        <input type="search" id="txtBusca" placeholder="Procurar no texto…" value="${esc(filtroTexto.busca)}" aria-label="Procurar no texto">
        <div class="seg" id="txtSo"><button type="button" data-v="todas" aria-pressed="${filtroTexto.so === 'todas'}">Todas</button><button type="button" data-v="alteradas" aria-pressed="${filtroTexto.so === 'alteradas'}">Alteradas</button><button type="button" data-v="originais" aria-pressed="${filtroTexto.so === 'originais'}">Sem alteração</button></div>
        <span class="note" id="txtConta">${e.length} mensagens · ${alt} alterada(s)</span>
        <span class="spacer"></span>
        <span class="salvando" id="txtEstado" aria-live="polite"></span>
      </div>
      <div class="txt-lista" id="txtLista"></div>
      ${!A.info.patchavel ? '<p class="note">Este arquivo fica fora do LayeredFS: as alterações não podem ir para o patch.</p>' : ''}
    </div>`;
  }
  let limiteTexto = 200;
  function linhasTexto(manter) {
    if (!manter) limiteTexto = 200;
    const b = filtroTexto.busca.toLowerCase();
    const lista = A.info.texto.entradas.filter(x => {
      const atual = A.sujo.has(x.id) ? A.sujo.get(x.id) : x.traducao;
      if (filtroTexto.so === 'alteradas' && atual == null) return false;
      if (filtroTexto.so === 'originais' && atual != null) return false;
      return !b || x.id.toLowerCase().includes(b) || x.original.toLowerCase().includes(b) || (atual || '').toLowerCase().includes(b);
    });
    const linhas = (t) => Math.max(1, Math.min(12, String(t).split('\n').length));
    $('#txtLista').innerHTML = lista.length ? lista.slice(0, limiteTexto).map(x => {
      const atual = A.sujo.has(x.id) ? A.sujo.get(x.id) : (x.traducao ?? '');
      return `<div class="txt-linha${x.traducao != null ? ' alterada' : ''}${A.sujo.has(x.id) ? ' suja' : ''}" data-id="${esc(x.id)}">
        <div class="txt-id"><code>${esc(x.rotulo || x.id)}</code>${x.traducao != null ? `<span class="st st-${esc(x.status)}">${x.status === 'revisado' ? 'revisado' : 'traduzido'}</span>` : ''}</div>
        <div class="txt-orig">${destacar(x.original)}</div>
        <textarea class="txt-trad" rows="${Math.max(linhas(atual), linhas(x.original))}" spellcheck="true" lang="pt-BR" placeholder="${esc(x.original)}" ${A.info.patchavel ? '' : 'disabled'}>${esc(atual)}</textarea>
        <div class="txt-erro" hidden></div>${blocoPainel(x)}</div>`;
    }).join('') + (lista.length > limiteTexto ? `<button class="btn ghost" id="txtMais" style="margin:10px auto">Mostrar mais ${Math.min(200, lista.length - limiteTexto)} (faltam ${lista.length - limiteTexto})</button>` : '')
      : '<p class="note" style="padding:14px">Nenhuma mensagem com esse filtro.</p>';
    $('#txtLista').insertAdjacentHTML('beforeend', secaoOutros());
    const d = $('#txtLista .pn-outros'); if (d) d.addEventListener('toggle', () => { outrosAbertos = d.open; });
  }
  // ---- medidas do painel (layouts .bclyt): largura, altura, posição, fonte e quanto o texto ocupa ----
  const fmt = (n) => (Math.round(n * 100) / 100 || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  const numIn = (n) => String(Math.round(n * 100) / 100 || 0);
  const mapasMetrica = new WeakMap();
  const POSICOES_TEXTO = ['em cima, à esquerda', 'em cima, no meio', 'em cima, à direita', 'no meio, à esquerda', 'no meio', 'no meio, à direita', 'embaixo, à esquerda', 'embaixo, no meio', 'embaixo, à direita'];
  const ALINHAMENTOS = ['seguem a posição', 'à esquerda', 'centralizadas', 'à direita'];
  // medidas valendo agora: as mudadas à mão no lugar das originais
  const efetivo = (pn) => ({ ...pn, ...(pn.editado || {}) });
  // largura em pixels da linha mais longa do texto, com a fonte do painel (null se a fonte não foi achada)
  function larguraTexto(texto, pn) {
    pn = efetivo(pn);
    const m = A.info.texto.metricas && A.info.texto.metricas[pn.fonte];
    if (!m) return null;
    let mapa = mapasMetrica.get(m); if (!mapa) { mapa = new Map(m.avancos); mapasMetrica.set(m, mapa); }
    const avanco = (ch) => {
      const c = ch.codePointAt(0);
      if (mapa.has(c)) return mapa.get(c);
      const base = ch.normalize('NFD')[0];                 // letra acentuada que a fonte original não tem: a da letra base
      return base !== ch && mapa.has(base.codePointAt(0)) ? mapa.get(base.codePointAt(0)) : m.padrao;
    };
    const fx = pn.fonteX / m.largura;
    return Math.max(0, ...String(texto).split('\n').map(l => { const cs = [...l]; return cs.reduce((a, ch) => a + avanco(ch) * fx, 0) + Math.max(0, cs.length - 1) * pn.espacoLetras; }));
  }
  function infoTextoPainel(x, pn, texto) {
    if (!texto) return '<span class="pn-txt"></span>';
    const w = larguraTexto(texto, pn), larg = efetivo(pn).largura;
    if (w == null) return '<span class="pn-txt note">Fonte do painel não encontrada: a largura do texto não pode ser medida.</span>';
    const passa = w > larg + 0.05;
    return `<span class="pn-txt${passa ? ' passa' : ''}">${texto === x.original ? 'Original' : 'Tradução'}: <b>${fmt(w)} px</b>${passa ? ` — passa da largura do painel (${fmt(larg)})` : ''}</span>`;
  }
  function blocoPainel(x) {
    const pn = A.info.texto.paineis && A.info.texto.paineis[x.id];
    if (!pn) return '';
    const ed = pn.editado || {}, campos = new Set(A.info.texto.campos || []), pode = A.info.patchavel && campos.size;
    const val = (c) => (ed[c] != null ? ed[c] : pn[c]);
    // campo editável (ou só o valor, se o módulo não deixa mudar)
    const campo = (c, rot, dica = '') => campos.has(c)
      ? `<label class="pn-campo${ed[c] != null ? ' mudado' : ''}" title="${dica ? esc(dica) + ' · ' : ''}Original: ${fmt(pn[c])}">${rot} <input type="number" step="0.01" data-campo="${c}" value="${numIn(val(c))}" ${pode ? '' : 'disabled'}></label>`
      : `<span class="pn-v">${rot} ${fmt(pn[c])}</span>`;
    // lista de opções (posição do texto no painel, alinhamento das linhas)
    const lista = (c, rot, nomes) => {
      const n = (v) => `${nomes[v] || v} (${v})`;
      return campos.has(c)
        ? `<label class="pn-campo${ed[c] != null ? ' mudado' : ''}" title="Original: ${esc(n(pn[c]))}">${rot} <select data-campo="${c}" ${pode ? '' : 'disabled'}>${nomes.map((_, v) => `<option value="${v}" ${v === val(c) ? 'selected' : ''}>${esc(n(v))}</option>`).join('')}</select></label>`
        : `<span class="pn-v">${rot} ${esc(n(pn[c]))}</span>`;
    };
    const tx = pn.telaX + (val('x') - pn.x), ty = pn.telaY + (val('y') - pn.y);
    const atual = A.sujo.has(x.id) ? A.sujo.get(x.id) : x.traducao;
    return `<div class="txt-painel" data-pn="${esc(x.id)}">
      <div class="pn-grupo">${campo('largura', 'Largura')}${campo('altura', 'Altura')}</div>
      <div class="pn-grupo">${campo('x', 'X')}${campo('y', 'Y')}
      <span class="pn-v note" title="Somando os painéis de cima. Centro da tela = 0, 0; Y para cima. Tela do layout: ${fmt(A.info.texto.tela.largura)} × ${fmt(A.info.texto.tela.altura)}.">na tela: ${fmt(tx)}, ${fmt(ty)}</span></div>
      <div class="pn-grupo">${campo('fonteX', 'Fonte', 'Largura da letra')}${campo('fonteY', '×', 'Altura da letra')}</div>
      <div class="pn-grupo">${campo('espacoLetras', 'Espaço entre letras')}${campo('espacoLinhas', 'entre linhas')}</div>
      <div class="pn-grupo">${lista('posicao', 'Texto no painel', POSICOES_TEXTO)}${lista('alinhamento', 'Linhas', ALINHAMENTOS)}</div>
      ${!pn.visivel ? '<span class="pn-v note">oculto no layout</span>' : ''}
      ${infoTextoPainel(x, pn, atual || x.original)}
      ${pn.editado ? `<button type="button" class="btn ghost peq" data-pn-orig ${pode ? '' : 'disabled'}>Voltar ao original</button>` : ''}
    </div>`;
  }
  // ---- imagens e outros painéis do layout (pic1, pan1, wnd1…): largura, altura e posição ----
  const TIPOS_PAINEL = { pic1: 'imagem', pan1: 'grupo', wnd1: 'janela', bnd1: 'área de toque', prt1: 'parte de outro layout' };
  let outrosAbertos = false;
  function blocoOutro(id) {
    const pn = A.info.texto.paineis && A.info.texto.paineis[id];
    if (!pn) return '';
    const ed = pn.editado || {}, campos = new Set(A.info.texto.camposOutros || []), pode = A.info.patchavel && campos.size;
    const val = (c) => (ed[c] != null ? ed[c] : pn[c]);
    const campo = (c, rot) => campos.has(c)
      ? `<label class="pn-campo${ed[c] != null ? ' mudado' : ''}" title="Original: ${fmt(pn[c])}">${rot} <input type="number" step="0.01" data-campo="${c}" value="${numIn(val(c))}" ${pode ? '' : 'disabled'}></label>`
      : `<span class="pn-v">${rot} ${fmt(pn[c])}</span>`;
    const tx = pn.telaX + (val('x') - pn.x), ty = pn.telaY + (val('y') - pn.y);
    return `<div class="txt-painel" data-pn="${esc(id)}">
      <div class="pn-grupo">${campo('largura', 'Largura')}${campo('altura', 'Altura')}</div>
      <div class="pn-grupo">${campo('x', 'X')}${campo('y', 'Y')}
      <span class="pn-v note" title="Somando os painéis de cima. Centro da tela = 0, 0; Y para cima.">na tela: ${fmt(tx)}, ${fmt(ty)}</span></div>
      ${!pn.visivel ? '<span class="pn-v note">oculto no layout</span>' : ''}
      ${pn.editado ? `<button type="button" class="btn ghost peq" data-pn-orig ${pode ? '' : 'disabled'}>Voltar ao original</button>` : ''}
    </div>`;
  }
  function filtrarOutros() {
    const P = A.info.texto.paineis || {}, b = filtroTexto.busca.toLowerCase();
    return Object.entries(P).filter(([id, p]) => id.startsWith('@')
      && (!b || p.nome.toLowerCase().includes(b) || (p.textura || '').toLowerCase().includes(b) || (p.pai || '').toLowerCase().includes(b))
      && (filtroTexto.so !== 'alteradas' || p.editado) && (filtroTexto.so !== 'originais' || !p.editado));
  }
  const tituloOutros = (outros) => { const m = outros.filter(([, p]) => p.editado).length; return `Imagens e outros painéis do layout (${outros.length}${m ? ` · ${m} mudado(s)` : ''})`; };
  function secaoOutros() {
    const outros = filtrarOutros();
    if (!outros.length) return '';
    const b = filtroTexto.busca;
    return `<details class="pn-outros" ${outrosAbertos || b || filtroTexto.so === 'alteradas' ? 'open' : ''}>
      <summary>${esc(tituloOutros(outros))}</summary>
      <p class="note">Painéis sem texto: imagens, grupos, janelas. A largura, a altura e a posição podem ser mudadas; a busca acima também procura pelo nome da imagem (ex.: auto_mk).</p>
      ${outros.map(([id, p]) => `<div class="txt-linha pn-linha${p.editado ? ' alterada' : ''}" data-pn-linha="${esc(id)}">
        <div class="txt-id"><code>${esc(p.nome)}</code><span class="note">${esc(TIPOS_PAINEL[p.tipo] || p.tipo)}</span></div>
        <div class="txt-orig">${p.textura ? `Imagem <b>${esc(p.textura)}</b>` : esc(TIPOS_PAINEL[p.tipo] || p.tipo)}${p.pai ? ` · dentro de <code>${esc(p.pai)}</code>` : ''}</div>
        ${blocoOutro(id)}</div>`).join('')}
    </details>`;
  }
  function atualizarPainel(id) {
    if (String(id).startsWith('@')) {
      const l = $(`#txtLista .pn-linha[data-pn-linha="${CSS.escape(id)}"]`); if (!l) return;
      l.classList.toggle('alterada', !!(A.info.texto.paineis[id] || {}).editado);
      const v = l.querySelector('.txt-painel'); if (v) v.outerHTML = blocoOutro(id);
      const s = $('#txtLista .pn-outros > summary'); if (s) s.textContent = tituloOutros(filtrarOutros());
      return;
    }
    const l = $(`#txtLista .txt-linha[data-id="${CSS.escape(id)}"]`); if (!l) return;
    const velho = l.querySelector('.txt-painel'), x = A.info.texto.entradas.find(y => y.id === id);
    if (!velho || !x) return;
    velho.outerHTML = blocoPainel(x);
  }
  async function salvarPainel(id, valores) {
    const vp = A.sel;
    try {
      const r = await E.painelSalvar(vp, id, valores);
      if (r.estado) atualizarProjeto(r.estado);
      if (A.sel !== vp) return;
      if (r.arquivo && r.arquivo.texto) { A.info.texto.paineis = r.arquivo.texto.paineis; A.info.editado = r.arquivo.editado; }
      atualizarPainel(id); atualizarMarcas();
      window.E4T_VERSAO_TEXTOS = (window.E4T_VERSAO_TEXTOS || 0) + 1;
      atualizarBotoesTexto('salvo');
    } catch (e) { toast(e.message, true); atualizarPainel(id); }
  }

  const destacar = (s) => esc(s).replace(/\{\/?[^{}]*\}/g, (m) => `<span class="cod">${m}</span>`).replace(/\n/g, '<span class="quebra">↵</span>\n');
  const ajustarAltura = (t) => { t.rows = Math.max(1, Math.min(12, t.value.split('\n').length)); };
  function atualizarBotoesTexto(estado) {
    const el = $('#txtEstado'); if (!el) return;
    const comErro = [...A.sujo.keys()].length;
    el.className = 'salvando' + (estado === 'erro' ? ' erro' : '');
    el.textContent = estado === 'salvando' ? 'Salvando…' : estado === 'erro' ? `${comErro} mensagem(ns) com erro não foram salvas` : estado === 'salvo' ? 'Salvo no projeto ✓' : '';
  }
  let timerTexto = null;
  const agendarTexto = () => { clearTimeout(timerTexto); timerTexto = setTimeout(() => { timerTexto = null; salvarTexto(); }, 600); };
  function ligarTexto() {
    linhasTexto();
    $('#txtLista').addEventListener('click', (e) => { if (e.target.closest('#txtMais')) { limiteTexto += 200; linhasTexto(true); } });
    $('#txtLista').addEventListener('input', (e) => {
      const t = e.target.closest('textarea'); if (!t) return;
      const l = t.closest('.txt-linha'), id = l.dataset.id;
      const x = A.info.texto.entradas.find(y => y.id === id);
      const salvo = x.traducao ?? '';
      if (t.value === salvo) A.sujo.delete(id); else A.sujo.set(id, t.value);
      l.classList.toggle('suja', A.sujo.has(id));
      const d = l.querySelector('.txt-erro'); d.hidden = true;
      ajustarAltura(t); agendarTexto();
      const pn = l.querySelector('.txt-painel .pn-txt');
      const P = A.info.texto.paineis && A.info.texto.paineis[id];
      if (pn && P) pn.outerHTML = infoTextoPainel(x, P, t.value || x.original);
    });
    $('#txtLista').addEventListener('change', (e) => {
      const i = e.target.closest('.txt-painel input[data-campo], .txt-painel select[data-campo]'); if (!i) return;
      const id = i.closest('.txt-painel').dataset.pn;
      salvarPainel(id, { [i.dataset.campo]: i.value === '' ? null : Number(i.value) });
    });
    $('#txtLista').addEventListener('click', (e) => {
      const b = e.target.closest('[data-pn-orig]'); if (!b) return;
      salvarPainel(b.closest('.txt-painel').dataset.pn, null);
    });
    let tb; $('#txtBusca').addEventListener('input', (e) => { clearTimeout(tb); tb = setTimeout(() => { filtroTexto.busca = e.target.value; linhasTexto(); }, 150); });
    $('#txtSo').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; filtroTexto.so = b.dataset.v; $$('#txtSo button').forEach(x => x.setAttribute('aria-pressed', x === b)); linhasTexto(); });
    atualizarBotoesTexto();
  }
  async function salvarTexto() {
    clearTimeout(timerTexto); timerTexto = null;
    if (!A.sujo.size) return true;
    const vp = A.sel, enviados = new Map(A.sujo);
    const alteracoes = {};
    for (const [id, t] of enviados) alteracoes[id] = t === '' ? null : t;      // vazio = volta ao original
    atualizarBotoesTexto('salvando');
    try {
      const r = await E.textoSalvar(vp, alteracoes);
      const comErro = new Map(r.erros.map(x => [x.id, x.erro]));
      for (const [id, t] of enviados) if (!comErro.has(id) && A.sujo.get(id) === t) A.sujo.delete(id);
      if (r.estado) atualizarProjeto(r.estado);
      window.E4T_VERSAO_TEXTOS = (window.E4T_VERSAO_TEXTOS || 0) + 1;
      if (A.sel !== vp) return !comErro.size;
      // atualiza o que foi salvo sem redesenhar a lista (para não atrapalhar quem está digitando)
      A.info.texto = r.arquivo.texto;
      for (const x of A.info.texto.entradas) {
        const l = $(`#txtLista .txt-linha[data-id="${CSS.escape(x.id)}"]`); if (!l) continue;
        l.classList.toggle('alterada', x.traducao != null); l.classList.toggle('suja', A.sujo.has(x.id));
        const st = l.querySelector('.st'); const idEl = l.querySelector('.txt-id');
        if (x.traducao != null && !st) idEl.insertAdjacentHTML('beforeend', `<span class="st st-${esc(x.status)}">${x.status === 'revisado' ? 'revisado' : 'traduzido'}</span>`);
        else if (x.traducao == null && st) st.remove();
        if (comErro.has(x.id)) { const d = l.querySelector('.txt-erro'); d.textContent = comErro.get(x.id); d.hidden = false; }
      }
      atualizarMarcas();
      const conta = A.info.texto.entradas.filter(x => x.traducao != null).length;
      $('#txtConta').textContent = `${A.info.texto.entradas.length} mensagens · ${conta} alterada(s)`;
      atualizarBotoesTexto(comErro.size ? 'erro' : 'salvo');
      return !comErro.size;
    } catch (e) { toast(e.message, true); atualizarBotoesTexto(); return false; }
  }

  // ---------------- imagem ----------------
  function corpoImagem() {
    const ts = A.info.imagem.texturas;
    const varias = ts.length > 1;
    return `<div class="vis-corpo img-corpo">
      ${varias ? `<div class="tex-lista" id="texLista">${ts.map(t => `<button class="tex-item${t.i === A.texturaSel ? ' sel' : ''}" data-i="${t.i}" title="${esc(t.nome)}">
        <span class="tex-mini xadrez"><img data-mini="${t.i}" alt=""></span><span class="nm">${esc(t.nome)}</span>${t.editada ? '<span class="marca"></span>' : ''}<span class="tam">${t.W}×${t.H}</span></button>`).join('')}</div>` : ''}
      <div class="tex-det" id="texDet"></div>
    </div>`;
  }
  async function ligarImagem() {
    renderTextura();
    const lista = $('#texLista');
    if (lista) {
      lista.addEventListener('click', async (e) => {
        const b = e.target.closest('.tex-item'); if (!b) return;
        A.texturaSel = +b.dataset.i; A.avisosImg = null;
        $$('#texLista .tex-item').forEach(x => x.classList.toggle('sel', x === b));
        renderTextura();
      });
      // miniaturas (aos poucos)
      const vp = A.sel;
      for (const img of $$('#texLista img[data-mini]')) {
        if (A.sel !== vp) return;
        const t = A.info.imagem.texturas.find(x => x.i === +img.dataset.mini);
        if (t.problema) continue;
        try { img.src = await E.imagemPng(vp, t.i, t.editada ? 'editada' : 'original'); } catch {}
      }
    }
  }
  let zoom = 'auto';
  async function renderTextura() {
    const t = A.info.imagem.texturas.find(x => x.i === A.texturaSel) || A.info.imagem.texturas[0];
    if (!t) { $('#texDet').innerHTML = '<p class="note">Nenhuma textura neste arquivo.</p>'; return; }
    A.texturaSel = t.i;
    const det = $('#texDet');
    const pend = null;
    const avisos = A.avisosImg && A.avisosImg.i === t.i ? A.avisosImg.avisos : [];
    if (t.problema) { det.innerHTML = `<div class="tex-info"><b>${esc(t.nome)}</b> <span class="note">${t.W || '?'}×${t.H || '?'} · ${esc(t.formato || '')}</span></div><div class="erros"><div>Esta textura não pode ser editada: ${esc(t.problema)}.</div></div>`; return; }
    const pode = A.info.patchavel;
    det.innerHTML = `
      <div class="tex-info"><b>${esc(t.nome)}</b><span class="note">${t.W}×${t.H} · ${esc(t.formato)}${t.descricaoFormato ? ' — ' + esc(t.descricaoFormato) : ''}</span>${t.detalhe ? `<span class="note">${esc(t.detalhe)}</span>` : ''}
        <span class="spacer"></span>
        <div class="seg" id="texZoom">${['auto', '1', '2', '4'].map(z => `<button type="button" data-z="${z}" aria-pressed="${zoom === z}">${z === 'auto' ? 'Ajustar' : z + '×'}</button>`).join('')}</div></div>
      <div class="tex-paineis${pend || t.editada ? ' tres' : ''}">
        <figure><figcaption>Original</figcaption><div class="tex-quadro xadrez"><img id="imgOrig" alt="Textura original"></div>
          <div class="tex-botoes"><button class="btn peq" data-acao="exp-orig">Exportar original</button></div></figure>
        <figure class="soltar" id="soltarImg"><figcaption>${pend ? 'Nova (não salva)' : 'Editada'}</figcaption>
          <div class="tex-quadro xadrez">${pend || t.editada ? '<img id="imgEdit" alt="Textura editada">' : `<div class="tex-vazia">${pode ? 'Importe o PNG editado<br><span class="note">ou arraste o arquivo para cá</span>' : 'Fora do LayeredFS: só visualização'}</div>`}</div>
          <div class="tex-botoes">
            ${pode ? '<button class="btn peq" data-acao="importar">Importar editada…</button>' : ''}
            ${pend ? '<button class="btn peq ghost" data-acao="descartar">Descartar</button><button class="btn peq primary" data-acao="salvar">Salvar no projeto</button>' : ''}
            ${!pend && t.editada ? '<button class="btn peq" data-acao="exp-edit">Exportar editada</button><button class="btn peq perigo" data-acao="desfazer">Desfazer</button>' : ''}
          </div></figure>
        ${pend || t.editada ? `<figure><figcaption>No jogo <span class="note">(depois do formato ${esc(t.formato)})</span></figcaption><div class="tex-quadro xadrez"><img id="imgJogo" alt="Como fica no jogo"></div></figure>` : ''}
      </div>
      ${avisos.length ? `<div class="avisos-img">${avisos.map(a => `<div class="aviso">${esc(a)}</div>`).join('')}</div>` : ''}`;
    aplicarZoom(t);
    const vp = A.sel;
    try {
      $('#imgOrig').src = await E.imagemPng(vp, t.i, 'original');
      if (pend) { $('#imgEdit').src = 'data:image/png;base64,' + pend.png; $('#imgJogo').src = pend.jogo; }
      else if (t.editada) { $('#imgEdit').src = await E.imagemPng(vp, t.i, 'editada'); $('#imgJogo').src = await E.imagemPng(vp, t.i, 'jogo'); }
    } catch (e) { toast(e.message, true); }
  }
  function aplicarZoom(t) {
    const quadros = $$('#texDet .tex-quadro');
    const cols = quadros.length || 1;
    const larguraDisp = Math.max(120, ($('#texDet').clientWidth - 24 * cols) / cols);
    let z = zoom === 'auto' ? Math.max(1, Math.min(8, Math.floor(larguraDisp / t.W), Math.floor(420 / t.H))) : +zoom;
    if (zoom === 'auto' && t.W > larguraDisp) z = larguraDisp / t.W;
    for (const img of $$('#texDet .tex-quadro img')) { img.style.width = Math.round(t.W * z) + 'px'; img.style.height = Math.round(t.H * z) + 'px'; }
  }
  visEl.addEventListener('click', async (e) => {
    const zb = e.target.closest('#texZoom button');
    if (zb) { zoom = zb.dataset.z; $$('#texZoom button').forEach(x => x.setAttribute('aria-pressed', x === zb)); aplicarZoom(A.info.imagem.texturas.find(x => x.i === A.texturaSel)); return; }
    const b = e.target.closest('#texDet [data-acao]'); if (!b) return;
    const t = A.info.imagem.texturas.find(x => x.i === A.texturaSel);
    const nomeBase = (A.info.imagem.texturas.length > 1 ? t.nome : A.info.nome.replace(/\.[^.]+$/, ''));
    try {
      switch (b.dataset.acao) {
        case 'exp-orig': if (await E.imagemExportar(A.sel, t.i, 'original', nomeBase)) toast('Imagem exportada.'); break;
        case 'exp-edit': if (await E.imagemExportar(A.sel, t.i, 'editada', nomeBase)) toast('Imagem exportada.'); break;
        case 'importar': await escolherImagem(t); break;
        case 'desfazer': aplicarResultado(await E.imagemDesfazer(A.sel, t.i)); toast('Imagem voltou à original.'); break;
      }
    } catch (err) { toast(err.message, true); }
  });
  // importar = conferir e já salvar no projeto (os avisos aparecem embaixo das imagens)
  async function escolherImagem(t, caminho) {
    try {
      const r = await E.imagemEscolher(A.sel, t.i, caminho);
      if (!r) return;
      const s2 = await E.imagemSalvar(A.sel, t.i, r.png);
      A.avisosImg = { i: t.i, avisos: s2.avisos || [] };
      aplicarResultado(s2);
      toast(s2.igual ? 'A imagem é igual à original: nada foi alterado.' : 'Imagem salva no projeto.');
    } catch (e) { mostrarResultado('Não deu para usar esta imagem', e.message, []); }
  }
  // arrastar um PNG para o quadro "Editada"
  visEl.addEventListener('dragover', (e) => { if (e.target.closest('#soltarImg') && A.info && A.info.patchavel) { e.preventDefault(); e.stopPropagation(); e.target.closest('#soltarImg').classList.add('sobre'); } });
  visEl.addEventListener('dragleave', (e) => { const s = e.target.closest('#soltarImg'); if (s) s.classList.remove('sobre'); });
  visEl.addEventListener('drop', (e) => {
    const s = e.target.closest('#soltarImg'); if (!s || !A.info || !A.info.patchavel) return;
    e.preventDefault(); e.stopPropagation(); s.classList.remove('sobre');
    const f = e.dataTransfer.files[0]; const c = f && E.caminhoDoArquivo(f);
    if (c) escolherImagem(A.info.imagem.texturas.find(x => x.i === A.texturaSel), c);
  });
  window.addEventListener('resize', () => { if (A.info && A.info.imagem && A.modo === 'visual' && $('#texDet')) aplicarZoom(A.info.imagem.texturas.find(x => x.i === A.texturaSel)); });

  // ---------------- alterações não salvas ----------------
  // O salvamento é automático; aqui só se garante que o que foi digitado agora já foi gravado.
  // ---------------- áudio ----------------
  function ligarAudio() {
    const i = A.info, vp = i.vpath;
    // o comparador é criado uma vez e só muda de lugar
    if (!A.cmp) { A.cmpEl = document.createElement('section'); A.cmpEl.className = 't-caixa'; A.cmp = Som.comparador(A.cmpEl, { aoMudar: (dub) => A.aoMudarAudio && A.aoMudarAudio(dub) }); }
    $('#arqCmpLugar').replaceWith(A.cmpEl);
    A.aoMudarAudio = (dub) => {
      window.E4T_VERSAO_AUDIOS = (window.E4T_VERSAO_AUDIOS || 0) + 1;
      if (window.Imagens) Imagens.atualizarPorcentagens();
      if (A.sel !== vp) return;
      i.audio.dub = dub;
      const alterado = !!dub;
      if (alterado !== i.editado) { i.editado = alterado; const c = visEl.querySelector('.vis-cab'); if (c) { const n = document.createElement('div'); n.innerHTML = cabecalho(); c.replaceWith(n.firstElementChild); } }
      atualizarMarcas();
    };
    A.cmp.mostrar({ vpaths: [vp], nome: i.nome.replace(/\.[^.]+$/, ''), info: { ...i.audio, patchavel: i.patchavel } });
  }

  async function podeSair() {
    if (A.cmp) await A.cmp.salvarPendente();
    if (!A.sujo.size) return true;
    if (await salvarTexto()) return true;
    const r = await perguntar('Mensagens com erro', `${A.sujo.size} mensagem(ns) de "${A.info.nome}" têm erro (ex.: código inválido) e não foram salvas.`,
      [['cancelar', 'Voltar e corrigir', 'primary'], ['descartar', 'Descartar essas mensagens', '']]);
    if (r === 'descartar') { A.sujo.clear(); return true; }
    return false;
  }
  async function salvarPendente() { return podeSair(); }

  // ======================= hexadecimal =======================
  const Hex = (() => {
    const LINHA = 20, BLOCO = 16384;
    let wrap, vp, total = 0, aberto = true, cache = new Map(), pedidos = new Map(), info;
    function montar(el, i) {
      wrap = el; vp = i.vpath; info = i; aberto = true; cache = new Map(); pedidos = new Map();
      const temEnv = i.envelopes && i.envelopes.length;
      total = temEnv ? i.tamanhoAberto : i.tamanho;
      wrap.innerHTML = `<div class="hex-barra">
          <label class="note">Ir para <input type="text" id="hexIr" placeholder="0x0000" spellcheck="false"></label>
          ${temEnv ? `<div class="seg" id="hexAberto"><button type="button" data-v="1" aria-pressed="true">Descomprimido</button><button type="button" data-v="0" aria-pressed="false">Como está no disco</button></div>` : ''}
          <span class="note" id="hexTotal"></span></div>
        <div class="hex-cab"><span>Posição</span><span>00 01 02 03 04 05 06 07  08 09 0A 0B 0C 0D 0E 0F</span><span>Texto</span></div>
        <div class="hex-rolo" id="hexRolo" tabindex="0"><div class="hex-alto" id="hexAlto"><div class="hex-linhas" id="hexLinhas"></div></div></div>`;
      $('#hexRolo').addEventListener('scroll', desenhar);
      $('#hexIr').addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        const v = e.target.value.trim(); const n = /^0x/i.test(v) ? parseInt(v, 16) : /[a-f]/i.test(v) ? parseInt(v, 16) : parseInt(v, 10);
        if (Number.isFinite(n) && n >= 0) $('#hexRolo').scrollTop = Math.floor(Math.min(n, total - 1) / 16) * LINHA;
      });
      const ha = $('#hexAberto');
      if (ha) ha.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; aberto = b.dataset.v === '1'; total = aberto ? i.tamanhoAberto : i.tamanho; cache = new Map(); pedidos = new Map(); $$('#hexAberto button').forEach(x => x.setAttribute('aria-pressed', x === b)); ajustar(); });
      ajustar();
    }
    function ajustar() {
      $('#hexAlto').style.height = Math.max(1, Math.ceil(total / 16)) * LINHA + 'px';
      $('#hexTotal').textContent = `${total.toLocaleString('pt-BR')} bytes`;
      desenhar();
    }
    async function bloco(k) {
      if (cache.has(k)) return cache.get(k);
      if (!pedidos.has(k)) pedidos.set(k, E.arquivoBytes(vp, k * BLOCO, BLOCO, aberto).then(r => { const d = new Uint8Array(r.dados); cache.set(k, d); return d; }));
      return pedidos.get(k);
    }
    const h2 = (n) => n.toString(16).toUpperCase().padStart(2, '0');
    async function desenhar() {
      const rolo = $('#hexRolo'); if (!rolo) return;
      const primeira = Math.floor(rolo.scrollTop / LINHA), qtd = Math.ceil(rolo.clientHeight / LINHA) + 2;
      const ini = primeira * 16, fim = Math.min(total, (primeira + qtd) * 16);
      const blocos = []; for (let k = Math.floor(ini / BLOCO); k <= Math.floor(Math.max(ini, fim - 1) / BLOCO); k++) blocos.push(k);
      const meu = vp;
      let dados;
      try { dados = await Promise.all(blocos.map(bloco)); } catch (e) { $('#hexLinhas').innerHTML = `<div class="erros"><div>${esc(e.message)}</div></div>`; return; }
      if (meu !== vp || !$('#hexLinhas')) return;
      const byte = (o) => { const k = Math.floor(o / BLOCO); const d = dados[blocos.indexOf(k)]; return d ? d[o - k * BLOCO] : undefined; };
      const linhas = [];
      for (let l = primeira; l < primeira + qtd && l * 16 < total; l++) {
        let hx = '', tx = '';
        for (let c = 0; c < 16; c++) {
          const o = l * 16 + c;
          if (o >= total) { hx += '   '; continue; }
          const v = byte(o);
          hx += (v === undefined ? '··' : h2(v)) + (c === 7 ? '  ' : ' ');
          tx += v === undefined ? ' ' : v >= 32 && v < 127 ? String.fromCharCode(v) : '·';
        }
        linhas.push(`<div class="hex-l"><span class="hex-o">${(l * 16).toString(16).toUpperCase().padStart(8, '0')}</span><span class="hex-b">${hx}</span><span class="hex-t">${esc(tx)}</span></div>`);
      }
      const el = $('#hexLinhas');
      el.style.transform = `translateY(${primeira * LINHA}px)`;
      el.innerHTML = linhas.join('');
    }
    return { montar };
  })();

  // ======================= ciclo =======================
  async function iniciar() {
    A.lista = []; A.filhos = new Map(); A.sel = null; A.info = null; A.sujo.clear(); A.avisosImg = null;
    A.abertas = new Set(['romfs']);
    $('#arqBusca').value = ''; $('#arqSoAlterados').checked = false;
    visEl.innerHTML = vazio();
    arvoreEl.innerHTML = '<div class="note" style="padding:12px">Lendo os arquivos do jogo…</div>';
    try {
      const l = await E.arquivosListar();
      A.lista = l.arquivos; A.conteineres = l.extensoesConteiner; A.editados = new Set(l.editados);
      montarEstrutura(); renderArvore();
      A.carregado = true;
    } catch (e) { arvoreEl.innerHTML = `<div class="erros" style="padding:10px"><div>${esc(e.message)}</div></div>`; }
  }
  // ao voltar para a aba: se outra aba mudou textos, relê o arquivo aberto
  let versaoVista = '0|0|0';
  function aoMostrar() {
    const v = (window.E4T_VERSAO_TEXTOS || 0) + '|' + (window.E4T_VERSAO_AUDIOS || 0) + '|' + (window.E4T_VERSAO_IMAGENS || 0);
    if (v !== versaoVista) { versaoVista = v; if (A.sel && !A.sujo.size) selecionar(A.sel, { forcar: true }); atualizarMarcas(); }
  }
  function limpar() { if (A.cmp) A.cmp.parar(); A.sujo.clear(); A.avisosImg = null; A.sel = null; A.info = null; arvoreEl.innerHTML = ''; visEl.innerHTML = ''; }

  window.Arquivos = { iniciar, limpar, podeSair, salvarPendente, atualizarMarcas, selecionar, revelar, aoMostrar, _estado: A };
})();
