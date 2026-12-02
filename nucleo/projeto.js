// Arquivo de projeto (.e4t): um pacote ZIP com outra extensão.
//   projeto.json   versão do formato, jogo, plugin, pastas, configurações e andamento
//   icone.png      ícone do jogo (do SMDH), para a lista de recentes
//   textos\ imagens\ audios\   conteúdo da tradução (próximas etapas)
// Salvamento automático: cada alteração agenda uma gravação. Na gravação, o pacote novo é escrito num
// arquivo temporário; a versão anterior vira "<nome>.e4t.bak" e o temporário assume o nome do projeto.
// Entradas que não mudaram são copiadas do pacote anterior sem recompactar.
'use strict';
const fs = require('fs');
const path = require('path');
const zip = require('./zip');
const { Worker } = require('worker_threads');
const jogo = require('./jogo');
const { validarSeparacao, dentro } = require('./pastas');

const FORMATO = 'EstudioE4T3DS';
const VERSAO_FORMATO = 1;
const EXTENSAO = '.e4t';
const ESPERA_SALVAR = 800;          // ms entre a última alteração e a gravação automática

const agora = () => new Date().toISOString();

function lerJson(z) {
  if (!z.tem('projeto.json')) throw new Error('Este arquivo não é um projeto do Estúdio E4T 3DS (falta projeto.json).');
  let d;
  try { d = JSON.parse(z.ler('projeto.json').toString('utf8')); } catch (e) { throw new Error('projeto.json ilegível: ' + e.message); }
  if (d.formato !== FORMATO) throw new Error('Este arquivo não é um projeto do Estúdio E4T 3DS.');
  if (d.versao > VERSAO_FORMATO) throw new Error(`Este projeto foi salvo por uma versão mais nova do programa (formato ${d.versao}). Atualize o Estúdio.`);
  return d;
}

// Completa campos que projetos de versões anteriores do programa não tinham.
//   arquivos        { rel: { modulo } }  arquivos do jogo que o projeto gerencia (e o módulo de cada um)
//   edicoes         { vpath: {...} }     o que foi editado em cada arquivo (veja nucleo\arvore.js)
//   patch.gerados   { rel: sha1 }        o que o último SALVAR deixou na pasta de patch
//   patch.externos  [rel]                arquivos do patch que nenhum módulo entende (ficam intocados)
//   patch.pendente  bool                 há alterações que ainda não foram para o patch (bolinha vermelha)
function normalizar(d) {
  d.config = { verificarAoAbrir: true, ...(d.config || {}) };
  d.configPlugin = d.configPlugin && typeof d.configPlugin === 'object' ? d.configPlugin : {};
  d.arquivos = d.arquivos && typeof d.arquivos === 'object' ? d.arquivos : {};
  d.edicoes = d.edicoes && typeof d.edicoes === 'object' ? d.edicoes : {};
  // texturas marcadas como "pendente" na aba Imagens: { vpath: [i, ...] }
  d.imagensPendentes = d.imagensPendentes && typeof d.imagensPendentes === 'object' ? d.imagensPendentes : {};
  d.patch = { salvo: null, pendente: false, gerados: {}, externos: [], ...(d.patch || {}) };
  if (!d.patch.gerados || typeof d.patch.gerados !== 'object') d.patch.gerados = {};
  if (!Array.isArray(d.patch.externos)) d.patch.externos = [];
  return d;
}

class Projeto {
  constructor(arquivo, dados, opcoes = {}) {
    this.arquivo = path.resolve(arquivo);
    this.dados = normalizar(dados);
    this.pendentes = new Map();     // nome -> Buffer (entradas novas ou alteradas)
    this.removidos = new Set();
    this.sujo = false;
    this.timer = null;
    this.versao = 0;                // conta as alterações (para saber se algo mudou durante uma gravação em segundo plano)
    this.fundo = null;              // gravação em segundo plano em andamento: { token }
    this.token = 0;
    this._nomes = null;             // nomes das entradas no disco (guardados até a próxima gravação)
    this.aoSalvar = opcoes.aoSalvar || null;    // (resumo) => void
    this.aoErro = opcoes.aoErro || null;        // (erro) => void
  }

  // ---------- criar / abrir ----------
  static criar({ arquivo, pastaJogo, pastaPatch, plugin, programa }, opcoes) {
    if (!arquivo) throw new Error('Escolha onde salvar o arquivo do projeto.');
    arquivo = path.resolve(arquivo);
    if (path.extname(arquivo).toLowerCase() !== EXTENSAO) arquivo += EXTENSAO;
    if (fs.existsSync(arquivo)) throw new Error('Já existe um arquivo com este nome. Escolha outro nome para o projeto.');
    if (!fs.existsSync(path.dirname(arquivo))) throw new Error('A pasta escolhida para o arquivo do projeto não existe.');
    if (!pastaPatch || !fs.existsSync(pastaPatch)) throw new Error('A pasta de patch não foi encontrada.');
    const info = jogo.lerInfo(pastaJogo);
    const erros = validarSeparacao({ jogo: info.pasta, patch: pastaPatch, arquivoProjeto: arquivo });
    if (erros.length) throw new Error(erros[0]);
    const dados = {
      formato: FORMATO, versao: VERSAO_FORMATO, programa: programa || '',
      criado: agora(), salvo: null,
      jogo: { titleId: info.titleId, nome: info.nome, nomeLongo: info.nomeLongo, editora: info.editora },
      plugin: plugin ? { id: plugin.id, nome: plugin.nome, versao: plugin.versao } : null,
      pastas: { jogo: info.pasta, patch: path.resolve(pastaPatch) },
      config: { verificarAoAbrir: true },
      configPlugin: {},
      arquivos: {},
      edicoes: {},
      patch: { salvo: null, pendente: false, gerados: {}, externos: [] },
    };
    const p = new Projeto(arquivo, dados, opcoes);
    if (info.icone) p.pendentes.set('icone.png', info.icone);
    p.salvarAgora();
    return p;
  }

  static abrir(arquivo, opcoes) {
    arquivo = path.resolve(arquivo);
    if (!fs.existsSync(arquivo)) throw new Error('O arquivo do projeto não foi encontrado: ' + arquivo);
    const z = zip.abrir(arquivo);
    try { return new Projeto(arquivo, lerJson(z), opcoes); } finally { z.fechar(); }
  }

  // Lê só o resumo e o ícone (para a lista de recentes), sem abrir o projeto.
  static espiar(arquivo) {
    const z = zip.abrir(arquivo);
    try {
      const d = lerJson(z);
      return { titleId: d.jogo.titleId, nome: d.jogo.nome, salvo: d.salvo, icone: z.tem('icone.png') ? z.ler('icone.png') : null };
    } finally { z.fechar(); }
  }

  // ---------- conteúdo ----------
  get titleId() { return this.dados.jogo.titleId; }
  tem(nome) { return this.pendentes.has(nome) || (!this.removidos.has(nome) && this.nomesNoDisco().has(nome)); }
  nomesNoDisco() {
    if (this._nomes) return this._nomes;
    if (!fs.existsSync(this.arquivo)) return [];
    const z = zip.abrir(this.arquivo);
    try { this._nomes = new Set(z.nomes()); return this._nomes; } finally { z.fechar(); }
  }
  ler(nome) {
    if (this.pendentes.has(nome)) return this.pendentes.get(nome);
    if (this.removidos.has(nome)) return null;
    const z = zip.abrir(this.arquivo);
    try { return z.tem(nome) ? z.ler(nome) : null; } finally { z.fechar(); }
  }
  definir(nome, dados) {
    if (nome === 'projeto.json') throw new Error('Use alterar() para mudar o projeto.json.');
    this.pendentes.set(nome, Buffer.isBuffer(dados) ? dados : Buffer.from(dados));
    this.removidos.delete(nome);
    this.agendar();
  }
  remover(nome) { this.pendentes.delete(nome); this.removidos.add(nome); this.agendar(); }

  // Altera os dados do projeto (fn recebe o objeto) e agenda o salvamento automático.
  alterar(fn) { fn(this.dados); this.agendar(); }

  // Marca que há alterações que ainda não foram para a pasta de patch (bolinha vermelha).
  // Os módulos chamam isto sempre que mudam algo que muda o arquivo gerado.
  marcarPendente() { if (!this.dados.patch.pendente) this.alterar(d => { d.patch.pendente = true; }); else this.agendar(); }

  // ---------- salvamento ----------
  agendar() {
    this.sujo = true; this.versao++;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.salvarEmFundo(), ESPERA_SALVAR);
  }

  // Salvamento automático: o pacote é escrito numa thread separada (o programa não trava com
  // projetos grandes). O que mudar durante a gravação fica pendente para a próxima.
  salvarEmFundo() {
    clearTimeout(this.timer); this.timer = null;
    if (this.fundo) { this.repetir = true; return; }
    const token = ++this.token, versao = this.versao;
    const pend = new Map(this.pendentes), rem = new Set(this.removidos);
    this.dados.salvo = agora();
    const tmp = this.arquivo + '.tmp';
    this.fundo = { token };
    let w;
    try {
      w = new Worker(path.join(__dirname, 'gravador.js'), { workerData: { arquivo: this.arquivo, tmp, json: JSON.stringify(this.dados, null, 1), pendentes: [...pend], removidos: [...rem] } });
    } catch (e) { this.fundo = null; try { this.salvarAgora(); } catch (err) { if (this.aoErro) this.aoErro(err); } return; }
    const fim = (r) => {
      if (!this.fundo || this.fundo.token !== token) { try { fs.rmSync(tmp, { force: true }); } catch {} return; }   // uma gravação direta passou na frente
      this.fundo = null;
      try {
        if (!r.ok) throw new Error(r.erro);
        if (fs.existsSync(this.arquivo)) fs.renameSync(this.arquivo, this.arquivo + '.bak');
        fs.renameSync(tmp, this.arquivo);
        this._nomes = null;
        for (const [n, b] of pend) if (this.pendentes.get(n) === b) this.pendentes.delete(n);
        for (const n of rem) if (!this.pendentes.has(n)) this.removidos.delete(n);
        if (this.versao === versao) this.sujo = false;
        if (this.aoSalvar) this.aoSalvar(this.resumo());
      } catch (e) { if (this.aoErro) this.aoErro(e); }
      if (this.repetir || this.sujo) { this.repetir = false; if (this.sujo) this.agendar(); }
    };
    w.once('message', fim);
    w.once('error', (e) => fim({ ok: false, erro: e.message }));
  }

  salvarAgora() {
    clearTimeout(this.timer); this.timer = null;
    if (this.fundo) { this.fundo = null; this.repetir = false; }   // a gravação em segundo plano é descartada
    this.token++;
    this.dados.salvo = agora();
    const itens = [{ nome: 'projeto.json', dados: Buffer.from(JSON.stringify(this.dados, null, 1), 'utf8') }];
    const tmp = this.arquivo + '.tmp2';
    let antigo = null;
    try {
      if (fs.existsSync(this.arquivo)) {
        antigo = zip.abrir(this.arquivo);
        for (const nome of antigo.nomes()) {
          if (nome === 'projeto.json' || this.pendentes.has(nome) || this.removidos.has(nome)) continue;
          itens.push({ nome, bruto: antigo.bruto(nome) });
        }
      }
      for (const [nome, dados] of this.pendentes) itens.push({ nome, dados, comprimir: !/\.(png|mp3|ogg|m4a|flac)$/i.test(nome) });
      zip.gravar(tmp, itens);
    } finally { if (antigo) antigo.fechar(); }
    // confere o pacote novo antes de substituir o anterior
    const z = zip.abrir(tmp); try { lerJson(z); } finally { z.fechar(); }
    if (fs.existsSync(this.arquivo)) fs.renameSync(this.arquivo, this.arquivo + '.bak');
    fs.renameSync(tmp, this.arquivo);
    this._nomes = null;
    this.pendentes.clear(); this.removidos.clear(); this.sujo = false;
    if (this.aoSalvar) this.aoSalvar(this.resumo());
    return this.dados.salvo;
  }

  // Grava o que estiver pendente (ao fechar o projeto ou o programa).
  fechar() { clearTimeout(this.timer); if (this.sujo) this.salvarAgora(); this.aoSalvar = null; this.aoErro = null; }

  // ---------- pastas ----------
  // Pastas que não estão mais onde o projeto diz.
  pastasFaltando() {
    const f = [];
    const { jogo: pj, patch: pp } = this.dados.pastas;
    if (!pj || !fs.existsSync(path.join(pj, jogo.REL_EXHEADER))) f.push({ qual: 'jogo', caminho: pj });
    if (!pp || !fs.existsSync(pp)) f.push({ qual: 'patch', caminho: pp });
    return f;
  }

  // Muda uma das pastas (usado quando ela mudou de lugar e nas Configurações do Projeto).
  mudarPasta(qual, nova) {
    nova = path.resolve(nova);
    const pastas = { ...this.dados.pastas };
    if (qual === 'jogo') {
      const info = jogo.lerInfo(nova);
      if (info.titleId !== this.titleId) throw new Error(`Esta pasta é de outro jogo (Title ID ${info.titleId}). O projeto é do ${this.titleId}.`);
      pastas.jogo = info.pasta;
    } else if (qual === 'patch') {
      if (!fs.existsSync(nova)) throw new Error('A pasta escolhida não existe.');
      pastas.patch = nova;
    } else throw new Error('Pasta desconhecida: ' + qual);
    const erros = validarSeparacao({ jogo: pastas.jogo, patch: pastas.patch, arquivoProjeto: this.arquivo });
    if (erros.length) throw new Error(erros[0]);
    this.alterar(d => { d.pastas = pastas; });
    return pastas;
  }

  resumo() {
    const d = this.dados;
    return { arquivo: this.arquivo, titleId: d.jogo.titleId, nome: d.jogo.nome, nomeLongo: d.jogo.nomeLongo, editora: d.jogo.editora,
      plugin: d.plugin, pastas: d.pastas, config: d.config, salvo: d.salvo, patch: d.patch, criado: d.criado };
  }
}

module.exports = { Projeto, normalizar, FORMATO, VERSAO_FORMATO, EXTENSAO, dentro };
