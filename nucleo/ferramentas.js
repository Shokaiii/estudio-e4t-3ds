// Menu Ferramentas (etapa 7): extrair/importar todos os textos, áudios e imagens e a planilha do plugin.
//
// TEXTOS — formatos 'txt', 'json' e 'planilha'. Cada plugin pode trocar a forma de qualquer formato em
// textos.exportacao[formato] = { nome?, extensao?, exportar(entradas, ctx) -> String | Buffer,
//                                importar(conteudo, entradas, ctx) -> [{ k, texto, status? }] }
// (ou textos.exportacao[formato] = false para não oferecer o formato). Sem isso, valem os formatos padrão
// abaixo. "entradas" são as da aba Textos (k, vpath, id, grupo, filtro, original, traducao, status, info),
// já na ordem do plugin e só do escopo escolhido (um grupo ou tudo). ctx = { grupos, filtro, jogo, escopo }.
//
// Regras da importação (iguais para todos os formatos):
//   - tradução vazia não apaga nem muda o que está no projeto;
//   - igual ao original: no TXT (onde a linha É o original, para ser trocada) não mexe; nos formatos com
//     coluna própria de tradução (JSON, planilhas) conta como tradução (há textos que ficam iguais);
//   - o que vem importado fica "traduzido"; "revisado" só se o arquivo disser e o texto não mudar;
//   - nada é gravado antes de o usuário ver o resumo e confirmar (previa -> aplicar).
'use strict';
const fs = require('fs');
const path = require('path');
const { gravarXlsx, lerXlsx } = require('../modulos/lib/xlsx');
const png = require('../modulos/lib/png');

const pausa = () => new Promise(r => setImmediate(r));
const nomeSeguro = (s, padrao = 'arquivo') => String(s || padrao).replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').replace(/[. ]+$/, '').trim() || padrao;
const STATUS_NOME = { pendente: 'Pendente', traduzido: 'Traduzido', revisado: 'Revisado' };
const statusDoTexto = (s) => { const v = String(s || '').trim().toLowerCase(); return v.startsWith('revis') ? 'revisado' : v.startsWith('tradu') ? 'traduzido' : v.startsWith('pend') ? 'pendente' : null; };

// ======================= formatos padrão de texto =======================
const PADRAO = {
  // um bloco por mensagem: "#### <arquivo> | <id>" e, embaixo, o texto (troque o original pela tradução)
  txt: {
    nome: 'TXT', extensao: 'txt',
    exportar(entradas) {
      const linhas = ['# Estúdio E4T 3DS — textos para tradução.', '# Troque o texto de cada bloco pela tradução. Não mexa nas linhas que começam com ####.', ''];
      for (const e of entradas) linhas.push(`#### ${e.vpath} | ${e.id}`, String(e.original).replace(/\r?\n/g, '\r\n'), '');
      return linhas.join('\r\n');
    },
    importar(conteudo, entradas) {
      const txt = String(conteudo).replace(/^﻿/, '').replace(/\r\n?/g, '\n');
      const blocos = txt.split(/^#### /m).slice(1);
      if (!blocos.length) throw new Error('Não encontrei nenhum bloco "#### arquivo | id" no TXT.');
      return blocos.map(b => {
        const q = b.indexOf('\n'), cab = q < 0 ? b : b.slice(0, q), corpo = q < 0 ? '' : b.slice(q + 1);
        const [vpath, id] = cab.split(' | ').map(x => x.trim());
        return { k: vpath + '|' + id, texto: corpo.replace(/\n+$/, '') };
      });
    },
  },
  json: {
    nome: 'JSON', extensao: 'json',
    exportar(entradas, ctx) {
      return JSON.stringify({
        formato: 'E4T3DS-textos', versao: 1, jogo: ctx.jogo, grupo: ctx.escopo || 'todos',
        entradas: entradas.map(e => ({ arquivo: e.vpath, id: e.id, grupo: e.grupo, [ctx.filtroChave]: e.filtro ?? undefined, original: e.original, traducao: e.traducao || '', status: e.status })),
      }, null, 2);
    },
    importar(conteudo) {
      let j; try { j = JSON.parse(String(conteudo).replace(/^﻿/, '')); } catch (e) { throw new Error('O JSON não pôde ser lido: ' + e.message); }
      const lista = Array.isArray(j) ? j : j && Array.isArray(j.entradas) ? j.entradas : null;
      if (!lista) throw new Error('O JSON não tem a lista "entradas".');
      return lista.map(x => ({ k: x.arquivo + '|' + x.id, texto: x.traducao == null ? '' : String(x.traducao), status: statusDoTexto(x.status) }));
    },
  },
  // uma aba por grupo: [Arquivo] · ID · <filtro> · Original · Tradução · Status
  planilha: {
    nome: 'Planilha (.xlsx)', extensao: 'xlsx',
    exportar(entradas, ctx) {
      const variosArquivos = new Set(entradas.map(e => e.vpath)).size > 1;
      const colunas = [...(variosArquivos ? [{ titulo: 'Arquivo', largura: 30 }] : []), { titulo: 'ID', largura: 14 }, { titulo: ctx.filtroNome, largura: 20 },
        { titulo: 'Original', largura: 55 }, { titulo: 'Tradução', largura: 55 }, { titulo: 'Status', largura: 12 }];
      const abas = [];
      for (const g of ctx.grupos) {
        const es = entradas.filter(e => e.grupo === g.id); if (!es.length) continue;
        abas.push({ nome: g.nome, colunas, linhas: es.map(e => [...(variosArquivos ? [e.vpath] : []), e.id, e.filtro || '', e.original, e.traducao || '', STATUS_NOME[e.status] || e.status]) });
      }
      return gravarXlsx(abas, ctx.jogo + ' — textos');
    },
    importar(conteudo, entradas) {
      const abas = lerXlsx(conteudo), r = [];
      const unico = new Set(entradas.map(e => e.vpath)).size === 1 ? entradas[0].vpath : null;
      for (const a of abas) {
        const cab = (a.linhas[0] || []).map(x => String(x).trim().toLowerCase());
        const col = (re) => cab.findIndex(x => re.test(x));
        const cId = col(/^id$/), cTr = col(/^tradu/), cSt = col(/^status$/), cArq = col(/^arquivo$/);
        if (cId < 0 || cTr < 0) continue;          // aba que não é de textos
        for (const l of a.linhas.slice(1)) {
          const id = String(l[cId] || '').trim(); if (!id) continue;
          const vpath = cArq >= 0 ? String(l[cArq] || '').trim() : unico;
          r.push({ k: vpath + '|' + id, texto: String(l[cTr] || ''), status: cSt >= 0 ? statusDoTexto(l[cSt]) : null });
        }
      }
      if (!r.length) throw new Error('Não encontrei nenhuma aba com as colunas "ID" e "Tradução".');
      return r;
    },
  },
};

function criar({ sessao, log = () => {} }) {
  const S = sessao;
  let cancelar = false;
  const cancelado = () => cancelar;

  // ---------------- textos ----------------
  function cfgTextos() { return (S.plugin && S.plugin.modulo.textos) || null; }
  function formatoTexto(id) {
    // a planilha própria do plugin (ex.: a da dublagem do Code of Princess), quando ele sabe importá-la
    if (id === 'planilha-plugin') {
      const p = S.plugin && S.plugin.modulo.ferramentas && S.plugin.modulo.ferramentas.planilhaXlsx;
      return p && typeof p.importar === 'function' ? { nome: p.nome || 'Planilha do plugin', extensao: 'xlsx', importar: p.importar } : null;
    }
    const exp = (cfgTextos() && cfgTextos().exportacao) || {};
    if (exp[id] === false) return null;
    const p = PADRAO[id]; if (!p) return null;
    return { ...p, ...(exp[id] || {}) };
  }
  function formatosTexto() { return ['txt', 'json', 'planilha'].map(id => { const f = formatoTexto(id); return f ? { id, nome: f.nome, extensao: f.extensao } : null; }).filter(Boolean); }
  function contexto(escopo) {
    const L = S.textos.listar();
    const filtroNome = (L.filtro && L.filtro.nome) || 'Filtro';
    return { L, ctx: { grupos: L.grupos, filtro: L.filtro, filtroNome, filtroChave: filtroNome.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '') || 'filtro',
      jogo: (S.projeto.dados.jogo.nome || S.projeto.dados.jogo.titleId), titleId: S.projeto.dados.jogo.titleId, escopo: escopo || null } };
  }
  // entradas do escopo, na ordem dos grupos e, dentro de cada grupo, na ordem do plugin
  function entradasDe(L, escopo) {
    const ordemG = new Map(L.grupos.map((g, i) => [g.id, i]));
    return L.entradas.filter(e => !escopo || e.grupo === escopo).map((e, i) => [e, i])
      .sort((a, b) => (ordemG.get(a[0].grupo) ?? 99) - (ordemG.get(b[0].grupo) ?? 99) || a[1] - b[1]).map(x => x[0]);
  }
  // -> { nome sugerido, dados: Buffer }
  function textosExportar({ formato, escopo }) {
    S.exigirTextos();
    const f = formatoTexto(formato); if (!f) throw new Error('Formato não disponível para este jogo.');
    const { L, ctx } = contexto(escopo);
    const es = entradasDe(L, escopo);
    if (!es.length) throw new Error('Não há textos para exportar.');
    let dados = f.exportar(es, ctx);
    if (!Buffer.isBuffer(dados)) dados = Buffer.from('﻿' + String(dados), 'utf8');
    const g = escopo ? L.grupos.find(x => x.id === escopo) : null;
    return { nome: nomeSeguro(`${ctx.jogo} - textos${g ? ' - ' + g.nome : ''}`) + '.' + f.extensao, dados, quantidade: es.length };
  }
  // conteudo: Buffer do arquivo. -> resumo + a lista do que muda (para aplicar depois)
  function textosPrevia({ formato, escopo, conteudo }) {
    S.exigirTextos();
    const f = formatoTexto(formato); if (!f) throw new Error('Formato não disponível para este jogo.');
    const { L, ctx } = contexto(escopo);
    const es = entradasDe(L, escopo);
    const dados = formato === 'planilha' || formato === 'planilha-plugin' ? conteudo : conteudo.toString('utf8').replace(/^﻿/, '');
    const lidas = f.importar(dados, es, { ...ctx, todas: entradasDe(L, null) });
    const porK = new Map(L.entradas.map(e => [e.k, e]));
    const mudancas = [], erros = [];
    let novas = 0, alteradas = 0, iguais = 0, ignoradas = 0;
    const vistos = new Set();
    for (const x of lidas) {
      const e = porK.get(x.k);
      if (!e) { erros.push(`${x.k.replace('|', ' › ')}: mensagem não encontrada no jogo`); continue; }
      if (vistos.has(x.k)) continue; vistos.add(x.k);
      const texto = String(x.texto == null ? '' : x.texto).replace(/\r\n?/g, '\n');
      if (!texto || (texto === e.original && formato === 'txt')) { ignoradas++; continue; }   // vazio (ou, no TXT, igual ao original): não mexe
      if (e.traducao === texto) {
        if (x.status === 'revisado' && e.status !== 'revisado') { mudancas.push({ k: e.k, vpath: e.vpath, id: e.id, texto, status: 'revisado' }); alteradas++; }
        else iguais++;
        continue;
      }
      mudancas.push({ k: e.k, vpath: e.vpath, id: e.id, texto, status: 'traduzido' });
      if (e.traducao) alteradas++; else novas++;
    }
    return { lidas: lidas.length, novas, alteradas, iguais, ignoradas, erros, mudancas,
      exemplos: mudancas.slice(0, 5).map(m => ({ id: m.id, original: porK.get(m.k).original, antes: porK.get(m.k).traducao, texto: m.texto })) };
  }
  function textosAplicar(mudancas) {
    S.exigirTextos();
    const porArquivo = new Map();
    for (const m of mudancas) { if (!porArquivo.has(m.vpath)) porArquivo.set(m.vpath, {}); porArquivo.get(m.vpath)[m.id] = { texto: m.texto, status: m.status }; }
    let salvas = 0; const erros = [];
    for (const [vpath, alt] of porArquivo) {
      const r = S.arvore.salvarTexto(vpath, alt);
      salvas += r.salvas;
      for (const e of r.erros) erros.push(`${e.id}: ${e.erro}`);
    }
    log(`Importar textos: ${salvas} gravado(s), ${erros.length} erro(s).`);
    return { salvas, erros };
  }

  // ---------------- textos: arquivos do jogo já traduzidos (ex.: vindos de outro programa) ----------------
  // arquivos: [{ caminho, partes: [pastas..., nome] (a partir da pasta escolhida), dados: Buffer }]
  // Cada arquivo é reconhecido pelo fim do caminho (o maior pedaço que bate com um arquivo do jogo: serve
  // "<TitleID>\romfs\...", "romfs\...", "Script\Talk\x.umsbt" ou só o nome, se ele for único no jogo).
  // Cada mensagem casa pelo ID (no MSBT: o rótulo; sem rótulo, a posição). O que for diferente do original é
  // uma tradução. Mensagens que já têm outra tradução no projeto são "conflitos": quem aplica decide.
  // O plugin pode deixar arquivos de fora: textos.ignorarNaImportacao(vpath) -> motivo | null.
  function textosArquivosPrevia({ arquivos }) {
    S.exigirTextos();
    const cfg = cfgTextos() || {};
    const L = S.textos.listar();
    const porK = new Map(L.entradas.map(e => [e.k, e]));
    const fontes = new Set(S.textos.fontes());
    // índice dos arquivos do jogo pelo nome (minúsculas)
    const porNome = new Map();
    for (const a of S.arvore.listarJogo().arquivos) {
      const p = a.rel.split('/'), n = p[p.length - 1].toLowerCase();
      if (!porNome.has(n)) porNome.set(n, []);
      porNome.get(n).push(p);
    }
    const relDoArquivo = (partes) => {
      const ps = partes.map(x => String(x).toLowerCase());
      const cands = porNome.get(ps[ps.length - 1]) || [];
      let melhor = null, nMelhor = 0, empate = false;
      for (const c of cands) {
        let k = 0; while (k < c.length && k < ps.length && c[c.length - 1 - k].toLowerCase() === ps[ps.length - 1 - k]) k++;
        if (k > nMelhor) { melhor = c; nMelhor = k; empate = false; } else if (k === nMelhor) empate = true;
      }
      return melhor && !empate ? melhor.join('/') : (cands.length > 1 ? undefined : null);
    };
    const mudancas = [], erros = [], foraDoJogo = [], deFora = [];
    let arquivosLidos = 0, novas = 0, conflitos = 0, iguais = 0, ocultas = 0;
    const vistos = new Set();
    for (const a of arquivos) {
      const nome = a.partes.join('/');
      const rel = relDoArquivo(a.partes);
      if (rel === undefined) { erros.push(`${nome}: há mais de um arquivo do jogo com esse nome — envie dentro das pastas do jogo`); continue; }
      if (!rel) { foraDoJogo.push(nome); continue; }
      let textos;
      try { textos = S.arvore.textosDeBuffer(rel, a.dados); } catch (e) { erros.push(`${nome}: ${e.message}`); continue; }
      let usado = false;
      for (const [vpath, ents] of textos) {
        if (!fontes.has(vpath) && !fontes.has(vpath.split('::')[0])) continue;
        let motivo = null;
        try { motivo = typeof cfg.ignorarNaImportacao === 'function' ? cfg.ignorarNaImportacao(vpath) : null; } catch {}
        if (motivo) { deFora.push(`${vpath}: ${motivo}`); usado = true; continue; }
        let orig;
        try { orig = new Map(S.arvore.textosDe(vpath).entradas.map(e => [e.id, e.texto])); } catch (e) { erros.push(`${nome}: ${e.message}`); continue; }
        usado = true;
        let semPar = 0;
        for (const x of ents) {
          if (!orig.has(x.id)) { semPar++; continue; }
          if (x.texto === orig.get(x.id)) continue;
          const k = vpath + '|' + x.id;
          if (vistos.has(k)) continue; vistos.add(k);
          const e = porK.get(k);
          if (!e) { ocultas++; continue; }                     // mensagem que a aba Textos não mostra (só códigos, cópia repetida)
          if (e.traducao === x.texto) { iguais++; continue; }
          const conflito = !!e.traducao;
          mudancas.push({ k, vpath, id: x.id, texto: x.texto, status: 'traduzido', conflito });
          if (conflito) conflitos++; else novas++;
        }
        if (semPar) erros.push(`${vpath}: ${semPar} mensagem(ns) que o original não tem (ficaram de fora)`);
      }
      if (usado) arquivosLidos++; else if (!textos.size) erros.push(`${nome}: não consegui ler os textos deste arquivo`);
      else foraDoJogo.push(nome + ' (não é um arquivo da aba Textos)');
    }
    const exemplo = (m) => ({ id: `${m.vpath.split('/').pop()} › ${m.id}`, original: porK.get(m.k).original, antes: porK.get(m.k).traducao, texto: m.texto });
    return { lidos: arquivos.length, arquivosLidos, novas, conflitos, iguais, ocultas, erros, foraDoJogo, deFora, mudancas,
      exemplos: mudancas.filter(m => !m.conflito).slice(0, 5).map(exemplo), exemplosConflito: mudancas.filter(m => m.conflito).slice(0, 5).map(exemplo) };
  }
  // conflitos: 'manter' (fica a tradução do projeto) | 'usar' (vale a do arquivo)
  function textosArquivosAplicar(mudancas, { conflitos = 'manter' } = {}) {
    return textosAplicar(mudancas.filter(m => !m.conflito || conflitos === 'usar'));
  }

  // ---------------- áudios ----------------
  const pastaDoAudio = (L, it) => {
    const g = L.grupos.find(x => x.id === it.grupo);
    return [nomeSeguro(g ? g.nome : it.grupo), ...(it.filtro ? [nomeSeguro(it.filtro)] : [])];
  };
  // qual: 'original' | 'dublagem' · formato: 'wav' | 'mp3'
  async function audiosExportar({ pasta, escopo, qual, formato }, progresso) {
    const L = S.exigirAudios().listar();
    const itens = L.itens.filter(i => !i.erro && (!escopo || i.grupo === escopo) && (qual !== 'dublagem' || i.dub));
    cancelar = false;
    let feitos = 0; const erros = [];
    for (let k = 0; k < itens.length; k++) {
      if (cancelado()) break;
      const it = itens[k];
      progresso({ texto: qual === 'dublagem' ? 'Exportando as dublagens…' : 'Exportando os áudios…', atual: k, total: itens.length, arquivo: it.nome });
      await pausa();
      try {
        const r = S.audioExportar(it.vpaths[0], formato, qual);
        const dir = path.join(pasta, ...pastaDoAudio(L, it));
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, nomeSeguro(it.nome) + '.' + r.ext), r.dados);
        feitos++;
      } catch (e) { erros.push(`${it.nome}: ${e.message}`); }
    }
    return { feitos, total: itens.length, erros, cancelado: cancelado(), pasta };
  }
  const EXT_AUDIO = /\.(wav|ogg|mp3|flac|m4a|opus|webm|aac)$/i;
  function listarArquivos(pasta, filtro) {
    const r = [];
    const andar = (d) => { let es; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; } for (const e of es) { const p = path.join(d, e.name); if (e.isDirectory()) andar(p); else if (filtro.test(e.name)) r.push(p); } };
    andar(pasta);
    return r.sort();
  }
  // liga cada arquivo da pasta a um áudio pelo nome (sem a extensão, sem diferenciar maiúsculas)
  function audiosPrevia({ pasta }) {
    const L = S.exigirAudios().listar();
    const porNome = new Map();
    for (const it of L.itens) if (!it.erro) porNome.set(it.nome.toLowerCase(), it);
    const ligados = [], naoReconhecidos = [], repetidos = [], usados = new Map();
    for (const c of listarArquivos(pasta, EXT_AUDIO)) {
      const nome = path.basename(c).replace(/\.[^.]+$/, '').toLowerCase();
      const it = porNome.get(nome);
      if (!it) { naoReconhecidos.push(path.relative(pasta, c)); continue; }
      if (it.problema || !it.patchavel) { naoReconhecidos.push(`${path.relative(pasta, c)} (${it.problema || 'fora do LayeredFS'})`); continue; }
      if (usados.has(it.id)) { repetidos.push(path.relative(pasta, c)); continue; }
      usados.set(it.id, c);
      ligados.push({ caminho: c, relativo: path.relative(pasta, c), id: it.id, nome: it.nome, vpaths: it.vpaths, taxa: it.taxa, canais: it.canais, duracao: it.duracao, substitui: !!it.dub });
    }
    return { ligados, naoReconhecidos, repetidos, novos: ligados.filter(x => !x.substitui).length, substituidos: ligados.filter(x => x.substitui).length };
  }

  // ---------------- imagens ----------------
  // caminho de exportação: arquivo com uma textura -> <caminho sem extensão>.png; com várias -> <caminho sem extensão>/<textura>.png
  const baseDoArquivo = (vpath) => vpath.split('::').map(p => p.replace(/\.[^./]+$/, '')).join('/').split('/').map(x => nomeSeguro(x)).join(path.sep);
  async function imagensExportar({ pasta, escopo, quais }, progresso) {
    const I = S.exigirImagens();
    const arqs = I.listar().arquivos.filter(a => (!escopo || a.grupo === escopo) && (quais !== 'pendentes' || a.pendentes));
    cancelar = false;
    let feitos = 0, arquivos = 0; const erros = [];
    for (let k = 0; k < arqs.length; k++) {
      if (cancelado()) break;
      const a = arqs[k];
      progresso({ texto: 'Exportando as imagens…', atual: k, total: arqs.length, arquivo: a.vpath });
      await pausa();
      let ts;
      try { ts = I.texturas(a.vpath).texturas; } catch (e) { erros.push(`${a.vpath}: ${e.message}`); continue; }
      if (quais === 'pendentes') ts = ts.filter(t => t.status === 'pendente');
      const unica = I.texturas(a.vpath).texturas.length === 1;
      let algum = false;
      for (const t of ts) {
        if (t.problema) { erros.push(`${a.vpath} (${t.nome}): ${t.problema}`); continue; }
        try {
          const buf = S.arvore.imagemPng(a.vpath, t.i, t.status === 'editada' ? 'editada' : 'original');
          const destino = unica ? path.join(pasta, baseDoArquivo(a.vpath) + '.png') : path.join(pasta, baseDoArquivo(a.vpath), nomeSeguro(t.nome, 'textura_' + t.i) + '.png');
          fs.mkdirSync(path.dirname(destino), { recursive: true });
          fs.writeFileSync(destino, buf);
          feitos++; algum = true;
        } catch (e) { erros.push(`${a.vpath} (${t.nome}): ${e.message}`); }
        if (feitos % 16 === 0) await pausa();
      }
      if (algum) arquivos++;
    }
    return { feitos, arquivos, erros, cancelado: cancelado(), pasta };
  }
  // confere uma pasta com PNGs na mesma estrutura da exportação
  async function imagensPrevia({ pasta }, progresso) {
    const I = S.exigirImagens();
    const arqs = I.listar().arquivos;
    const porBase = new Map(arqs.map(a => [baseDoArquivo(a.vpath).toLowerCase(), a]));
    const pngs = listarArquivos(pasta, /\.png$/i);
    cancelar = false;
    const mudancas = [], erros = [], naoReconhecidos = [];
    let iguais = 0, novas = 0, alteradas = 0;
    const texturasDe = new Map();
    for (let k = 0; k < pngs.length; k++) {
      if (cancelado()) break;
      const c = pngs[k], rel = path.relative(pasta, c);
      if (k % 8 === 0) { progresso({ texto: 'Conferindo as imagens…', atual: k, total: pngs.length, arquivo: rel }); await pausa(); }
      const semExt = rel.replace(/\.png$/i, '').toLowerCase();
      let a = porBase.get(semExt), nomeTex = null;
      if (!a) { a = porBase.get(path.dirname(semExt)); nomeTex = path.basename(semExt); }
      if (!a) { naoReconhecidos.push(rel); continue; }
      if (!texturasDe.has(a.vpath)) { try { texturasDe.set(a.vpath, I.texturas(a.vpath)); } catch (e) { erros.push(`${rel}: ${e.message}`); texturasDe.set(a.vpath, null); } }
      const info = texturasDe.get(a.vpath); if (!info) continue;
      const t = nomeTex == null ? (info.texturas.length === 1 ? info.texturas[0] : null) : info.texturas.find(x => nomeSeguro(x.nome).toLowerCase() === nomeTex);
      if (!t) { naoReconhecidos.push(rel); continue; }
      if (!info.patchavel) { erros.push(`${rel}: o arquivo fica fora do LayeredFS`); continue; }
      try {
        const buf = fs.readFileSync(c);
        const r = S.arvore.conferirImagem(a.vpath, t.i, buf);
        if (r.igual) { iguais++; continue; }          // igual ao original: não mexe (nem desfaz edição)
        if (t.status === 'editada') { const atual = S.arvore.imagemPng(a.vpath, t.i, 'editada'); if (atual && png.lerPng(atual).rgba.equals(png.lerPng(buf).rgba)) { iguais++; continue; } alteradas++; }
        else novas++;
        mudancas.push({ caminho: c, relativo: rel, vpath: a.vpath, i: t.i, nome: t.nome, avisos: r.avisos.filter(x => !/igual à original/.test(x)) });
      } catch (e) { erros.push(`${rel}: ${e.message}`); }
    }
    return { pngs: pngs.length, novas, alteradas, iguais, erros, naoReconhecidos, mudancas, cancelado: cancelado() };
  }
  async function imagensAplicar(mudancas, progresso) {
    cancelar = false;
    let feitas = 0; const erros = [];
    for (let k = 0; k < mudancas.length; k++) {
      if (cancelado()) break;
      const m = mudancas[k];
      progresso({ texto: 'Importando as imagens…', atual: k, total: mudancas.length, arquivo: m.relativo });
      await pausa();
      try { S.arvore.importarImagem(m.vpath, m.i, fs.readFileSync(m.caminho)); feitas++; }
      catch (e) { erros.push(`${m.relativo}: ${e.message}`); }
    }
    log(`Importar imagens: ${feitas} importada(s), ${erros.length} erro(s).`);
    return { feitas, erros, cancelado: cancelado() };
  }

  // ---------------- planilha do plugin ----------------
  function planilhaPlugin() {
    const p = S.plugin && S.plugin.modulo.ferramentas && S.plugin.modulo.ferramentas.planilhaXlsx;
    if (!p || typeof p.gerar !== 'function') throw new Error('O plugin deste jogo não tem planilha.');
    const abas = p.gerar({
      textos: S.textos ? S.textos.listar() : null,
      audios: S.audios ? S.audios.listarCatalogo() : null,
    });
    if (!abas || !abas.length) throw new Error('A planilha ficou vazia.');
    const jogo = (S.projeto.dados.jogo.nome || S.projeto.dados.jogo.titleId);
    return { nome: nomeSeguro(`${jogo} - ${p.nome || 'planilha'}`) + '.xlsx', dados: gravarXlsx(abas, `${jogo} — ${p.nome || 'planilha'}`), abas: abas.map(a => ({ nome: a.nome, linhas: a.linhas.length })) };
  }

  return {
    formatosTexto, formatoTexto, textosExportar, textosPrevia, textosAplicar, textosArquivosPrevia, textosArquivosAplicar,
    audiosExportar, audiosPrevia,
    imagensExportar, imagensPrevia, imagensAplicar,
    planilhaPlugin, cancelar: () => { cancelar = true; },
  };
}

module.exports = { criar, PADRAO, nomeSeguro };
