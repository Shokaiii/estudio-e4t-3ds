// Processo principal do Electron: janela, diálogos do Windows e acesso controlado ao disco.
// A interface (src\) nunca acessa o disco direto: tudo passa pelas funções abaixo (via preload.js).
'use strict';
const { app, BrowserWindow, ipcMain, dialog, Menu, shell, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');

const RAIZ = __dirname;
const DADOS = path.join(RAIZ, 'dados');
const LOGS = path.join(RAIZ, 'logs');

// ---------- registro ----------
function log(...partes) {
  try {
    fs.mkdirSync(LOGS, { recursive: true });
    const linha = `[${new Date().toISOString()}] ` + partes.map(p => p instanceof Error ? (p.stack || p.message) : String(p)).join(' ') + '\n';
    fs.appendFileSync(path.join(LOGS, 'programa.log'), linha, 'utf8');
  } catch {}
}
process.on('uncaughtException', (e) => { log('ERRO não tratado:', e); });
process.on('unhandledRejection', (e) => { log('ERRO não tratado (promessa):', e); });

// Tudo do programa fica dentro da pasta dele (inclusive o cache do Electron).
app.setName('Estúdio E4T 3DS');
app.setPath('userData', path.join(DADOS, 'electron'));
if (process.platform === 'win32') app.setAppUserModelId('estudio-e4t-3ds');

const config = require('./nucleo/config').criar(DADOS);
const plugins = require('./nucleo/plugins').criar(path.join(RAIZ, 'plugins'));
const jogo = require('./nucleo/jogo');
const { Projeto, EXTENSAO } = require('./nucleo/projeto');
const { validarSeparacao } = require('./nucleo/pastas');
const { Sessao } = require('./nucleo/sessao');
const VERSAO = require('./package.json').version;

let janela = null;
let sairConfirmado = false;
const sessao = new Sessao({ raiz: RAIZ, plugins, programa: VERSAO, log });

const dataUrl = (buf) => buf ? 'data:image/png;base64,' + buf.toString('base64') : null;
const enviar = (canal, dados) => { if (janela && !janela.isDestroyed()) janela.webContents.send(canal, dados); };

sessao.aoSalvar = (r) => { try { config.lembrar(r); } catch {} enviar('projeto-salvo', { salvo: r.salvo }); };
sessao.aoErro = (e) => enviar('projeto-erro', 'Não consegui salvar o projeto: ' + e.message);
const lembrarAtual = (est) => { if (est) { try { config.lembrar(est); } catch {} } return est; };

// ---------- janela ----------
function criarJanela() {
  const cfg = config.config();
  janela = new BrowserWindow({
    width: 1360, height: 860, minWidth: 980, minHeight: 640,
    title: 'Estúdio E4T 3DS',
    icon: nativeImage.createFromPath(path.join(RAIZ, 'src', 'icone.png')),
    backgroundColor: cfg.tema === 'escuro' ? '#141414' : '#F4F3F1',
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(RAIZ, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false },
  });
  janela.loadFile(path.join(RAIZ, 'src', 'index.html'));
  janela.webContents.on('render-process-gone', (e, d) => log('A interface fechou inesperadamente:', d.reason));
  // Fechar a janela com alterações que ainda não foram para o patch: pergunta antes.
  janela.on('close', (e) => {
    if (!sessao.pendente || sairConfirmado) return;
    const r = dialog.showMessageBoxSync(janela, {
      type: 'question', title: 'Estúdio E4T 3DS', noLink: true, defaultId: 0, cancelId: 2,
      message: 'Há alterações que ainda não foram para a pasta de patch.',
      detail: 'O projeto (.e4t) já está salvo. Quer gerar o patch antes de sair?',
      buttons: ['Gerar o patch e sair', 'Sair sem gerar o patch', 'Cancelar'],
    });
    if (r === 2) { e.preventDefault(); return; }
    if (r === 0) {
      // a conversão das dublagens pode demorar: a janela fecha quando o patch estiver pronto
      e.preventDefault();
      salvarComProgresso().then((s) => {
        if (s.erros.length) throw new Error(s.erros.map(x => x.rel + ': ' + x.erro).join('\n'));
        sairConfirmado = true; if (janela) janela.close();
      }).catch((err) => dialog.showMessageBoxSync(janela, { type: 'error', title: 'Estúdio E4T 3DS', message: 'Não consegui gerar o patch.', detail: err.message }));
      return;
    }
    sairConfirmado = true;
  });
  janela.on('closed', () => { janela = null; });
}

// Menu escondido: só para os atalhos de desenvolvimento.
Menu.setApplicationMenu(Menu.buildFromTemplate([{ label: 'Programa', submenu: [
  { role: 'reload', label: 'Recarregar', accelerator: 'Ctrl+R' },
  { role: 'toggleDevTools', label: 'Ferramentas do desenvolvedor', accelerator: 'Ctrl+Shift+I' },
  { role: 'resetZoom', label: 'Zoom padrão' }, { role: 'zoomIn', label: 'Aumentar zoom' }, { role: 'zoomOut', label: 'Diminuir zoom' },
  { role: 'togglefullscreen', label: 'Tela cheia', accelerator: 'F11' },
] }]));

// SALVAR avisando a interface do andamento (a tela de andamento aparece se demorar).
function salvarComProgresso() {
  let ultimo = 0;
  return sessao.salvarPatch((p) => {
    const agora = Date.now();
    if (agora - ultimo > 80 || p.atual === p.total) { ultimo = agora; enviar('salvar-progresso', p); }
  });
}
const nomeArquivo = (s, padrao) => String(s || padrao).replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').replace(/[. ]+$/, '') || padrao;
const EXT_AUDIO = ['wav', 'ogg', 'mp3', 'flac', 'm4a', 'opus', 'webm', 'aac'];

// ---------- apoio do menu Ferramentas ----------
let previaGuardada = null;          // o que a última prévia de importação mandaria gravar
function progressoTarefa() {
  let ultimo = 0;
  return (p) => { const agora = Date.now(); if (agora - ultimo > 80 || p.atual === p.total) { ultimo = agora; enviar('tarefa-progresso', p); } };
}
async function salvarComo(titulo, nome, chave, filtros) {
  const ultima = (config.config().pastas || {})[chave];
  const r = await dialog.showSaveDialog(janela, { title: titulo, defaultPath: path.join(ultima || app.getPath('documents'), nome), filters: filtros });
  if (r.canceled || !r.filePath) return null;
  config.mudarConfig({ pastas: { [chave]: path.dirname(r.filePath) } });
  return r.filePath;
}
async function escolherPastaDe(titulo, chave) {
  const ultima = (config.config().pastas || {})[chave];
  const r = await dialog.showOpenDialog(janela, { title: titulo, defaultPath: ultima || app.getPath('documents'), properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths[0]) return null;
  config.mudarConfig({ pastas: { [chave]: r.filePaths[0] } });
  return r.filePaths[0];
}

// ---------- funções chamadas pela interface ----------
const ipc = {
  'programa'() { return { versao: VERSAO, ...plugins.listar() }; },
  'plugins-recarregar'() { return plugins.recarregar(); },

  'config'() { return config.config(); },
  'config-mudar'(parcial) { return config.mudarConfig(parcial || {}); },

  'recentes'() {
    return config.recentes().map(r => {
      const item = { ...r, existe: fs.existsSync(r.caminho), icone: null };
      if (item.existe) {
        try { const e = Projeto.espiar(r.caminho); Object.assign(item, { nome: e.nome, titleId: e.titleId, salvo: e.salvo, icone: dataUrl(e.icone) }); }
        catch (err) { item.erro = err.message; }
      }
      return item;
    });
  },
  'recentes-esquecer'(caminho) { config.esquecer(caminho); return true; },

  async 'escolher-pasta'(titulo, chave, inicial) {
    const ultima = (config.config().pastas || {})[chave];
    const r = await dialog.showOpenDialog(janela, { title: titulo || 'Escolher pasta', defaultPath: inicial || ultima || undefined, properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    if (chave) config.mudarConfig({ pastas: { [chave]: r.filePaths[0] } });
    return r.filePaths[0];
  },
  async 'escolher-projeto'() {
    const ultima = (config.config().pastas || {}).projeto;
    const r = await dialog.showOpenDialog(janela, { title: 'Abrir projeto do Estúdio E4T 3DS', defaultPath: ultima || undefined,
      filters: [{ name: 'Projeto do Estúdio E4T 3DS', extensions: ['e4t'] }], properties: ['openFile'] });
    if (r.canceled || !r.filePaths[0]) return null;
    config.mudarConfig({ pastas: { projeto: path.dirname(r.filePaths[0]) } });
    return r.filePaths[0];
  },

  // Confere a pasta do jogo extraído (somente leitura).
  'jogo-info'(pasta) {
    const i = jogo.lerInfo(pasta);
    const p = plugins.paraTitleId(i.titleId);
    return { ...i, icone: dataUrl(i.icone), plugin: p ? p.info : null };
  },
  // O que já existe na pasta de patch para este Title ID.
  'patch-info'(pasta, titleId) {
    if (!pasta || !fs.existsSync(pasta)) throw new Error('A pasta de patch não foi encontrada.');
    const destino = path.join(pasta, titleId);
    let arquivos = 0;
    const contar = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.isDirectory()) contar(path.join(d, e.name)); else if (e.isFile()) arquivos++; } };
    if (fs.existsSync(destino)) contar(destino);
    return { destino, existe: fs.existsSync(destino), arquivos };
  },
  'validar-pastas'(d) {
    const arquivo = d.pastaProjeto && d.nome ? path.join(d.pastaProjeto, d.nome + EXTENSAO) : null;
    const erros = validarSeparacao({ jogo: d.pastaJogo, patch: d.pastaPatch, arquivoProjeto: arquivo });
    if (arquivo && fs.existsSync(arquivo)) erros.push('Já existe um projeto com este nome nesta pasta.');
    return { erros, arquivo };
  },

  'projeto-criar'(d) {
    const est = sessao.criar(d);
    config.mudarConfig({ pastas: { projeto: d.pastaProjeto } });
    return lembrarAtual(est);
  },
  'projeto-abrir'(caminho) { return lembrarAtual(sessao.abrir(caminho)); },
  'projeto-estado'() { return sessao.estado(); },
  // Escolher uma pasta do projeto: quando ela mudou de lugar ou nas Configurações do Projeto.
  async 'projeto-escolher-pasta'(qual) {
    const p = sessao.exigir();
    const titulos = { jogo: 'Pasta do jogo extraído (romfs, exefs, exheader.bin)', patch: 'Pasta de patch' };
    if (!titulos[qual]) throw new Error('Pasta desconhecida: ' + qual);
    const atual = p.dados.pastas[qual];
    const inicial = atual && fs.existsSync(atual) ? atual : atual ? path.dirname(atual) : undefined;
    const r = await dialog.showOpenDialog(janela, { title: titulos[qual], defaultPath: inicial, properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    return sessao.mudarPasta(qual, r.filePaths[0]);
  },
  'projeto-config'(parcial) { return sessao.mudarConfig(parcial || {}); },
  'projeto-config-plugin'(id, valor) { return sessao.mudarConfigPlugin(id, valor); },
  'projeto-salvar'() { return salvarComProgresso(); },
  async 'projeto-verificar'() {
    let ultimo = 0;
    return sessao.verificar((p) => {
      const agora = Date.now();
      if (agora - ultimo > 60 || p.texto === 'Verificação concluída.') { ultimo = agora; enviar('verificacao-progresso', p); }
    });
  },
  'projeto-verificar-cancelar'() { return sessao.cancelarVerificacao(); },
  async 'projeto-fechar'(gerarPatch) {
    if (gerarPatch && sessao.projeto) {
      const r = await salvarComProgresso();
      if (r.erros.length) throw new Error('O patch não foi gerado por completo: ' + r.erros.map(x => x.rel + ' — ' + x.erro).join('; '));
    }
    sessao.fechar();
    return true;
  },

  // ---------- aba Arquivos ----------
  'arquivos-listar'() { return sessao.arquivosListar(); },
  'arquivo-abrir'(vpath) { return sessao.arquivoAbrir(vpath); },
  'arquivo-bytes'(vpath, inicio, tamanho, aberto) { return sessao.arquivoBytes(vpath, inicio, tamanho, aberto !== false); },
  'texto-salvar'(vpath, alteracoes) { return sessao.textoSalvar(vpath, alteracoes); },
  'painel-salvar'(vpath, id, valores) { return sessao.painelSalvar(vpath, id, valores); },
  'imagem-png'(vpath, i, qual) { return dataUrl(sessao.imagemPng(vpath, i, qual)); },
  // Escolhe um PNG para a textura e confere (ainda não guarda: a interface mostra a prévia e o usuário salva).
  async 'imagem-escolher'(vpath, i, caminho) {
    if (!caminho) {
      const ultima = (config.config().pastas || {}).imagens;
      const r = await dialog.showOpenDialog(janela, { title: 'Importar imagem editada (PNG)', defaultPath: ultima || undefined, filters: [{ name: 'Imagem PNG', extensions: ['png'] }], properties: ['openFile'] });
      if (r.canceled || !r.filePaths[0]) return null;
      caminho = r.filePaths[0];
      config.mudarConfig({ pastas: { imagens: path.dirname(caminho) } });
    }
    if (!/\.png$/i.test(caminho)) throw new Error('Escolha uma imagem PNG.');
    const buf = fs.readFileSync(caminho);
    const r = sessao.exigirArvore().conferirImagem(vpath, i, buf);
    return { ...r, png: buf.toString('base64'), nomeArquivo: path.basename(caminho), jogo: dataUrl(r.jogo) };
  },
  'imagem-salvar'(vpath, i, base64) { return sessao.imagemImportar(vpath, i, Buffer.from(base64, 'base64')); },
  'imagem-desfazer'(vpath, i) { return sessao.imagemDesfazer(vpath, i); },
  async 'imagem-exportar'(vpath, i, qual, nome) {
    const buf = sessao.imagemPng(vpath, i, qual);
    if (!buf) throw new Error('Não há imagem editada para exportar.');
    const ultima = (config.config().pastas || {}).imagens;
    const sugestao = String(nome || 'textura').replace(/[<>:"/\\|?*\x00-\x1F]/g, '_') + (qual === 'original' ? '' : '_editada') + '.png';
    const r = await dialog.showSaveDialog(janela, { title: 'Exportar imagem (PNG)', defaultPath: path.join(ultima || app.getPath('documents'), sugestao), filters: [{ name: 'Imagem PNG', extensions: ['png'] }] });
    if (r.canceled || !r.filePath) return null;
    fs.writeFileSync(r.filePath, buf);
    config.mudarConfig({ pastas: { imagens: path.dirname(r.filePath) } });
    return r.filePath;
  },
  async 'arquivo-exportar'(vpath, aberto) {
    const a = sessao.arquivoBytes(vpath, 0, Infinity, aberto !== false);
    const nome = vpath.split('::').pop().split('/').pop();
    const ultima = (config.config().pastas || {}).exportar;
    const r = await dialog.showSaveDialog(janela, { title: 'Exportar arquivo original', defaultPath: path.join(ultima || app.getPath('documents'), nome) });
    if (r.canceled || !r.filePath) return null;
    fs.writeFileSync(r.filePath, a.dados);
    config.mudarConfig({ pastas: { exportar: path.dirname(r.filePath) } });
    return r.filePath;
  },
  'arquivo-desfazer'(vpath) { return sessao.desfazerArquivo(vpath); },

  // ---------- aba Textos ----------
  'textos-listar'() { return sessao.textosListar(); },
  'textos-resumo'() { return sessao.textosResumo(); },
  'textos-referencias'(vpath, id) { return sessao.textosReferencias(vpath, id); },
  'texto-definir'(vpath, id, valor) { return sessao.textoDefinir(vpath, id, valor); },
  'previa-recurso'(nome, args) { return sessao.previaRecurso(nome, args); },

  // ---------- menu Ferramentas ----------
  'ferr-info'() {
    const t = sessao.plugin && sessao.plugin.modulo.textos;
    let nota = '';
    try { nota = t && t.notaArquivos ? String(typeof t.notaArquivos === 'function' ? t.notaArquivos({ projeto: sessao.projeto }) : t.notaArquivos) : ''; } catch {}
    return { grupos: sessao.gruposDasAbas(), formatosTexto: t ? sessao.ferramentas.formatosTexto() : [], notaArquivos: nota };
  },
  'ferr-cancelar'() { sessao.ferramentas.cancelar(); return true; },
  async 'ferr-textos-exportar'(op) {
    const r0 = sessao.ferramentas.textosExportar(op || {});
    const ext = r0.nome.split('.').pop();
    const destino = await salvarComo('Exportar textos', r0.nome, 'exportarTextos', [{ name: ext.toUpperCase(), extensions: [ext] }]);
    if (!destino) return null;
    fs.writeFileSync(destino, r0.dados);
    return { caminho: destino, quantidade: r0.quantidade };
  },
  async 'ferr-textos-previa'(op) {
    const f = op.formato === 'planilha-plugin' ? sessao.ferramentas.formatoTexto('planilha-plugin') : sessao.ferramentas.formatosTexto().find(x => x.id === op.formato);
    if (!f) throw new Error('Formato não disponível.');
    const ultima = (config.config().pastas || {}).exportarTextos;
    const r = await dialog.showOpenDialog(janela, { title: 'Importar textos (' + f.nome + ')', defaultPath: ultima || undefined, filters: [{ name: f.nome, extensions: [f.extensao] }], properties: ['openFile'] });
    if (r.canceled || !r.filePaths[0]) return null;
    config.mudarConfig({ pastas: { exportarTextos: path.dirname(r.filePaths[0]) } });
    const p = sessao.ferramentas.textosPrevia({ formato: op.formato, escopo: op.escopo || null, conteudo: fs.readFileSync(r.filePaths[0]) });
    previaGuardada = { tipo: 'textos', mudancas: p.mudancas };
    return { ...p, mudancas: undefined, aplicar: p.mudancas.length, arquivo: path.basename(r.filePaths[0]), erros: p.erros.slice(0, 300), totalErros: p.erros.length };
  },
  // arquivos do jogo já traduzidos (um ou vários arquivos, ou uma pasta inteira)
  async 'ferr-textos-arquivos-previa'(op) {
    const pasta = !!(op && op.pasta);
    const ultima = (config.config().pastas || {}).importarArquivosTexto;
    const r = await dialog.showOpenDialog(janela, { title: pasta ? 'Pasta com os arquivos traduzidos' : 'Arquivos traduzidos', defaultPath: ultima || undefined,
      properties: pasta ? ['openDirectory'] : ['openFile', 'multiSelections'] });
    if (r.canceled || !r.filePaths.length) return null;
    const base = pasta ? r.filePaths[0] : path.dirname(r.filePaths[0]);
    config.mudarConfig({ pastas: { importarArquivosTexto: pasta ? base : path.dirname(r.filePaths[0]) } });
    const lista = [];
    const andar = (d) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) andar(p); else if (e.isFile()) lista.push(p);
        if (lista.length > 20000) throw new Error('A pasta tem arquivos demais (mais de 20.000). Escolha uma pasta menor, como a romfs\\Script.');
      }
    };
    if (pasta) andar(base); else lista.push(...r.filePaths);
    // as partes do caminho: a partir da pasta escolhida (com o nome dela) ou, para arquivos soltos, da pasta onde estão
    const arquivos = lista.map(c => ({ caminho: c, partes: [path.basename(base), ...path.relative(base, c).split(path.sep)], dados: fs.readFileSync(c) }));
    const p = sessao.ferramentas.textosArquivosPrevia({ arquivos });
    previaGuardada = { tipo: 'textos-arquivos', mudancas: p.mudancas };
    return { ...p, mudancas: undefined, aplicar: p.mudancas.length, origem: pasta ? base : (lista.length === 1 ? path.basename(lista[0]) : `${lista.length} arquivos`),
      erros: p.erros.slice(0, 300), totalErros: p.erros.length, foraDoJogo: p.foraDoJogo.slice(0, 300), totalFora: p.foraDoJogo.length };
  },
  'ferr-textos-arquivos-aplicar'(op) {
    if (!previaGuardada || previaGuardada.tipo !== 'textos-arquivos') throw new Error('Nada para importar.');
    const r = sessao.ferramentas.textosArquivosAplicar(previaGuardada.mudancas, op || {}); previaGuardada = null;
    return { ...r, estado: sessao.estado() };
  },
  'ferr-textos-aplicar'() {
    if (!previaGuardada || previaGuardada.tipo !== 'textos') throw new Error('Nada para importar.');
    const r = sessao.ferramentas.textosAplicar(previaGuardada.mudancas); previaGuardada = null;
    return { ...r, estado: sessao.estado() };
  },
  async 'ferr-audios-exportar'(op) {
    const pasta = await escolherPastaDe('Pasta para os áudios', 'exportarAudio'); if (!pasta) return null;
    return sessao.ferramentas.audiosExportar({ ...op, pasta }, progressoTarefa());
  },
  async 'ferr-audios-previa'() {
    const pasta = await escolherPastaDe('Pasta com os áudios dublados', 'dublagem'); if (!pasta) return null;
    return { ...sessao.ferramentas.audiosPrevia({ pasta }), pasta };
  },
  async 'ferr-imagens-exportar'(op) {
    const pasta = await escolherPastaDe('Pasta para as imagens', 'exportarImagem'); if (!pasta) return null;
    return sessao.ferramentas.imagensExportar({ ...op, pasta }, progressoTarefa());
  },
  async 'ferr-imagens-previa'() {
    const pasta = await escolherPastaDe('Pasta com as imagens editadas', 'exportarImagem'); if (!pasta) return null;
    const p = await sessao.ferramentas.imagensPrevia({ pasta }, progressoTarefa());
    previaGuardada = { tipo: 'imagens', mudancas: p.mudancas };
    return { ...p, mudancas: undefined, aplicar: p.mudancas.length, avisos: p.mudancas.filter(m => m.avisos.length).slice(0, 100).map(m => `${m.relativo}: ${m.avisos.join(' ')}`), pasta };
  },
  async 'ferr-imagens-aplicar'() {
    if (!previaGuardada || previaGuardada.tipo !== 'imagens') throw new Error('Nada para importar.');
    const m = previaGuardada.mudancas; previaGuardada = null;
    const r = await sessao.ferramentas.imagensAplicar(m, progressoTarefa());
    return { ...r, estado: sessao.estado() };
  },
  async 'ferr-planilha'() {
    const r0 = sessao.ferramentas.planilhaPlugin();
    const destino = await salvarComo('Exportar planilha', r0.nome, 'exportarTextos', [{ name: 'Planilha', extensions: ['xlsx'] }]);
    if (!destino) return null;
    fs.writeFileSync(destino, r0.dados);
    return { caminho: destino, abas: r0.abas };
  },

  // ---------- imagens ----------
  'imagens-listar'() { return sessao.imagensListar(); },
  'imagens-texturas'(vpath) { return sessao.imagensTexturas(vpath); },
  'imagens-marcar'(vpath, lista, pendente) { return sessao.imagensMarcar(vpath, lista, !!pendente); },
  // exporta todas as texturas de um arquivo (PNG) para uma pasta escolhida
  async 'imagens-exportar-arquivo'(vpath) {
    const t = sessao.imagensTexturas(vpath);
    const ultima = (config.config().pastas || {}).exportarImagem;
    const r = await dialog.showOpenDialog(janela, { title: 'Pasta para as imagens deste arquivo', defaultPath: ultima || app.getPath('documents'), properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    config.mudarConfig({ pastas: { exportarImagem: r.filePaths[0] } });
    const base = nomeArquivo(vpath.split('::').pop().split('/').pop().replace(/\.[^.]+$/, ''), 'imagens');
    const dir = path.join(r.filePaths[0], base);
    fs.mkdirSync(dir, { recursive: true });
    let n = 0; const erros = [];
    for (const x of t.texturas) {
      if (x.problema) { erros.push(`${x.nome}: ${x.problema}`); continue; }
      try { fs.writeFileSync(path.join(dir, nomeArquivo(x.nome, 'textura_' + x.i) + '.png'), sessao.arvore.imagemPng(vpath, x.i, 'original')); n++; }
      catch (e) { erros.push(`${x.nome}: ${e.message}`); }
    }
    return { pasta: dir, exportadas: n, erros };
  },
  'porcentagens'() { return sessao.porcentagens(); },

  // ---------- áudios ----------
  'audios-listar'() { return sessao.audiosListar(); },
  'audio-info'(vpath) { return sessao.audioInfo(vpath); },
  'audio-wav'(vpath, qual) { return sessao.audioWav(vpath, qual || 'original'); },
  // Lê o arquivo da dublagem (escolhido aqui ou arrastado): a interface decodifica e converte.
  async 'audio-arquivo'(caminho) {
    if (!caminho) {
      const ultima = (config.config().pastas || {}).dublagem;
      const r = await dialog.showOpenDialog(janela, { title: 'Escolher o áudio dublado', defaultPath: ultima || undefined,
        filters: [{ name: 'Áudio', extensions: EXT_AUDIO }], properties: ['openFile'] });
      if (r.canceled || !r.filePaths[0]) return null;
      caminho = r.filePaths[0];
      config.mudarConfig({ pastas: { dublagem: path.dirname(caminho) } });
    }
    if (!EXT_AUDIO.includes(path.extname(caminho).slice(1).toLowerCase())) throw new Error('Escolha um arquivo de áudio (WAV, OGG, MP3, FLAC ou M4A).');
    const st = fs.statSync(caminho);
    if (st.size > 200 * 1024 * 1024) throw new Error('O arquivo é grande demais (mais de 200 MB).');
    return { nome: path.basename(caminho), dados: fs.readFileSync(caminho) };
  },
  'audio-dublar'(vpaths, dados, arquivo) { return sessao.audioDublar(vpaths, Buffer.from(dados), arquivo); },
  'audio-ajustar'(vpaths, mudancas) { return sessao.audioAjustar(vpaths, mudancas || {}); },
  'audio-desfazer'(vpaths) { return sessao.audioDesfazer(vpaths); },
  async 'audio-exportar'(vpath, formato, qual, nome) {
    const r0 = sessao.audioExportar(vpath, formato === 'mp3' ? 'mp3' : 'wav', qual || 'original');
    const ultima = (config.config().pastas || {}).exportarAudio;
    const base = nomeArquivo(nome || vpath.split('::').pop().split('/').pop().replace(/\.[^.]+$/, ''), 'audio') + (qual === 'dublagem' ? '_dublagem' : qual === 'jogo' ? '_no_jogo' : '');
    const r = await dialog.showSaveDialog(janela, { title: 'Exportar áudio', defaultPath: path.join(ultima || app.getPath('documents'), base + '.' + r0.ext),
      filters: [{ name: r0.ext.toUpperCase(), extensions: [r0.ext] }] });
    if (r.canceled || !r.filePath) return null;
    fs.writeFileSync(r.filePath, r0.dados);
    config.mudarConfig({ pastas: { exportarAudio: path.dirname(r.filePath) } });
    return r.filePath;
  },
  'mostrar-arquivo'(caminho) { if (caminho && fs.existsSync(caminho)) shell.showItemInFolder(caminho); return true; },

  // Abre no Explorer uma das pastas do projeto aberto.
  'abrir-pasta'(qual) {
    const p = sessao.projeto; if (!p) return false;
    let alvo = qual === 'projeto' ? path.dirname(p.arquivo) : p.dados.pastas[qual];
    if (qual === 'patch' && alvo && fs.existsSync(path.join(alvo, p.titleId))) alvo = path.join(alvo, p.titleId);
    if (alvo && fs.existsSync(alvo)) shell.openPath(alvo);
    return true;
  },
  'log'(texto) { log('[interface]', String(texto).slice(0, 4000)); return true; },
};

for (const [nome, fn] of Object.entries(ipc)) {
  ipcMain.handle(nome, async (e, ...args) => {
    try { return { ok: true, valor: await fn(...args) }; }
    catch (err) { log(`Erro em "${nome}":`, err); return { ok: false, erro: err.message || String(err) }; }
  });
}

// ---------- ciclo de vida ----------
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (janela) { if (janela.isMinimized()) janela.restore(); janela.focus(); } });
  app.whenReady().then(() => {
    log(`Estúdio E4T 3DS ${VERSAO} iniciado (Electron ${process.versions.electron}).`);
    const l = plugins.listar();
    log(`Plugins: ${l.plugins.length} carregado(s)` + (l.erros.length ? `, ${l.erros.length} com erro: ` + l.erros.map(e => `${e.arquivo} (${e.erro})`).join('; ') : '.'));
    criarJanela();
  });
  app.on('before-quit', () => sessao.fechar());
  app.on('window-all-closed', () => { sessao.fechar(); app.quit(); });
}
