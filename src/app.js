// Interface do Estúdio E4T 3DS (etapa 1): Tela Inicial, criar/abrir projeto, pastas que mudaram de
// lugar e Configurações do Programa. Todo acesso ao disco passa por window.estudio (preload.js).
'use strict';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const E = window.estudio;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function toast(msg, erro = false) {
  const t = $('#toast'); t.textContent = msg; t.classList.toggle('erro', !!erro); t.hidden = false;
  clearTimeout(toast.h); toast.h = setTimeout(() => { t.hidden = true; }, erro ? 6000 : 2800);
}
window.addEventListener('error', (e) => { E.log('Erro na interface: ' + (e.error && e.error.stack || e.message)).catch(() => {}); });
window.addEventListener('unhandledrejection', (e) => { E.log('Erro na interface (promessa): ' + (e.reason && e.reason.stack || e.reason)).catch(() => {}); });

const ICONE_VAZIO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3.2" y="2.5" width="17.6" height="8.6" rx="1.6"/><rect x="5.6" y="13" width="12.8" height="8.5" rx="1.6"/></svg>';
const iconeJogo = (url) => `<span class="icone-jogo">${url ? `<img src="${esc(url)}" alt="">` : ICONE_VAZIO}</span>`;

function quando(iso) {
  if (!iso) return '';
  const d = new Date(iso), hoje = new Date();
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === hoje.toDateString()) return 'hoje às ' + hora;
  const ontem = new Date(hoje); ontem.setDate(hoje.getDate() - 1);
  if (d.toDateString() === ontem.toDateString()) return 'ontem às ' + hora;
  return d.toLocaleDateString('pt-BR') + ' ' + hora;
}

// ==================== tema e cor principal ====================
const CORES = [
  ['#C93A33', 'Vermelho (padrão)'], ['#B8325F', 'Rosa'], ['#D9711C', 'Laranja'], ['#2F8A4E', 'Verde'],
  ['#1F8A8A', 'Azul-petróleo'], ['#2D6CDF', 'Azul'], ['#7A4FD0', 'Roxo'], ['#5B6170', 'Grafite'],
];
const COR_PADRAO = '#C93A33';
let CFG = { cor: COR_PADRAO, tema: 'auto' };
const escuroSistema = window.matchMedia('(prefers-color-scheme: dark)');

function rgb(hex) { const n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function luminancia([r, g, b]) { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); }
// texto sobre a cor: branco ou quase preto, o que der mais contraste
const tinta = (c) => { const L = luminancia(c); return (1.05) / (L + 0.05) >= (L + 0.05) / 0.06 ? '#FFFFFF' : '#151515'; };

function aplicarAparencia() {
  const root = document.documentElement;
  const tema = CFG.tema === 'auto' ? (escuroSistema.matches ? 'escuro' : 'claro') : CFG.tema;
  root.dataset.theme = tema;
  const c = rgb(CFG.cor);
  const claroNoEscuro = c.map(v => Math.round(v * 0.76 + 255 * 0.24));
  root.style.setProperty('--cor', CFG.cor);
  root.style.setProperty('--accent-ink-claro', tinta(c));
  root.style.setProperty('--accent-ink-escuro', tinta(claroNoEscuro));
}
escuroSistema.addEventListener('change', aplicarAparencia);

async function mudarConfig(parcial) {
  try { CFG = await E.mudarConfig(parcial); aplicarAparencia(); renderConfig(); }
  catch (e) { toast(e.message, true); }
}

$('#temaBtn').onclick = () => {
  const atual = document.documentElement.dataset.theme;
  mudarConfig({ tema: atual === 'escuro' ? 'claro' : 'escuro' });
};

// ==================== Configurações do Programa ====================
function renderConfig() {
  $('#swatches').innerHTML = CORES.map(([c, nome]) => `<button type="button" class="swatch" style="background:${c}" data-c="${c}" title="${esc(nome)}" aria-label="${esc(nome)}" aria-pressed="${c === CFG.cor}"></button>`).join('');
  $('#corInput').value = CFG.cor.toLowerCase();
  if (document.activeElement !== $('#corHex')) $('#corHex').value = CFG.cor;
  $$('#temaSeg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === CFG.tema));
}
$('#cfgBtn').onclick = () => { renderConfig(); $('#dlgConfig').showModal(); };
$('#cfgOk').onclick = () => $('#dlgConfig').close();
$('#swatches').onclick = (e) => { const b = e.target.closest('.swatch'); if (b) mudarConfig({ cor: b.dataset.c }); };
$('#corInput').oninput = (e) => { CFG.cor = e.target.value.toUpperCase(); aplicarAparencia(); $('#corHex').value = CFG.cor; };
$('#corInput').onchange = (e) => mudarConfig({ cor: e.target.value });
$('#corHex').oninput = (e) => { let v = e.target.value.trim(); if (!v.startsWith('#')) v = '#' + v; if (/^#[0-9a-f]{6}$/i.test(v)) mudarConfig({ cor: v }); };
$('#corPadrao').onclick = () => mudarConfig({ cor: COR_PADRAO });
$('#temaSeg').onclick = (e) => { const b = e.target.closest('button'); if (b) mudarConfig({ tema: b.dataset.v }); };

// ==================== Tela Inicial ====================
async function carregarInicio() {
  try {
    const p = await E.programa();
    $('#versao').textContent = 'versão ' + p.versao;
    $('#cfgVersao').textContent = 'Estúdio E4T 3DS ' + p.versao;
    const cartoes = p.plugins.map(x => `<div class="plugin">
        <div class="t"><b>${esc(x.nome)}</b><span class="ver">v${esc(x.versao)}</span></div>
        <span class="ids">${x.titleIds.map(esc).join(' · ')}</span>
        ${x.descricao ? `<span class="note">${esc(x.descricao)}</span>` : ''}
        ${x.recursos.length ? `<div class="rs">${x.recursos.map(r => `<span>${esc(r)}</span>`).join('')}</div>` : ''}
      </div>`);
    const erros = p.erros.map(x => `<div class="plugin erro"><div class="t"><b>${esc(x.arquivo)}</b></div><span class="ids">Não carregou: ${esc(x.erro)}</span></div>`);
    $('#plugins').innerHTML = cartoes.concat(erros).join('') || '<div class="vazio-box">Nenhum plugin instalado ainda.<br>Os plugins ficam na pasta <code>plugins</code> do programa.</div>';
  } catch (e) { $('#plugins').innerHTML = `<div class="plugin erro"><span class="ids">${esc(e.message)}</span></div>`; }
  await carregarRecentes();
}

async function carregarRecentes() {
  let lista = [];
  try { lista = await E.recentes(); } catch (e) { toast(e.message, true); }
  $('#recNota').textContent = lista.length ? `${lista.length} de 10` : '';
  $('#recentes').innerHTML = lista.length ? lista.map(r => `
    <div class="rec${r.existe && !r.erro ? '' : ' falta'}" role="button" tabindex="0" data-c="${esc(r.caminho)}" title="${esc(r.caminho)}">
      ${iconeJogo(r.icone)}
      <span style="min-width:0"><div class="nm">${esc(r.nome || 'Projeto')}</div>
        <div class="sub"><span class="tid">${esc(r.titleId || '')}</span> · ${esc(r.caminho)}</div></span>
      <span class="lado">${!r.existe ? '<span class="tag-falta">não encontrado</span>' : r.erro ? '<span class="tag-falta">não abre</span>' : esc(quando(r.salvo))}
        <button class="x" data-x="1" title="Tirar da lista" aria-label="Tirar da lista">✕</button></span>
    </div>`).join('') : '<p class="note">Nenhum projeto aberto ainda.</p>';
}
$('#recentes').addEventListener('click', async (e) => {
  const r = e.target.closest('.rec'); if (!r) return;
  if (e.target.closest('[data-x]')) { await E.esquecerRecente(r.dataset.c); carregarRecentes(); return; }
  abrir(r.dataset.c);
});
$('#recentes').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.classList.contains('rec')) abrir(e.target.dataset.c); });

$('#abrirBtn').onclick = async () => { const c = await E.escolherProjeto().catch(e => toast(e.message, true)); if (c) abrir(c); };
$('#criarBtn').onclick = () => abrirCriar();

// ==================== abrir projeto ====================
let PROJ = null;
let ocupado = false;

async function abrir(caminho) {
  if (ocupado) return; ocupado = true;
  try {
    const est = await E.abrirProjeto(caminho);
    if (est.faltando && est.faltando.length) mostrarLocalizar(est);
    else entrarProjeto(est);
  } catch (e) { toast(e.message, true); carregarRecentes(); }
  finally { ocupado = false; }
}

// ---------- pasta que mudou de lugar ----------
const NOME_PASTA = { jogo: 'Pasta do jogo extraído', patch: 'Pasta de patch' };
function mostrarLocalizar(est) {
  PROJ = est;
  $('#locErros').hidden = true;
  $('#locLista').innerHTML = est.faltando.map(f => `<div class="loc-item" data-q="${f.qual}">
      <div><b>${NOME_PASTA[f.qual]}</b><code title="${esc(f.caminho)}">${esc(f.caminho || '(sem caminho)')}</code></div>
      <button type="button" class="btn primary peq" data-q="${f.qual}">Localizar…</button></div>`).join('');
  if (!$('#dlgLocalizar').open) $('#dlgLocalizar').showModal();
}
$('#locLista').onclick = async (e) => {
  const b = e.target.closest('button[data-q]'); if (!b) return;
  try {
    const est = await E.localizarPasta(b.dataset.q);
    if (!est) return;
    if (est.faltando.length) mostrarLocalizar(est);
    else { $('#dlgLocalizar').close(); toast('Pasta atualizada no projeto.'); entrarProjeto(est); }
  } catch (err) { $('#locErros').innerHTML = `<div>${esc(err.message)}</div>`; $('#locErros').hidden = false; }
};
$('#locCancelar').onclick = async () => { $('#dlgLocalizar').close(); await E.fecharProjeto(); PROJ = null; carregarRecentes(); };
$('#dlgLocalizar').addEventListener('cancel', (e) => { e.preventDefault(); $('#locCancelar').click(); });

// ==================== projeto aberto (provisório) ====================
function mostrarSalvo(iso) {
  const t = $('#salvoTxt');
  t.hidden = !iso;
  if (iso) t.textContent = 'Salvo às ' + new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}
function entrarProjeto(est) {
  PROJ = est;
  $('#v-inicio').classList.remove('on'); $('#v-projeto').classList.add('on');
  $('#jogoInd').hidden = false;
  $('#indTid').textContent = est.titleId;
  $('#indNome').textContent = est.nome;
  $('#patchDot').classList.toggle('pendente', !!(est.patch && est.patch.pendente));
  $('#patchDot').title = est.patch && est.patch.pendente ? 'Há alterações que ainda não foram para a pasta de patch' : 'A pasta de patch está igual ao projeto';
  mostrarSalvo(est.salvo);
  document.title = `${est.nome} — Estúdio E4T 3DS`;

  $('#pjIcone').innerHTML = iconeJogo(est.icone);
  $('#pjNome').textContent = est.nome;
  $('#pjSub').textContent = [est.nomeLongo && est.nomeLongo !== est.nome ? est.nomeLongo : '', est.editora].filter(Boolean).join(' · ');
  $('#pjChips').innerHTML = `<span class="chip-s mono">${esc(est.titleId)}</span>` +
    (est.plugin ? `<span class="chip-s ok">Plugin: ${esc(est.plugin.nome)} v${esc(est.plugin.versao)}</span>` : '<span class="chip-s">Sem plugin — modo genérico (só a aba Arquivos)</span>');
  const linha = (rotulo, caminho, qual) => `<dt>${rotulo}</dt><dd title="${esc(caminho)}"><bdi>${esc(caminho)}</bdi></dd><button class="btn peq" data-abrir="${qual}">Abrir</button>`;
  $('#pjPastas').innerHTML =
    linha('Jogo extraído', est.pastas.jogo, 'jogo') +
    linha('Pasta de patch', est.pastas.patch + '\\' + est.titleId, 'patch') +
    linha('Arquivo do projeto', est.arquivo, 'projeto');
}
$('#pjPastas').onclick = (e) => { const b = e.target.closest('[data-abrir]'); if (b) E.abrirPasta(b.dataset.abrir); };
$('#jogoInd').onclick = () => E.abrirPasta('patch');
$('#fecharBtn').onclick = async () => {
  try { await E.fecharProjeto(); } catch (e) { toast(e.message, true); }
  PROJ = null;
  $('#v-projeto').classList.remove('on'); $('#v-inicio').classList.add('on');
  $('#jogoInd').hidden = true; mostrarSalvo(null); document.title = 'Estúdio E4T 3DS';
  carregarRecentes();
};
E.aoSalvar((d) => { if (PROJ) { PROJ.salvo = d.salvo; mostrarSalvo(d.salvo); } });
E.aoErroSalvar((msg) => toast(msg, true));

// ==================== criar projeto ====================
const NOVO = { pastaJogo: null, jogo: null, pastaPatch: null, patch: null, pastaProjeto: null, nomeEditado: false };
function nomeArquivo(s) { return String(s || '').replace(/[<>:"/\\|?*\x00-\x1F]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, ''); }

function abrirCriar() {
  Object.assign(NOVO, { pastaJogo: null, jogo: null, pastaPatch: null, patch: null, pastaProjeto: null, nomeEditado: false });
  $('#cNome').value = '';
  ['#cJogo', '#cPatch', '#cProj'].forEach(s => { $(s).textContent = 'Nenhuma pasta escolhida'; $(s).classList.add('vazio'); $(s).title = ''; });
  $('#cJogoInfo').innerHTML = ''; $('#cPatchInfo').innerHTML = ''; $('#cErros').hidden = true;
  $('#cCriar').disabled = true;
  $('#dlgCriar').showModal();
}
function mostrarCaminho(sel, caminho) { const el = $(sel); el.innerHTML = `<bdi>${esc(caminho)}</bdi>`; el.title = caminho; el.classList.remove('vazio'); }

$('#cJogoBtn').onclick = async () => {
  const p = await E.escolherPasta('Pasta do jogo extraído (romfs, exefs, exheader.bin)', 'jogo').catch(e => toast(e.message, true));
  if (!p) return;
  NOVO.pastaJogo = p; NOVO.jogo = null; mostrarCaminho('#cJogo', p);
  try {
    const j = await E.jogoInfo(p);
    NOVO.jogo = j;
    $('#cJogoInfo').innerHTML = `<div class="info-jogo">${iconeJogo(j.icone)}<div><b>${esc(j.nome)}</b><span class="tid">${esc(j.titleId)}${j.editora ? ' · ' + esc(j.editora) : ''}</span></div></div>` +
      (j.plugin ? `<div class="aviso ok" style="margin-top:8px">Plugin encontrado: <b>${esc(j.plugin.nome)}</b> v${esc(j.plugin.versao)}</div>`
                : `<div class="aviso info" style="margin-top:8px">Nenhum plugin para este jogo: o projeto abre no <b>modo genérico</b> (só a aba Arquivos).</div>`) +
      j.avisos.map(a => `<div class="aviso" style="margin-top:6px">${esc(a)}</div>`).join('');
    if (!NOVO.nomeEditado) $('#cNome').value = nomeArquivo(j.nome);
  } catch (e) { $('#cJogoInfo').innerHTML = `<div class="erros"><div>${esc(e.message)}</div></div>`; }
  atualizarCriar();
};
$('#cPatchBtn').onclick = async () => {
  const p = await E.escolherPasta('Pasta de patch', 'patch').catch(e => toast(e.message, true));
  if (!p) return;
  NOVO.pastaPatch = p; mostrarCaminho('#cPatch', p);
  atualizarCriar();
};
$('#cProjBtn').onclick = async () => {
  const p = await E.escolherPasta('Pasta onde vai ficar o arquivo do projeto (.e4t)', 'projeto').catch(e => toast(e.message, true));
  if (!p) return;
  NOVO.pastaProjeto = p; mostrarCaminho('#cProj', p);
  atualizarCriar();
};
$('#cNome').oninput = () => { NOVO.nomeEditado = true; atualizarCriar(); };

async function atualizarCriar() {
  // o que já existe na pasta de patch para este Title ID
  if (NOVO.pastaPatch && NOVO.jogo) {
    try {
      const i = await E.patchInfo(NOVO.pastaPatch, NOVO.jogo.titleId);
      $('#cPatchInfo').innerHTML = `<div class="aviso info">Os arquivos vão para <code>${esc(i.destino)}</code>${i.existe ? '' : ' (a pasta é criada no primeiro SALVAR)'}.</div>` +
        (i.arquivos ? `<div class="aviso" style="margin-top:6px">Esta pasta já tem ${i.arquivos} arquivo${i.arquivos > 1 ? 's' : ''}. Eles serão incorporados ao projeto como parte do patch atual.</div>` : '');
    } catch (e) { $('#cPatchInfo').innerHTML = `<div class="erros"><div>${esc(e.message)}</div></div>`; }
  } else if (NOVO.pastaPatch) $('#cPatchInfo').innerHTML = '<div class="aviso info">Escolha a pasta do jogo para ver onde os arquivos vão ficar.</div>';

  const nome = $('#cNome').value.trim();
  let erros = [];
  try { erros = (await E.validarPastas({ pastaJogo: NOVO.pastaJogo, pastaPatch: NOVO.pastaPatch, pastaProjeto: NOVO.pastaProjeto, nome })).erros; }
  catch (e) { erros = [e.message]; }
  if (nome && nomeArquivo(nome) !== nome) erros.push('O nome tem caracteres que o Windows não aceita em nomes de arquivo (< > : " / \\ | ? *).');
  $('#cErros').innerHTML = erros.map(x => `<div>${esc(x)}</div>`).join('');
  $('#cErros').hidden = !erros.length;
  $('#cCriar').disabled = !(NOVO.jogo && NOVO.pastaPatch && NOVO.pastaProjeto && nome) || erros.length > 0;
}

$('#cCancelar').onclick = () => $('#dlgCriar').close();
$('#cCriar').onclick = async () => {
  $('#cCriar').disabled = true;
  try {
    const est = await E.criarProjeto({ pastaJogo: NOVO.pastaJogo, pastaPatch: NOVO.pastaPatch, pastaProjeto: NOVO.pastaProjeto, nome: $('#cNome').value.trim() });
    $('#dlgCriar').close();
    toast('Projeto criado.');
    entrarProjeto(est);
  } catch (e) { $('#cErros').innerHTML = `<div>${esc(e.message)}</div>`; $('#cErros').hidden = false; $('#cCriar').disabled = false; }
};

// ==================== arrastar um .e4t para a janela ====================
let arrastando = 0;
const temArquivo = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
window.addEventListener('dragenter', (e) => { if (!temArquivo(e) || PROJ) return; arrastando++; $('#dropveil').hidden = false; });
window.addEventListener('dragleave', () => { if (--arrastando <= 0) { arrastando = 0; $('#dropveil').hidden = true; } });
window.addEventListener('dragover', (e) => { if (temArquivo(e)) e.preventDefault(); });
window.addEventListener('drop', (e) => {
  e.preventDefault(); arrastando = 0; $('#dropveil').hidden = true;
  if (PROJ || document.querySelector('dialog[open]')) return;
  const f = e.dataTransfer.files[0]; if (!f) return;
  const c = E.caminhoDoArquivo(f);
  if (!c || !/\.e4t$/i.test(c)) { toast('Arraste um arquivo de projeto (.e4t).', true); return; }
  abrir(c);
});

// ==================== atalhos ====================
window.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  if (e.ctrlKey && !e.shiftKey && !e.altKey) {
    const k = e.key.toLowerCase();
    if (k === 'o' && !PROJ) { e.preventDefault(); $('#abrirBtn').click(); }
    if (k === 'n' && !PROJ) { e.preventDefault(); abrirCriar(); }
  }
});

// ==================== início ====================
(async function iniciar() {
  try { CFG = await E.config(); } catch {}
  aplicarAparencia();
  await carregarInicio();
})();
