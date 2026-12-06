// Interface do Estúdio E4T 3DS: Tela Inicial, criar/abrir projeto, pastas que mudaram de lugar,
// Configurações do Programa (etapa 1) e Tela de Projeto — barra superior, abas, menu Ferramentas,
// Configurações do Projeto e do Plugin, SALVAR, verificação ao abrir e Ajuda (etapa 2). Todo acesso ao disco passa por window.estudio (preload.js).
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
  $('#cfgPct').checked = CFG.porcentagemNaAba !== false;
}
$('#cfgPct').onchange = async (e) => { await mudarConfig({ porcentagemNaAba: e.target.checked }); if (window.Textos) Textos.atualizarPorcentagem(); if (window.Imagens) Imagens.atualizarPorcentagens(); };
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
let PROJ = null;        // estado do projeto aberto (vem do processo principal)
let ABA = 'arquivos';
let ocupado = false;

async function abrir(caminho) {
  if (ocupado) return; ocupado = true;
  try {
    const est = await E.abrirProjeto(caminho);
    if (est.faltando && est.faltando.length) mostrarLocalizar(est);
    else entrarProjeto(est, { verificar: true });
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
    const est = await E.escolherPastaProjeto(b.dataset.q);
    if (!est) return;
    if (est.faltando.length) mostrarLocalizar(est);
    else { $('#dlgLocalizar').close(); toast('Pasta atualizada no projeto.'); entrarProjeto(est, { verificar: true }); }
  } catch (err) { $('#locErros').innerHTML = `<div>${esc(err.message)}</div>`; $('#locErros').hidden = false; }
};
$('#locCancelar').onclick = async () => { $('#dlgLocalizar').close(); await E.fecharProjeto(false).catch(() => {}); PROJ = null; carregarRecentes(); };
$('#dlgLocalizar').addEventListener('cancel', (e) => { e.preventDefault(); $('#locCancelar').click(); });

// ==================== Tela de Projeto ====================
function mostrarSalvo(iso) {
  const t = $('#salvoTxt');
  t.hidden = !iso;
  if (iso) { const d = new Date(iso); t.textContent = 'Salvo às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); t.title = 'Projeto (.e4t) salvo automaticamente em ' + d.toLocaleString('pt-BR'); }
}
function mostrarPendente() {
  const p = !!(PROJ && PROJ.patch && PROJ.patch.pendente);
  $('#patchDot').classList.toggle('pendente', p);
  const quando = PROJ && PROJ.patch && PROJ.patch.salvo ? ' Último SALVAR: ' + new Date(PROJ.patch.salvo).toLocaleString('pt-BR') + '.' : ' O patch ainda não foi gerado.';
  $('#jogoInd').title = (p ? 'Há alterações que ainda não foram para a pasta de patch — clique em SALVAR.' : 'A pasta de patch está igual ao projeto.') + quando + ' Clique para abrir a pasta de patch.';
}

// Atualiza a tela com um estado novo vindo do processo principal.
function atualizarProjeto(est) {
  if (!est) return;
  PROJ = est;
  $('#indTid').textContent = est.titleId;
  $('#indNome').textContent = est.nome;
  mostrarPendente();
  mostrarSalvo(est.salvo);
  // abas: sem suporte no plugin ficam desativadas; no modo genérico só Arquivos
  for (const b of $$('#abas button')) {
    const ativa = !!est.abas[b.dataset.aba];
    b.disabled = !ativa;
    b.title = ativa ? '' : (est.plugin ? 'O plugin deste jogo não usa esta aba.' : 'Modo genérico: sem plugin para este jogo, só a aba Arquivos.');
  }
  if (!est.abas[ABA]) ABA = 'arquivos';
  mostrarAba(ABA);
}

function mostrarAba(aba) {
  const antes = ABA;
  ABA = aba;
  for (const b of $$('#abas button')) b.setAttribute('aria-selected', b.dataset.aba === aba);
  for (const s of $$('#v-projeto .aba')) s.classList.toggle('on', s.dataset.painel === aba);
  if (!PROJ) return;
  if (antes !== aba && window.Som) Som.parar();
  if (antes === 'audios' && aba !== 'audios' && window.Audios) Audios.aoSair();
  if (aba === 'textos' && window.Textos) Textos.aoMostrar();
  if (aba === 'audios' && window.Audios) Audios.aoMostrar();
  if (aba === 'imagens' && window.Imagens) Imagens.aoMostrar();
  if (aba === 'arquivos' && antes !== 'arquivos' && window.Arquivos) Arquivos.aoMostrar();
}
$('#abas').onclick = async (e) => {
  const b = e.target.closest('button[data-aba]'); if (!b || b.disabled || b.dataset.aba === ABA) return;
  // garante que o que foi digitado na aba atual já foi salvo
  if (ABA === 'arquivos' && window.Arquivos && !(await Arquivos.podeSair())) return;
  if (ABA === 'textos' && window.Textos) await Textos.salvarPendente();
  if (ABA === 'audios' && window.Audios) await Audios.salvarPendente();
  mostrarAba(b.dataset.aba);
};

function modoProjeto(ligado) {
  $('#v-inicio').classList.toggle('on', !ligado); $('#v-projeto').classList.toggle('on', ligado);
  for (const s of ['#abas', '#jogoInd', '#ferramentasWrap', '#salvarBtn']) $(s).hidden = !ligado;
  $('#cfgBtn').hidden = ligado;
  document.body.classList.toggle('em-projeto', ligado);
  if (!ligado) { mostrarSalvo(null); document.title = 'Estúdio E4T 3DS'; fecharMenu(); }
}

function entrarProjeto(est, { verificar = false } = {}) {
  ABA = 'arquivos';
  modoProjeto(true);
  atualizarProjeto(est);
  if (window.Textos) Textos.iniciar(est);
  if (window.Arquivos) Arquivos.iniciar(est);
  if (window.Audios) Audios.iniciar(est);
  if (window.Imagens) Imagens.iniciar(est);
  document.title = `${est.nome} — Estúdio E4T 3DS`;
  if (est.incorporados) toast(`${est.incorporados} arquivo(s) que já estavam na pasta de patch foram incorporados ao projeto.`);
  if (verificar && est.config.verificarAoAbrir) verificarProjeto();
}

async function sairDoProjeto(gerarPatch) {
  try { await (gerarPatch ? comAndamento(() => E.fecharProjeto(true)) : E.fecharProjeto(false)); }
  catch (e) { mostrarResultado('Não consegui gerar o patch', e.message, []); return false; }
  PROJ = null;
  if (window.Arquivos) Arquivos.limpar();
  if (window.Textos) Textos.limpar();
  if (window.Audios) Audios.limpar();
  if (window.Imagens) Imagens.limpar();
  modoProjeto(false);
  carregarRecentes();
  return true;
}
async function fecharProjeto() {
  if (!PROJ) return;
  if (window.Arquivos && !(await Arquivos.podeSair())) return false;
  if (window.Textos) await Textos.salvarPendente();
  if (window.Audios) await Audios.salvarPendente();
  if (PROJ.patch.pendente) {
    const r = await perguntar('Fechar o projeto', 'Há alterações que ainda não foram para a pasta de patch. O projeto (.e4t) já está salvo.',
      [['cancelar', 'Cancelar', 'ghost'], ['sem', 'Fechar sem gerar o patch', ''], ['gerar', 'Gerar o patch e fechar', 'primary']]);
    if (r === 'gerar') return sairDoProjeto(true);
    if (r === 'sem') return sairDoProjeto(false);
    return false;
  }
  return sairDoProjeto(false);
}
$('#jogoInd').onclick = () => E.abrirPasta('patch');
E.aoSalvar((d) => { if (PROJ) { PROJ.salvo = d.salvo; mostrarSalvo(d.salvo); } });
E.aoErroSalvar((msg) => toast(msg, true));

// ---------- diálogos genéricos ----------
function perguntar(titulo, texto, botoes) {
  return new Promise((resolve) => {
    const d = $('#dlgPergunta');
    $('#pergTit').textContent = titulo; $('#pergTexto').textContent = texto;
    $('#pergBotoes').innerHTML = botoes.map(([v, rot, cls]) => `<button type="button" class="btn ${cls}" data-v="${v}">${esc(rot)}</button>`).join('');
    const fim = (v) => { d.close(); resolve(v); };
    $('#pergBotoes').onclick = (e) => { const b = e.target.closest('button'); if (b) fim(b.dataset.v); };
    d.oncancel = (e) => { e.preventDefault(); fim(botoes[0][0]); };
    d.showModal();
    const ultimo = $('#pergBotoes button:last-child'); if (ultimo) ultimo.focus();
  });
}
function mostrarResultado(titulo, texto, itens) {
  $('#resTit').textContent = titulo; $('#resTexto').textContent = texto || '';
  $('#resLista').innerHTML = itens.map(i => `<li class="${i.tipo || ''}">${i.rel ? `<code>${esc(i.rel)}</code>` : ''}${esc(i.texto)}</li>`).join('');
  $('#resLista').hidden = !itens.length;
  $('#dlgResultado').showModal();
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-fechar]'); if (b) b.closest('dialog').close(); });

// ==================== SALVAR ====================
async function salvarPatch() {
  const b = $('#salvarBtn');
  if (!PROJ || b.classList.contains('ocupado')) return;
  if (PROJ.faltando && PROJ.faltando.length) { toast('As pastas do projeto não estão no lugar.', true); return; }
  b.classList.add('ocupado'); b.querySelector('span').textContent = 'Salvando…';
  try {
    if (window.Arquivos && !(await Arquivos.salvarPendente())) return;
    if (window.Textos) await Textos.salvarPendente();
    if (window.Audios) await Audios.salvarPendente();
    const r = await comAndamento(() => E.salvarPatch());
    atualizarProjeto(r.estado);
    const partes = [];
    if (r.gravados.length) partes.push(`${r.gravados.length} arquivo(s) gravado(s)`);
    if (r.apagados.length) partes.push(`${r.apagados.length} apagado(s)`);
    if (r.erros.length) {
      mostrarResultado('O patch não foi gerado por completo', 'Os arquivos abaixo não foram gerados. O resto do patch foi salvo.' + (partes.length ? ' (' + partes.join(', ') + ')' : ''),
        r.erros.map(x => ({ tipo: 'erro', rel: x.rel, texto: x.erro })));
    } else if (r.avisos && r.avisos.length) {
      mostrarResultado('Patch gerado, com avisos', (partes.length ? 'Patch gerado: ' + partes.join(', ') + '. ' : '') + 'Confira os pontos abaixo.', r.avisos.map(t => ({ tipo: 'aviso', texto: t })));
    } else toast(partes.length ? 'Patch gerado: ' + partes.join(', ') + '.' : 'Patch salvo — nada mudou na pasta de patch.');
    if (window.Arquivos) Arquivos.atualizarMarcas();
  } catch (e) { mostrarResultado('Não consegui gerar o patch', e.message, []); }
  finally { b.classList.remove('ocupado'); b.querySelector('span').textContent = 'SALVAR'; }
}
$('#salvarBtn').onclick = salvarPatch;

// Tela de andamento do SALVAR: só aparece se demorar (ex.: muitas dublagens para converter).
async function comAndamento(fn) {
  $('#salvTexto').textContent = 'Começando…'; $('#salvConta').textContent = ''; $('#salvArq').textContent = ''; $('#salvBarra').style.width = '0';
  const t = setTimeout(() => { $('#salvando').hidden = false; }, 300);
  try { return await fn(); } finally { clearTimeout(t); $('#salvando').hidden = true; }
}
E.aoProgressoSalvar((p) => {
  $('#salvTexto').textContent = p.texto || '';
  $('#salvConta').textContent = p.total ? `${p.atual} de ${p.total}` : '';
  $('#salvArq').textContent = p.arquivo ? p.arquivo.split('::').join(' › ') : '';
  const b = $('#salvando .barra'); b.classList.toggle('indef', !p.total);
  $('#salvBarra').style.width = p.total ? (p.atual / p.total * 100) + '%' : '0';
});

// ==================== verificação ao abrir ====================
let verificando = false;
async function verificarProjeto() {
  if (verificando) return; verificando = true;
  const v = $('#verif');
  $$('#verifPassos span').forEach(s => s.className = '');
  $('#verifTexto').textContent = 'Começando…'; $('#verifConta').textContent = ''; $('#verifArq').textContent = '';
  $('#verifBarra').style.width = '0'; v.querySelector('.barra').classList.add('indef');
  $('#verifPular').disabled = false;
  // a tela só aparece se a verificação demorar (projetos pequenos terminam num piscar de olhos)
  const mostrar = setTimeout(() => { v.hidden = false; }, 250);
  try {
    const r = await E.verificar();
    if (r.estado) atualizarProjeto(r.estado);
    if (r.interrompida) toast('Verificação pulada.');
    else if (r.problemas.length) {
      const pend = r.estado && r.estado.patch.pendente;
      mostrarResultado('Resultado da verificação', `Encontrei ${r.problemas.length} ponto(s) para conferir.` + (pend ? ' A bolinha ficou vermelha: clique em SALVAR para gerar de novo os arquivos do patch.' : ''), r.problemas);
    } else toast(`Verificação concluída: tudo certo (${r.arquivosJogo} arquivos no jogo).`);
  } catch (e) { mostrarResultado('A verificação não terminou', e.message, []); }
  finally { clearTimeout(mostrar); v.hidden = true; verificando = false; }
}
E.aoProgressoVerificacao((p) => {
  $$('#verifPassos span').forEach(s => { const n = +s.dataset.p; s.className = n < p.etapa ? 'feito' : n === p.etapa ? 'atual' : ''; });
  $('#verifTexto').textContent = p.texto;
  $('#verifConta').textContent = p.total ? `${p.atual} de ${p.total}` : p.atual ? `${p.atual} arquivos` : '';
  $('#verifArq').textContent = p.arquivo || '';
  const barra = $('#verif .barra');
  barra.classList.toggle('indef', !p.total);
  if (p.total) $('#verifBarra').style.width = Math.round(((p.etapa - 1) + p.atual / p.total) / 3 * 100) + '%';
});
$('#verifPular').onclick = () => { $('#verifPular').disabled = true; $('#verifTexto').textContent = 'Parando…'; E.cancelarVerificacao(); };

// ==================== menu Ferramentas ====================
const IC = {
  extrair: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v12m0 0-4-4m4 4 4-4M4 21h16"/></svg>',
  importar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 15V3m0 0L8 7m4-4 4 4M4 21h16"/></svg>',
  planilha: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/></svg>',
  config: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
  fechar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 17l-5-5 5-5M5 12h11a4 4 0 0 1 4 4v3"/></svg>',
  seta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-left:auto"><path d="m15 18-6-6 6-6"/></svg>',
};
function montarMenu() {
  const a = PROJ ? PROJ.abas : {};
  const breve = (tem, aba) => tem ? '' : `<span class="lado">sem ${aba}</span>`;
  const item = (acao, ic, rot, ativo, lado = '') => `<button class="item" role="menuitem" data-acao="${acao}" ${ativo ? '' : 'disabled'}>${ic}${rot}${lado}</button>`;
  $('#ferramentasMenu').innerHTML =
    item('extrair-textos', IC.extrair, 'Extrair todos os textos…', !!a.textos, breve(a.textos, 'textos')) +
    item('importar-textos', IC.importar, 'Importar todos os textos…', !!a.textos, breve(a.textos, 'textos')) +
    item('importar-arquivos-texto', IC.importar, 'Importar arquivos do jogo traduzidos…', !!a.textos, breve(a.textos, 'textos')) + '<hr>' +
    item('extrair-audios', IC.extrair, 'Extrair todos os áudios…', !!a.audios, breve(a.audios, 'áudios')) +
    item('importar-audios', IC.importar, 'Importar todos os áudios…', !!a.audios, breve(a.audios, 'áudios')) + '<hr>' +
    item('exportar-imagens', IC.extrair, 'Exportar todas as imagens…', !!a.imagens, breve(a.imagens, 'imagens')) +
    item('importar-imagens', IC.importar, 'Importar todas as imagens…', !!a.imagens, breve(a.imagens, 'imagens')) +
    (PROJ && PROJ.plugin && PROJ.plugin.ferramentas.planilhaXlsx ? '<hr>' + item('planilha', IC.planilha, 'Exportar ' + esc(PROJ.plugin.ferramentas.nomePlanilha) + ' (.xlsx)…', true) +
      (PROJ.plugin.ferramentas.planilhaImportar ? item('importar-planilha', IC.importar, 'Importar ' + esc(PROJ.plugin.ferramentas.nomePlanilha) + ' (.xlsx)…', !!a.textos) : '') : '') + '<hr>' +
    `<div class="item" role="menuitem" tabindex="0" aria-haspopup="menu" data-sub="config">${IC.config}Configurações${IC.seta}
      <div class="submenu" role="menu">
        ${item('cfg-projeto', IC.config, 'Configurações do Projeto', true)}
        ${item('cfg-plugin', IC.config, 'Configurações do Plugin', true)}
        ${item('cfg-programa', IC.config, 'Configurações do Programa', true)}
      </div></div><hr>` +
    item('fechar', IC.fechar, 'Fechar Projeto', true);
}
function abrirMenu() { montarMenu(); $('#ferramentasMenu').hidden = false; $('#ferramentasBtn').setAttribute('aria-expanded', 'true'); }
function fecharMenu() { $('#ferramentasMenu').hidden = true; $('#ferramentasBtn').setAttribute('aria-expanded', 'false'); }
$('#ferramentasBtn').onclick = (e) => { e.stopPropagation(); $('#ferramentasMenu').hidden ? abrirMenu() : fecharMenu(); };
document.addEventListener('click', (e) => { if (!e.target.closest('#ferramentasWrap')) fecharMenu(); });
$('#ferramentasMenu').addEventListener('mouseover', (e) => {
  const sub = e.target.closest('[data-sub]');
  $$('#ferramentasMenu [data-sub]').forEach(s => s.classList.toggle('aberto', s === sub));
});
$('#ferramentasMenu').addEventListener('click', (e) => {
  const sub = e.target.closest('[data-sub]');
  const b = e.target.closest('button[data-acao]');
  if (!b && sub) { sub.classList.toggle('aberto'); return; }
  if (!b || b.disabled) return;
  fecharMenu();
  if (window.Ferramentas && Ferramentas.acoes[b.dataset.acao]) { Ferramentas.acoes[b.dataset.acao](); return; }
  const acoes = { 'cfg-projeto': abrirCfgProjeto, 'cfg-plugin': abrirCfgPlugin, 'cfg-programa': () => { renderConfig(); $('#dlgConfig').showModal(); }, fechar: fecharProjeto };
  if (acoes[b.dataset.acao]) acoes[b.dataset.acao]();
});
$('#ferramentasMenu').addEventListener('keydown', (e) => {
  const sub = e.target.closest('[data-sub]');
  if (sub && (e.key === 'ArrowLeft' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); sub.classList.add('aberto'); const b = sub.querySelector('.submenu button'); if (b) b.focus(); }
  if (e.key === 'ArrowRight' && e.target.closest('.submenu')) { e.preventDefault(); sub.classList.remove('aberto'); sub.focus(); }
  if (e.key === 'Escape') { fecharMenu(); $('#ferramentasBtn').focus(); }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const dentro = e.target.closest('.submenu') || $('#ferramentasMenu');
    const itens = [...dentro.children].filter(x => x.matches('.item') && !x.disabled);
    const i = itens.indexOf(e.target.closest('.item'));
    const prox = itens[(i + (e.key === 'ArrowDown' ? 1 : itens.length - 1)) % itens.length];
    if (prox) prox.focus();
  }
});

// ==================== Configurações do Projeto ====================
function renderCfgProjeto() {
  const p = PROJ;
  const linha = (rot, caminho, acoes, nota = '') => `<div class="cfg-linha"><span class="rot">${rot}</span><code title="${esc(caminho)}"><bdi>${esc(caminho)}</bdi></code>${nota ? `<span class="note">${nota}</span>` : ''}<span class="acoes">${acoes}</span></div>`;
  $('#cfgPjPastas').innerHTML =
    linha('Pasta do jogo extraído', p.pastas.jogo, '<button class="btn peq" data-abrir="jogo">Abrir</button><button class="btn peq" data-mudar="jogo">Alterar…</button>', 'Somente leitura. Precisa ser do mesmo jogo (mesmo Title ID).') +
    linha('Pasta de patch', p.pastas.patch, '<button class="btn peq" data-abrir="patch">Abrir</button><button class="btn peq" data-mudar="patch">Alterar…</button>', `Os arquivos ficam em <code style="display:inline;direction:ltr">${esc(p.titleId)}\\</code>. Ao trocar de pasta, a antiga fica como está e o próximo SALVAR gera tudo na nova.`) +
    linha('Arquivo do projeto', p.arquivo, '<button class="btn peq" data-abrir="projeto">Abrir pasta</button>', 'Salvo automaticamente; a versão anterior fica em .e4t.bak.');
  $('#cfgPjVerificar').checked = !!p.config.verificarAoAbrir;
  const ext = p.externos || [];
  $('#cfgPjInfo').innerHTML =
    `<span>${p.plugin ? `Plugin: <b>${esc(p.plugin.nome)}</b> v${esc(p.plugin.versao)}` : 'Sem plugin: <b>modo genérico</b> (só a aba Arquivos)'} · ${p.gerenciados} arquivo(s) no projeto · ${p.noPatch} gerado(s) no patch.</span>` +
    (ext.length ? `<details><summary>${ext.length} arquivo(s) na pasta de patch que o programa não gerencia — ficam intocados</summary><ul>${ext.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : '');
}
function abrirCfgProjeto() { $('#cfgPjErros').hidden = true; renderCfgProjeto(); $('#dlgCfgProjeto').showModal(); }
$('#cfgPjPastas').onclick = async (e) => {
  const a = e.target.closest('[data-abrir]'); if (a) { E.abrirPasta(a.dataset.abrir); return; }
  const m = e.target.closest('[data-mudar]'); if (!m) return;
  $('#cfgPjErros').hidden = true;
  try {
    const est = await E.escolherPastaProjeto(m.dataset.mudar);
    if (!est) return;
    atualizarProjeto(est); renderCfgProjeto();
    toast(m.dataset.mudar === 'patch' ? 'Pasta de patch alterada.' : 'Pasta do jogo alterada.');
  } catch (err) { $('#cfgPjErros').innerHTML = `<div>${esc(err.message)}</div>`; $('#cfgPjErros').hidden = false; }
};
$('#cfgPjVerificar').onchange = async (e) => {
  try { atualizarProjeto(await E.mudarConfigProjeto({ verificarAoAbrir: e.target.checked })); }
  catch (err) { toast(err.message, true); }
};

// ==================== Configurações do Plugin ====================
function renderCfgPlugin() {
  const p = PROJ;
  if (!p.plugin) { $('#cfgPlCorpo').innerHTML = `<p class="note">Este projeto está no <b>modo genérico</b>: não há plugin para o Title ID <code>${esc(p.titleId)}</code>.</p>`; return; }
  const defs = p.plugin.configuracoes;
  if (!defs.length) { $('#cfgPlCorpo').innerHTML = `<p class="note">O plugin <b>${esc(p.plugin.nome)}</b> não tem configurações.</p>`; return; }
  $('#cfgPlCorpo').innerHTML = `<p class="note">Plugin <b>${esc(p.plugin.nome)}</b> v${esc(p.plugin.versao)}. As configurações valem só para este projeto.</p>` + defs.map(c => {
    const v = p.configPlugin[c.id];
    let campo;
    if (c.tipo === 'booleano') campo = `<input type="checkbox" role="switch" data-cfg="${esc(c.id)}" ${v ? 'checked' : ''}>`;
    else if (c.tipo === 'opcoes') campo = `<select data-cfg="${esc(c.id)}">${c.opcoes.map((o, i) => `<option value="${i}" ${o.valor === v ? 'selected' : ''}>${esc(o.nome)}</option>`).join('')}</select>`;
    else campo = `<input type="${c.tipo === 'numero' ? 'number' : 'text'}" data-cfg="${esc(c.id)}" value="${esc(v ?? '')}">`;
    return `<label class="cfg-campo"><span><b>${esc(c.nome)}</b>${c.descricao ? `<span class="note">${esc(c.descricao)}</span>` : ''}</span>${campo}</label>`;
  }).join('');
}
function abrirCfgPlugin() { $('#cfgPlErros').hidden = true; renderCfgPlugin(); $('#dlgCfgPlugin').showModal(); }
$('#cfgPlCorpo').addEventListener('change', async (e) => {
  const el = e.target.closest('[data-cfg]'); if (!el) return;
  const def = PROJ.plugin.configuracoes.find(c => c.id === el.dataset.cfg);
  let valor = el.type === 'checkbox' ? el.checked : el.value;
  if (def.tipo === 'opcoes') valor = def.opcoes[+el.value].valor;
  $('#cfgPlErros').hidden = true;
  try {
    atualizarProjeto(await E.mudarConfigPlugin(def.id, valor));
    // a configuração pode mudar o que a aba Textos mostra (ex.: idioma original): ela é lida de novo
    window.E4T_VERSAO_TEXTOS = (window.E4T_VERSAO_TEXTOS || 0) + 1;
  }
  catch (err) { $('#cfgPlErros').innerHTML = `<div>${esc(err.message)}</div>`; $('#cfgPlErros').hidden = false; renderCfgPlugin(); }
});

// ==================== Ajuda (F1) ====================
const AJUDA_GERAL = [
  ['As três pastas', `<ul><li><b>Jogo extraído</b>: <code>romfs\\</code> (Azahar), <code>exefs\\code.bin</code> e <code>exheader.bin</code> (CTRtool). É somente leitura: o programa nunca altera nada nela.</li>
    <li><b>Patch</b>: os arquivos alterados, já no formato LayeredFS — <code>&lt;TitleID&gt;\\code.bin</code>, <code>&lt;TitleID&gt;\\exheader.bin</code> e <code>&lt;TitleID&gt;\\romfs\\…</code>.</li>
    <li><b>Projeto</b>: o arquivo <code>.e4t</code>, com todo o trabalho.</li></ul>`],
  ['Salvar', `<ul><li>O projeto (<code>.e4t</code>) é salvo <b>sozinho</b> a cada alteração — a hora aparece na barra. A versão anterior fica em <code>.e4t.bak</code>.</li>
    <li>O botão <b>SALVAR</b> (<kbd>Ctrl+S</kbd>) gera a pasta de patch, sempre a partir dos arquivos originais. Alteração desfeita sai do patch. As dublagens novas ou alteradas são convertidas para o formato do jogo nessa hora (as já convertidas ficam guardadas).</li>
    <li>A bolinha ao lado do jogo mostra o patch: <b style="color:var(--ok)">verde</b> = igual ao projeto; <b style="color:var(--bad)">vermelha</b> = falta clicar em SALVAR.</li>
    <li>Arquivos que já estavam na pasta de patch entram no projeto quando algum módulo os entende; os outros ficam lá intocados.</li></ul>`],
  ['Aba Arquivos', `<ul><li>À esquerda, a árvore da ROM. Pacotes (<code>.arc</code>, <code>.umsbt</code>…) abrem como pastas; arquivos comprimidos (LZ11) aparecem já descomprimidos. A bolinha marca o que foi alterado.</li>
    <li><b>Textos</b>: escreva a tradução ao lado do original — é salva sozinha no projeto. Campo vazio = fica o texto original. Códigos de controle aparecem entre chaves, como <code>{0.3:FF000000}</code>, e precisam ser mantidos.</li>
    <li><b>Imagens</b>: exporte a original, edite no seu programa de imagem mantendo o tamanho e importe (ou arraste o PNG) — é salva sozinha no projeto. Confira a prévia <i>No jogo</i>.</li>
    <li><b>Áudios</b> (HCA, CWAV…): ouça, exporte em WAV ou MP3 e importe a dublagem — os mesmos controles da aba Áudios. Funciona também sem plugin.</li>
    <li>Qualquer arquivo pode ser visto em <b>Hexadecimal</b>. Arquivos fora do LayeredFS (ícone, banner) são só visualização.</li>
    <li>O que é salvo aqui é o mesmo que as abas Textos, Imagens e Áudios usam. Depois, clique em SALVAR para gerar o patch.</li></ul>`],
  ['Aba Textos', `<ul><li>Escolha o grupo no 1º menu e, quando o plugin oferece, filtre pelo 2º (ex.: personagem). Busque no original, na tradução ou no ID e filtre pelo status.</li>
    <li>A tradução é <b>salva sozinha</b> enquanto você digita. Campo vazio = o jogo mostra o original.</li>
    <li>Status: <b>pendente</b> (sem tradução), <b>traduzido</b> e <b>revisado</b> (a caixa "Revisado"; marcar sem tradução aceita o original como está). Mudar um texto revisado volta para traduzido.</li>
    <li><kbd>Alt+↓</kbd> / <kbd>Alt+↑</kbd>: próxima / anterior. Os botões abaixo da tradução inserem os códigos do jogo.</li>
    <li>A prévia, quando o plugin tem, mostra o texto como no jogo e avisa sobre largura, linhas e caracteres que a fonte não tem.</li>
    <li>Na aba, a fala com voz tem os botões <b>Original</b>, <b>Dublada</b> e <b>Juntas</b>.</li>
    <li>A porcentagem no nome das abas pode ser desligada em Configurações do Programa.</li></ul>`],
  ['Aba Imagens', `<ul><li>Escolha o grupo no 1º menu e, quando o plugin oferece, a pasta no 2º. Os arquivos com várias texturas mostram a grade de miniaturas.</li>
    <li><b>Status</b>: as imagens começam sem status. Marque como <b>Pendente</b> as que precisam ser editadas (ou "Marcar todas como pendentes" no arquivo). Ao importar a imagem editada ela vira <b>Editada</b> sozinha; desfazer a edição volta para pendente.</li>
    <li>A porcentagem (na aba e embaixo da lista) é editadas ÷ (pendentes + editadas).</li>
    <li><b>Importar</b>: arraste o PNG para o quadro "Editada" ou clique em "Escolher PNG…". Ele precisa ter o mesmo tamanho da original e fica guardado no projeto. "No jogo" mostra como a imagem fica depois de passar pelo formato da textura.</li>
    <li><b>Alternar</b> mostra a original e a editada no mesmo lugar: clique na imagem ou aperte <kbd>Espaço</kbd> para trocar e achar diferenças pequenas.</li>
    <li><b>Exportar todas</b> salva todas as texturas do arquivo em PNG numa pasta.</li>
    <li><kbd>Alt+↓</kbd> / <kbd>Alt+↑</kbd>: próxima / anterior textura. As edições são as mesmas da aba Arquivos.</li></ul>`],
  ['Aba Áudios', `<ul><li>Escolha o grupo no 1º menu e, quando o plugin oferece, o personagem no 2º. Filtre por status: <b>sem dublagem</b>, <b>dublado</b> e <b>aprovado</b> (a caixa "Sincronia aprovada").</li>
    <li><b>Importar a dublagem</b>: arraste o arquivo (WAV, OGG, MP3, FLAC ou M4A) para a faixa da dublagem ou clique em "Escolher arquivo". Ele é convertido para a taxa de amostragem e o número de canais do original e fica guardado no projeto (o arquivo original não é copiado).</li>
    <li>Compare as ondas e toque <b>juntos</b>, <b>só o original</b> ou <b>só a dublagem</b> (<kbd>Espaço</kbd>). O <b>deslocamento</b> atrasa (+) ou adianta (−) a dublagem e vai para o jogo; os volumes servem só para comparar. O aviso de duração fica amarelo/vermelho quando a dublagem é bem mais longa ou curta.</li>
    <li><b>Ouvir como fica no jogo</b> converte a dublagem para o formato do jogo (HCA, DSP-ADPCM…) e toca o resultado.</li>
    <li>No <b>SALVAR</b>, as dublagens novas ou alteradas são convertidas e gravadas no patch. As já convertidas ficam guardadas no projeto, então só o que mudou é convertido de novo.</li>
    <li>A fala ligada ao áudio vem da aba Textos ("Abrir na aba Textos"). Na aba Textos, os botões <b>Original</b>, <b>Dublada</b> e <b>Juntas</b> tocam a voz da fala.</li>
    <li><kbd>Alt+↓</kbd> / <kbd>Alt+↑</kbd>: próximo / anterior.</li></ul>`],
  ['Menu Ferramentas', `<ul><li><b>Extrair / Importar todos os textos</b>: escolha tudo ou um grupo e o formato — <b>TXT</b>, <b>JSON</b> ou <b>Planilha (.xlsx)</b>. Como cada formato é organizado depende do plugin do jogo (no Code of Princess, o TXT tem uma linha por mensagem com o original: troque pela tradução). Na importação aparece um resumo antes de gravar; tradução vazia não apaga nada; no TXT, linha igual ao original não muda nada (nos outros formatos, igual ao original conta como tradução).</li>
    <li><b>Extrair todos os áudios</b>: originais ou dublagens, em WAV ou MP3, em pastas por grupo e personagem. <b>Importar todos os áudios</b>: escolha uma pasta; cada arquivo vai para o áudio de mesmo nome (também nas subpastas) e substitui a dublagem que já existir.</li>
    <li><b>Exportar todas as imagens</b>: todas ou só as pendentes, em PNG, na estrutura de pastas do jogo (as editadas saem editadas). <b>Importar todas as imagens</b>: a mesma estrutura; só os PNGs diferentes do original viram edição.</li>
    <li>A <b>planilha .xlsx</b> do plugin aparece quando o jogo tem uma (no Code of Princess, a planilha da dublagem: uma aba por personagem). <b>Importar</b> a planilha traz de volta a coluna TEXTO TRADUZIDO de todas as abas, com o resumo antes de gravar; tradução vazia não mexe no projeto, e tradução igual ao original conta como traduzida.</li>
    <li>As operações longas mostram o andamento e podem ser canceladas. Depois de importar, clique em SALVAR para gerar o patch.</li></ul>`],
  ['Usar o patch no 3DS', `<ul><li><b>3DS</b>: copie a pasta <code>&lt;TitleID&gt;</code> de dentro da pasta de patch para <code>luma\\titles\\</code> no cartão SD (Luma3DS com "Enable game patching" ligado).</li>
    <li><b>Azahar</b>: clique com o botão direito no jogo › <i>Open Mods Location</i> e copie para lá o <b>conteúdo</b> da pasta <code>&lt;TitleID&gt;</code> (<code>romfs\\</code>, <code>code.bin</code>, <code>exheader.bin</code>).</li></ul>`],
  ['Verificação ao abrir', `<p>Confere a pasta do jogo, os arquivos do projeto e se algum arquivo do patch foi mexido fora do programa (nesse caso a bolinha fica vermelha e o SALVAR gera de novo). Pode ser desligada em <b>Ferramentas › Configurações › Configurações do Projeto</b>.</p>`],
  ['Plugins e modo genérico', `<p>O programa escolhe o plugin pelo Title ID do jogo. Sem plugin, o projeto abre no <b>modo genérico</b>: só a aba Arquivos funciona.</p>`],
  ['Atalhos', `<ul><li><kbd>Ctrl+O</kbd> abrir projeto · <kbd>Ctrl+N</kbd> criar projeto (na Tela Inicial)</li><li><kbd>Ctrl+S</kbd> SALVAR · <kbd>F1</kbd> esta ajuda</li>
    <li><kbd>Alt+↓</kbd> / <kbd>Alt+↑</kbd>: próximo / anterior nas abas Textos, Imagens e Áudios</li><li><kbd>Espaço</kbd>: tocar/parar (aba Áudios) e trocar a imagem no modo Alternar (aba Imagens)</li>
    <li><kbd>Ctrl+R</kbd> recarregar a interface · <kbd>F11</kbd> tela cheia</li></ul>`],
];
function abrirAjuda() {
  const doPlugin = PROJ && PROJ.plugin ? PROJ.plugin.ajuda : [];
  $('#ajudaCorpo').innerHTML =
    doPlugin.map(a => `<section><h3>${esc(a.titulo)}<span class="tag">${esc(PROJ.plugin.nome)}</span></h3>` +
      (a.texto ? `<p>${esc(a.texto).replace(/\n/g, '<br>')}</p>` : '') +
      (a.tabela ? `<table class="ajuda-tabela"><thead><tr>${a.tabela.colunas.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead>` +
        `<tbody>${a.tabela.linhas.map(l => `<tr>${l.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '') +
      `</section>`).join('') +
    AJUDA_GERAL.map(([t, h]) => `<section><h3>${t}</h3>${h}</section>`).join('');
  $('#dlgAjuda').showModal();
}
$('#ajudaBtn').onclick = abrirAjuda;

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
    entrarProjeto(est, { verificar: false });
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
  if (e.key === 'F1') { e.preventDefault(); if (!document.querySelector('dialog[open]')) abrirAjuda(); return; }
  if (document.querySelector('dialog[open]') || !$('#verif').hidden) return;
  if (e.ctrlKey && !e.shiftKey && !e.altKey) {
    const k = e.key.toLowerCase();
    if (k === 'o' && !PROJ) { e.preventDefault(); $('#abrirBtn').click(); }
    if (k === 'n' && !PROJ) { e.preventDefault(); abrirCriar(); }
    if (k === 's' && PROJ) { e.preventDefault(); salvarPatch(); }
  }
});

// ==================== início ====================
(async function iniciar() {
  try { CFG = await E.config(); } catch {}
  aplicarAparencia();
  await carregarInicio();
})();
