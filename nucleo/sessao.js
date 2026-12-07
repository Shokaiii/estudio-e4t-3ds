// Sessão: o projeto aberto junto com o que ele usa (regra das pastas, plugin e módulos).
// O main.js só repassa para cá o que a interface pede.
'use strict';
const fs = require('fs');
const path = require('path');
const jogo = require('./jogo');
const pastasLib = require('./pastas');
const modulosLib = require('./modulos');
const patch = require('./patch');
const arvoreLib = require('./arvore');
const textosLib = require('./textos');
const audiosLib = require('./audios');
const imagensLib = require('./imagens');
const ferramentasLib = require('./ferramentas');
const wav = require('../modulos/lib/wav');
const png = require('../modulos/lib/png');
const { gravarMp3 } = require('../modulos/lib/mp3');
const { Projeto, EXTENSAO } = require('./projeto');

// Partes do plugin que a interface pode receber (sem funções).
function infoPlugin(p) {
  if (!p) return null;
  const m = p.modulo;
  const configuracoes = (Array.isArray(m.configuracoes) ? m.configuracoes : []).filter(c => c && c.id).map(c => ({
    id: String(c.id), nome: String(c.nome || c.id), tipo: ['opcoes', 'booleano', 'texto', 'numero'].includes(c.tipo) ? c.tipo : 'texto',
    descricao: c.descricao ? String(c.descricao) : '', padrao: c.padrao ?? null,
    opcoes: Array.isArray(c.opcoes) ? c.opcoes.map(o => typeof o === 'object' ? { valor: o.valor, nome: String(o.nome ?? o.valor) } : { valor: o, nome: String(o) }) : [],
  }));
  let ajuda = [];
  if (typeof m.ajuda === 'string') ajuda = [{ titulo: p.info.nome, texto: m.ajuda }];
  else if (Array.isArray(m.ajuda)) ajuda = m.ajuda.filter(a => a && (a.texto || a.tabela)).map(a => {
    const item = { titulo: String(a.titulo || ''), texto: String(a.texto || '') };
    // tabela opcional: { colunas: [texto], linhas: [[texto]] }
    const t = a.tabela;
    if (t && Array.isArray(t.colunas) && Array.isArray(t.linhas))
      item.tabela = { colunas: t.colunas.map(String), linhas: t.linhas.filter(Array.isArray).map(l => l.map(c => String(c ?? ''))) };
    return item;
  });
  const t = m.textos || null;
  const previa = t && t.previa && t.previa.script ? ['plugins', p.info.pasta === '.' ? '' : p.info.pasta, t.previa.script].filter(Boolean).join('/') : null;
  return {
    ...p.info,
    previa,
    abas: { arquivos: true, textos: !!m.textos, imagens: !!m.imagens, audios: !!m.audios },
    ferramentas: {
      planilhaXlsx: !!(m.ferramentas && m.ferramentas.planilhaXlsx && typeof m.ferramentas.planilhaXlsx.gerar === 'function'),
      planilhaImportar: !!(m.ferramentas && m.ferramentas.planilhaXlsx && typeof m.ferramentas.planilhaXlsx.importar === 'function'),
      nomePlanilha: m.ferramentas && m.ferramentas.planilhaXlsx && m.ferramentas.planilhaXlsx.nome ? String(m.ferramentas.planilhaXlsx.nome) : 'Planilha .xlsx',
    },
    configuracoes, ajuda,
  };
}

class Sessao {
  constructor({ raiz, plugins, programa, log = () => {} }) {
    this.raiz = raiz; this.plugins = plugins; this.programa = programa; this.log = log;
    this.projeto = null; this.pastas = null; this.plugin = null; this.modulos = null;
    this.aoSalvar = null; this.aoErro = null;
    this.verificando = null;   // { cancelar: bool }
  }

  // ---------- abrir / criar / fechar ----------
  criar(d) {
    const nome = String(d.nome || '').trim().replace(/\.e4t$/i, '');
    if (!nome) throw new Error('Dê um nome ao arquivo do projeto.');
    if (/[<>:"/\\|?*\x00-\x1F]/.test(nome) || /[. ]$/.test(nome)) throw new Error('O nome do projeto tem caracteres que o Windows não aceita (< > : " / \\ | ? *).');
    if (!d.pastaProjeto) throw new Error('Escolha a pasta onde vai ficar o arquivo do projeto.');
    const info = jogo.lerInfo(d.pastaJogo);
    const p = this.plugins.paraTitleId(info.titleId);
    const novo = Projeto.criar({ arquivo: path.join(d.pastaProjeto, nome + EXTENSAO), pastaJogo: d.pastaJogo, pastaPatch: d.pastaPatch, plugin: p && p.info, programa: this.programa });
    this.log('Projeto criado:', novo.arquivo);
    return this.usar(novo);
  }

  abrir(arquivo) {
    if (!arquivo || path.extname(arquivo).toLowerCase() !== EXTENSAO) throw new Error('Escolha um arquivo de projeto (.e4t).');
    return this.usar(Projeto.abrir(arquivo));
  }

  usar(projeto) {
    this.fechar();
    this.projeto = projeto;
    projeto.aoSalvar = (r) => { if (this.aoSalvar) this.aoSalvar(r); };
    projeto.aoErro = (e) => { this.log('Erro no salvamento automático:', e); if (this.aoErro) this.aoErro(e); };
    // plugin escolhido pelo Title ID (pode ter sido instalado ou removido depois que o projeto foi criado)
    this.plugin = this.plugins.paraTitleId(projeto.titleId);
    const atual = this.plugin ? { id: this.plugin.info.id, nome: this.plugin.info.nome, versao: this.plugin.info.versao } : null;
    if (JSON.stringify(atual) !== JSON.stringify(projeto.dados.plugin)) projeto.alterar(d => { d.plugin = atual; });
    this.modulos = modulosLib.criar({ pasta: path.join(this.raiz, 'modulos'), plugin: this.plugin && this.plugin.modulo });
    this.prepararPastas();
    this.log('Projeto aberto:', projeto.arquivo, projeto.titleId, atual ? 'plugin ' + atual.id : 'modo genérico');
    return this.estado();
  }

  // Monta a regra das pastas e incorpora o patch existente (só com as duas pastas no lugar).
  prepararPastas() {
    const p = this.projeto;
    this.pastas = null; this.incorporacao = null; this.arvore = null; this.textos = null; this.audios = null; this.imagens = null;
    if (p.pastasFaltando().length) return;
    this.pastas = pastasLib.criar({ jogo: p.dados.pastas.jogo, patch: p.dados.pastas.patch, titleId: p.titleId });
    // manipulador geral dos arquivos do jogo (usa os módulos de formato); entra depois dos do plugin
    const pastas = this.pastas;
    this.arvore = arvoreLib.criar({ projeto: p, pastas, modulos: this.modulos,
      opcoesTexto: () => ({ lerOriginal: (rel) => pastas.lerOriginal(rel), existeOriginal: (rel) => pastas.existeOriginal(rel), projeto: p }),
      repeticoes: (vpath, id) => (this.textos ? this.textos.repeticoes(vpath, id) : []),
      copiasImagem: (vpath) => (this.imagens ? this.imagens.copias(vpath) : []),
      // onde fica a fonte usada por um layout (quando não está no mesmo pacote): o plugin pode dizer
      fonteLayout: (vpath, nome) => (this.plugin && typeof this.plugin.modulo.fonteLayout === 'function' ? this.plugin.modulo.fonteLayout(vpath, nome) : null) });
    this.modulos.adicionarManipulador(this.arvore.manipulador);
    this.audios = this.plugin && this.plugin.modulo.audios ? audiosLib.criar({ arvore: this.arvore, pastas, plugin: this.plugin.modulo, log: this.log }) : null;
    this.imagens = this.plugin && this.plugin.modulo.imagens ? imagensLib.criar({ arvore: this.arvore, pastas, plugin: this.plugin.modulo, modulos: this.modulos, projeto: this.projeto }) : null;
    this.textos = textosLib.criar({ arvore: this.arvore, plugin: this.plugin && this.plugin.modulo, audios: this.audios, log: this.log });
    this.incorporacao = patch.incorporar({ projeto: p, pastas: this.pastas, modulos: this.modulos });
    const inc = this.incorporacao;
    // o plugin pode preparar o projeto (ex.: ACNL preenche a tabela de artigos em português uma vez)
    if (this.plugin && typeof this.plugin.modulo.aoAbrir === 'function') {
      try {
        const arvore = this.arvore;
        this.plugin.modulo.aoAbrir({
          projeto: p, existeOriginal: (rel) => pastas.existeOriginal(rel),
          textos: { salvar: (vpath, alteracoes) => arvore.salvarTexto(vpath, alteracoes), edicoes: (vpath) => arvore.textosDe(vpath).edicoes },
          // imagens editadas (o plugin pode deixar uma edição pronta, ex.: os caracteres novos da fonte)
          imagens: { importar: (vpath, i, pngBuf) => arvore.importarImagem(vpath, i, pngBuf),
            editada: (vpath, i) => { try { return arvore.imagemPng(vpath, i, 'editada'); } catch { return null; } } },
          // bytes de um arquivo do jogo, também de dentro de pacotes (já sem compressão)
          ler: (vpath) => arvore.resolver(vpath).bytes,
          marca: (chave, valor) => { const m = p.dados.marcasPlugin || {}; if (valor === undefined) return m[chave]; p.alterar(dd => { dd.marcasPlugin = { ...(dd.marcasPlugin || {}), [chave]: valor }; }); return valor; },
        });
      } catch (e) { this.log('Plugin (aoAbrir):', e); }
    }
    if (inc.importados.length || inc.erros.length) this.log(`Patch existente: ${inc.importados.length} incorporado(s), ${inc.externos.length} intocado(s)` + (inc.erros.length ? `, erros: ${inc.erros.map(e => e.rel + ' — ' + e.erro).join('; ')}` : ''));
  }

  fechar() {
    if (this.verificando) this.verificando.cancelar = true;
    if (!this.projeto) return;
    try { this.projeto.fechar(); } catch (e) { this.log('Erro ao salvar o projeto ao fechar:', e); }
    this.log('Projeto fechado:', this.projeto.arquivo);
    this.projeto = null; this.pastas = null; this.plugin = null; this.modulos = null; this.arvore = null;
  }

  exigir() { if (!this.projeto) throw new Error('Nenhum projeto aberto.'); return this.projeto; }
  exigirArvore() { this.exigirPastas(); return this.arvore; }
  exigirPastas() { this.exigir(); if (!this.pastas) throw new Error('As pastas do projeto não estão no lugar. Localize-as primeiro.'); return this.pastas; }
  get pendente() { return !!(this.projeto && this.projeto.dados.patch.pendente); }

  // ---------- estado para a interface ----------
  estado() {
    const p = this.projeto; if (!p) return null;
    let icone = null; try { const b = p.ler('icone.png'); icone = b ? 'data:image/png;base64,' + b.toString('base64') : null; } catch {}
    const r = p.resumo();
    const plugin = infoPlugin(this.plugin);
    const configPlugin = {};
    if (plugin) for (const c of plugin.configuracoes) configPlugin[c.id] = c.id in p.dados.configPlugin ? p.dados.configPlugin[c.id] : c.padrao;
    return {
      ...r, icone, plugin, configPlugin,
      abas: plugin ? plugin.abas : { arquivos: true, textos: false, imagens: false, audios: false },
      faltando: p.pastasFaltando(),
      pastaTitulo: path.join(p.dados.pastas.patch || '', p.titleId),
      gerenciados: Object.keys(p.dados.arquivos).length,
      noPatch: Object.keys(p.dados.patch.gerados).length,
      externos: p.dados.patch.externos,
      incorporados: this.incorporacao ? this.incorporacao.importados.length : 0,
      modulos: this.modulos ? this.modulos.lista.map(m => ({ id: m.id, nome: m.nome || m.id, tipo: m.tipo || 'manipulador', origem: m.origem })) : [],
      editados: Object.keys(p.dados.edicoes).length,
    };
  }

  // ---------- pastas e configurações ----------
  mudarPasta(qual, nova) {
    const p = this.exigir();
    const antes = p.dados.pastas[qual];
    p.mudarPasta(qual, nova);
    // pasta de patch nova: o que foi gerado ficou na pasta antiga; o próximo SALVAR gera tudo de novo
    if (qual === 'patch' && antes && !pastasLib.mesma(antes, nova)) {
      p.alterar(d => { d.patch.gerados = {}; d.patch.externos = []; if (Object.keys(d.arquivos).length) d.patch.pendente = true; });
    }
    p.salvarAgora();
    this.prepararPastas();
    this.log(`Pasta "${qual}" alterada:`, nova);
    return this.estado();
  }

  mudarConfig(parcial) {
    const p = this.exigir();
    p.alterar(d => { if ('verificarAoAbrir' in parcial) d.config.verificarAoAbrir = !!parcial.verificarAoAbrir; });
    return this.estado();
  }

  mudarConfigPlugin(id, valor) {
    const p = this.exigir();
    const def = infoPlugin(this.plugin);
    const c = def && def.configuracoes.find(x => x.id === id);
    if (!c) throw new Error('Configuração desconhecida: ' + id);
    if (c.tipo === 'booleano') valor = !!valor;
    else if (c.tipo === 'numero') { valor = Number(valor); if (!Number.isFinite(valor)) throw new Error('Valor inválido.'); }
    else if (c.tipo === 'opcoes' && !c.opcoes.some(o => o.valor === valor)) throw new Error('Opção inválida.');
    else if (c.tipo === 'texto') valor = String(valor ?? '');
    p.alterar(d => { d.configPlugin[id] = valor; });
    // a configuração pode mudar o que é gerado (ex.: idioma substituído)
    if (Object.keys(p.dados.arquivos).length) p.marcarPendente();
    const m = this.plugin && this.plugin.modulo;
    if (m && typeof m.aoMudarConfiguracao === 'function') { try { m.aoMudarConfiguracao(id, valor, { projeto: p }); } catch (e) { this.log('Plugin, aoMudarConfiguracao:', e); } }
    // o que os módulos leem pode depender da configuração (ex.: idioma mostrado como original)
    if (this.arvore) this.arvore.limparCache();
    return this.estado();
  }

  // ---------- aba Arquivos ----------
  arquivosListar() { return this.exigirArvore().listarJogo(); }
  arquivoAbrir(vpath) { return this.exigirArvore().abrir(vpath); }
  arquivoBytes(vpath, inicio, tamanho, aberto) { return this.exigirArvore().bytes(vpath, inicio, tamanho, aberto); }
  textoSalvar(vpath, alteracoes) { const r = this.exigirArvore().salvarTexto(vpath, alteracoes); return { ...r, arquivo: this.arvore.abrir(vpath), estado: this.estado() }; }
  // medidas de um painel de layout (largura, X, Y); valores null = volta ao original
  painelSalvar(vpath, id, valores) { const r = this.exigirArvore().salvarPainel(String(vpath), String(id), valores); return { ...r, arquivo: this.arvore.abrir(vpath), estado: this.estado() }; }
  imagemPng(vpath, i, qual) {
    // 'ref:k' = a mesma textura na referência k (ex.: o patch em inglês)
    if (/^ref:\d+$/.test(String(qual))) return this.exigirImagens().referenciaPng(vpath, i, String(qual).slice(4));
    return this.exigirArvore().imagemPng(vpath, i, qual);
  }
  imagemImportar(vpath, i, pngBuf) { const r = this.exigirArvore().importarImagem(vpath, i, pngBuf); return { ...r, arquivo: this.arvore.abrir(vpath), estado: this.estado() }; }
  imagemDesfazer(vpath, i) { this.exigirArvore().desfazerImagem(vpath, i); return { arquivo: this.arvore.abrir(vpath), estado: this.estado() }; }
  desfazerArquivo(vpath) { const n = this.exigirArvore().desfazer(vpath); return { desfeitos: n, arquivo: this.arvore.abrir(vpath), estado: this.estado() }; }

  // ---------- aba Textos ----------
  exigirTextos() { this.exigirArvore(); if (!this.textos) throw new Error('Este projeto não tem a aba Textos.'); return this.textos; }
  textosListar() { return this.exigirTextos().listar(); }
  textosResumo() { return this.exigirTextos().resumo(); }
  textosReferencias(vpath, id) { return this.exigirTextos().referencias(String(vpath), String(id)); }
  // valor: texto | null | { texto, status }
  textoDefinir(vpath, id, valor) {
    const r = this.exigirArvore().salvarTexto(vpath, { [id]: valor });
    const e = r.entradas[id];
    return { erro: r.erros.length ? r.erros[0].erro : null, traducao: e ? e.texto : (e === null ? null : undefined), status: e ? e.status : 'pendente', ...this.estadoLeve() };
  }
  estadoLeve() { const p = this.projeto; return p ? { pendente: !!p.dados.patch.pendente, salvo: p.dados.salvo } : {}; }
  // recursos para a prévia do plugin (fonte, peças do balão, retratos...)
  previaRecurso(nome, args) {
    this.exigirArvore();
    const t = this.plugin && this.plugin.modulo.textos;
    if (!t || !t.previa || typeof t.previa.recurso !== 'function') throw new Error('O plugin não tem prévia.');
    const pastas = this.pastas;
    const arvore = this.arvore;
    return t.previa.recurso(String(nome), Array.isArray(args) ? args : [], {
      lerOriginal: (rel) => pastas.lerOriginal(rel), existeOriginal: (rel) => pastas.existeOriginal(rel),
      // textura editada no projeto (aba Imagens) -> { W, H, rgba } ou null
      texturaEditada: (vpath, i) => { try { const b = arvore.imagemPng(vpath, i, 'editada'); return b ? png.lerPng(b) : null; } catch { return null; } },
      listar: (dir) => { const p = pastas.original(dir); return fs.existsSync(p) ? fs.readdirSync(p) : []; },
      // bytes originais de um arquivo do jogo, também de dentro de pacotes (já sem compressão)
      ler: (vpath) => arvore.resolver(vpath).bytes,
      // medidas de painéis mudadas à mão no projeto: { <id>: { largura?, x?, y? } }
      paineisEditados: (vpath) => { try { return arvore.paineisDe(vpath); } catch { return {}; } },
    });
  }

  // ---------- menu Ferramentas ----------
  get ferramentas() { this.exigirArvore(); if (!this._ferr || this._ferrDe !== this.arvore) { this._ferr = ferramentasLib.criar({ sessao: this, log: this.log }); this._ferrDe = this.arvore; } return this._ferr; }

  // grupos de cada aba (para as janelas do menu Ferramentas)
  gruposDasAbas() {
    const m = (this.plugin && this.plugin.modulo) || {};
    const gs = (c, padrao) => (c && Array.isArray(c.grupos) && c.grupos.length ? c.grupos : padrao).map(g => ({ id: String(g.id), nome: String(g.nome || g.id) }));
    return { textos: m.textos ? gs(m.textos, [{ id: 'textos', nome: 'Textos' }]) : [], audios: m.audios ? gs(m.audios, [{ id: 'audios', nome: 'Áudios' }]) : [], imagens: m.imagens ? gs(m.imagens, [{ id: 'imagens', nome: 'Imagens' }]) : [] };
  }

  // ---------- imagens (aba Imagens) ----------
  exigirImagens() { this.exigirArvore(); if (!this.imagens) throw new Error('Este projeto não tem a aba Imagens.'); return this.imagens; }
  imagensListar() { return this.exigirImagens().listar(); }
  imagensTexturas(vpath) { return this.exigirImagens().texturas(vpath); }
  imagensMarcar(vpath, lista, pendente) { return { ...this.exigirImagens().marcar(vpath, lista, pendente), ...this.estadoLeve() }; }
  // porcentagens das abas (null = a aba não existe ou não há o que contar)
  porcentagens() {
    const r = { textos: null, imagens: null, audios: null };
    try { if (this.textos && this.plugin && this.plugin.modulo.textos) r.textos = this.textos.resumo().porcentagem; } catch {}
    try { if (this.imagens) r.imagens = this.imagens.resumo().porcentagem; } catch {}
    try { if (this.audios) r.audios = this.audios.resumoRapido().porcentagem; } catch {}
    return r;
  }

  // ---------- áudios (aba Áudios, aba Arquivos e vozes da aba Textos) ----------
  exigirAudios() { this.exigirArvore(); if (!this.audios) throw new Error('Este projeto não tem a aba Áudios.'); return this.audios; }
  audiosListar() { return this.exigirAudios().listar(); }
  audioInfo(vpath) { return this.exigirArvore().audioInfo(vpath); }
  // WAV para tocar: 'original', 'dublagem' ou 'jogo'
  audioWav(vpath, qual) { return this.exigirArvore().audioWav(vpath, qual); }
  // wavBuf já convertido pela interface; vale para todos os vpaths (o mesmo som em vários pacotes)
  audioDublar(vpaths, wavBuf, arquivo) {
    const a = this.exigirArvore(); let dub = null;
    for (const v of [].concat(vpaths)) dub = a.definirDublagem(v, wavBuf, arquivo);
    return { dub, ...this.estadoLeve() };
  }
  audioAjustar(vpaths, mudancas) {
    const a = this.exigirArvore(); let dub = null;
    for (const v of [].concat(vpaths)) dub = a.ajustarDublagem(v, mudancas);
    return { dub, ...this.estadoLeve() };
  }
  audioDesfazer(vpaths) {
    const a = this.exigirArvore(); let n = 0;
    for (const v of [].concat(vpaths)) n += a.desfazer(v);
    return { desfeitos: n, ...this.estadoLeve() };
  }
  // arquivo exportado: { dados, ext }
  audioExportar(vpath, formato, qual = 'original') {
    const a = this.exigirArvore().audioDecodificado(vpath, qual);
    if (!a) throw new Error('Não há dublagem para exportar.');
    return formato === 'mp3' ? { dados: gravarMp3(a), ext: 'mp3' } : { dados: wav.gravarWav(a), ext: 'wav' };
  }

  // ---------- SALVAR ----------
  // progresso({ texto, atual, total, arquivo }) — a conversão das dublagens pode demorar
  async salvarPatch(progresso = () => {}) {
    const p = this.exigir();
    const pastas = this.exigirPastas();
    const conv = await this.arvore.prepararAudios(x => progresso({ texto: 'Convertendo as dublagens para o formato do jogo…', ...x }));
    progresso({ texto: 'Gravando a pasta de patch…', atual: 0, total: 0, arquivo: '' });
    await new Promise(r => setImmediate(r));
    const r = patch.salvar({ projeto: p, pastas, modulos: this.modulos });
    for (const e of conv.erros) if (!r.erros.some(x => x.rel === arvoreLib.relDe(e.vpath))) r.erros.push({ rel: e.vpath, erro: e.erro });
    if (conv.convertidos) this.log(`SALVAR: ${conv.convertidos} dublagem(ns) convertida(s).`);
    // avisos do plugin sobre o patch gerado (ex.: no ACNL, a tradução fora da parte em inglês)
    const mp = this.plugin && this.plugin.modulo;
    if (mp && typeof mp.avisosDoPatch === 'function') { try { r.avisos.push(...(mp.avisosDoPatch({ projeto: p, gravados: r.gravados }) || []).map(String)); } catch {} }
    this.log(`SALVAR: ${r.gravados.length} gravado(s), ${r.apagados.length} apagado(s), ${r.iguais} sem mudança` + (r.erros.length ? `, ${r.erros.length} erro(s): ` + r.erros.map(e => e.rel + ' — ' + e.erro).join('; ') : '') + (r.avisos.length ? `, avisos: ${r.avisos.join('; ')}` : ''));
    return { ...r, estado: this.estado() };
  }

  // ---------- verificação ao abrir ----------
  async verificar(progresso) {
    const p = this.exigir();
    const pastas = this.exigirPastas();
    const controle = { cancelar: false };
    this.verificando = controle;
    try {
      const r = await patch.verificar({ projeto: p, pastas, modulos: this.modulos, lerInfo: jogo.lerInfo, progresso, cancelado: () => controle.cancelar || this.projeto !== p });
      this.log(`Verificação: ${r.interrompida ? 'interrompida' : 'concluída'}, ${r.arquivosJogo} arquivos no jogo, ${r.problemas.length} problema(s).`);
      return { ...r, estado: this.projeto === p ? this.estado() : null };
    } finally { if (this.verificando === controle) this.verificando = null; }
  }
  cancelarVerificacao() { if (this.verificando) this.verificando.cancelar = true; return true; }
}

module.exports = { Sessao, infoPlugin };
