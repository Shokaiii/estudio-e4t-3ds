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
const VERSAO = require('./package.json').version;

let janela = null;
let projeto = null;          // projeto aberto (só um por vez)

const dataUrl = (buf) => buf ? 'data:image/png;base64,' + buf.toString('base64') : null;
const enviar = (canal, dados) => { if (janela && !janela.isDestroyed()) janela.webContents.send(canal, dados); };

// ---------- projeto aberto ----------
function estadoProjeto() {
  if (!projeto) return null;
  const r = projeto.resumo();
  const p = plugins.paraTitleId(r.titleId);
  let icone = null; try { icone = dataUrl(projeto.ler('icone.png')); } catch {}
  return { ...r, icone, plugin: p ? p.info : null, faltando: projeto.pastasFaltando() };
}

function fecharProjeto() {
  if (!projeto) return;
  try { projeto.fechar(); } catch (e) { log('Erro ao salvar o projeto ao fechar:', e); }
  log('Projeto fechado:', projeto.arquivo);
  projeto = null;
}

function usarProjeto(p) {
  fecharProjeto();
  projeto = p;
  projeto.aoSalvar = (r) => { try { config.lembrar(r); } catch {} enviar('projeto-salvo', { salvo: r.salvo }); };
  projeto.aoErro = (e) => { log('Erro no salvamento automático:', e); enviar('projeto-erro', 'Não consegui salvar o projeto: ' + e.message); };
  // plugin instalado (ou removido) depois que o projeto foi criado
  const p2 = plugins.paraTitleId(projeto.titleId);
  const atual = p2 ? { id: p2.info.id, nome: p2.info.nome, versao: p2.info.versao } : null;
  if (JSON.stringify(atual) !== JSON.stringify(projeto.dados.plugin)) projeto.alterar(d => { d.plugin = atual; });
  config.lembrar(projeto.resumo());
  log('Projeto aberto:', projeto.arquivo, projeto.titleId, atual ? 'plugin ' + atual.id : 'modo genérico');
  return estadoProjeto();
}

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
  janela.on('closed', () => { janela = null; });
}

// Menu escondido: só para os atalhos de desenvolvimento.
Menu.setApplicationMenu(Menu.buildFromTemplate([{ label: 'Programa', submenu: [
  { role: 'reload', label: 'Recarregar', accelerator: 'Ctrl+R' },
  { role: 'toggleDevTools', label: 'Ferramentas do desenvolvedor', accelerator: 'Ctrl+Shift+I' },
  { role: 'resetZoom', label: 'Zoom padrão' }, { role: 'zoomIn', label: 'Aumentar zoom' }, { role: 'zoomOut', label: 'Diminuir zoom' },
  { role: 'togglefullscreen', label: 'Tela cheia', accelerator: 'F11' },
] }]));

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
    const nome = String(d.nome || '').trim().replace(/\.e4t$/i, '');
    if (!nome) throw new Error('Dê um nome ao arquivo do projeto.');
    if (/[<>:"/\\|?*\x00-\x1F]/.test(nome) || /[. ]$/.test(nome)) throw new Error('O nome do projeto tem caracteres que o Windows não aceita (< > : " / \\ | ? *).');
    if (!d.pastaProjeto) throw new Error('Escolha a pasta onde vai ficar o arquivo do projeto.');
    const info = jogo.lerInfo(d.pastaJogo);
    const p = plugins.paraTitleId(info.titleId);
    const novo = Projeto.criar({ arquivo: path.join(d.pastaProjeto, nome + EXTENSAO), pastaJogo: d.pastaJogo, pastaPatch: d.pastaPatch, plugin: p && p.info, programa: VERSAO });
    config.mudarConfig({ pastas: { projeto: d.pastaProjeto } });
    log('Projeto criado:', novo.arquivo);
    return usarProjeto(novo);
  },
  'projeto-abrir'(caminho) {
    if (!caminho || path.extname(caminho).toLowerCase() !== EXTENSAO) throw new Error('Escolha um arquivo de projeto (.e4t).');
    return usarProjeto(Projeto.abrir(caminho));
  },
  'projeto-estado'() { return estadoProjeto(); },
  // Pasta que mudou de lugar: o usuário aponta onde ela está agora.
  async 'projeto-localizar'(qual) {
    if (!projeto) throw new Error('Nenhum projeto aberto.');
    const nomes = { jogo: 'Onde está agora a pasta do jogo extraído?', patch: 'Onde está agora a pasta de patch?' };
    const atual = projeto.dados.pastas[qual];
    const r = await dialog.showOpenDialog(janela, { title: nomes[qual] || 'Escolher pasta', defaultPath: atual ? path.dirname(atual) : undefined, properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    projeto.mudarPasta(qual, r.filePaths[0]);
    projeto.salvarAgora();
    log('Pasta relocalizada:', qual, r.filePaths[0]);
    return estadoProjeto();
  },
  'projeto-fechar'() { fecharProjeto(); return true; },

  // Abre no Explorer uma das pastas do projeto aberto.
  'abrir-pasta'(qual) {
    if (!projeto) return false;
    const alvo = qual === 'projeto' ? path.dirname(projeto.arquivo) : projeto.dados.pastas[qual];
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
  app.on('before-quit', fecharProjeto);
  app.on('window-all-closed', () => { fecharProjeto(); app.quit(); });
}
