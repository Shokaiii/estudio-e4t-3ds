// Ponte segura entre a interface e o processo principal.
// Cada função devolve o valor ou lança um erro com a mensagem em português.
'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

async function chamar(canal, ...args) {
  const r = await ipcRenderer.invoke(canal, ...args);
  if (!r || !r.ok) throw new Error(r ? r.erro : 'Sem resposta do programa.');
  return r.valor;
}

contextBridge.exposeInMainWorld('estudio', {
  programa: () => chamar('programa'),
  config: () => chamar('config'),
  mudarConfig: (parcial) => chamar('config-mudar', parcial),
  recentes: () => chamar('recentes'),
  esquecerRecente: (caminho) => chamar('recentes-esquecer', caminho),

  escolherPasta: (titulo, chave, inicial) => chamar('escolher-pasta', titulo, chave, inicial),
  escolherProjeto: () => chamar('escolher-projeto'),
  jogoInfo: (pasta) => chamar('jogo-info', pasta),
  patchInfo: (pasta, titleId) => chamar('patch-info', pasta, titleId),
  validarPastas: (dados) => chamar('validar-pastas', dados),

  criarProjeto: (dados) => chamar('projeto-criar', dados),
  abrirProjeto: (caminho) => chamar('projeto-abrir', caminho),
  estadoProjeto: () => chamar('projeto-estado'),
  escolherPastaProjeto: (qual) => chamar('projeto-escolher-pasta', qual),
  mudarConfigProjeto: (parcial) => chamar('projeto-config', parcial),
  mudarConfigPlugin: (id, valor) => chamar('projeto-config-plugin', id, valor),
  salvarPatch: () => chamar('projeto-salvar'),
  verificar: () => chamar('projeto-verificar'),
  cancelarVerificacao: () => chamar('projeto-verificar-cancelar'),
  fecharProjeto: (gerarPatch) => chamar('projeto-fechar', !!gerarPatch),
  abrirPasta: (qual) => chamar('abrir-pasta', qual),
  log: (texto) => chamar('log', texto),
  // aba Textos
  textosListar: () => chamar('textos-listar'),
  textosResumo: () => chamar('textos-resumo'),
  textosReferencias: (vpath, id) => chamar('textos-referencias', vpath, id),
  textoDefinir: (vpath, id, valor) => chamar('texto-definir', vpath, id, valor),
  previaRecurso: (nome, args) => chamar('previa-recurso', nome, args),
  // aba Arquivos
  arquivosListar: () => chamar('arquivos-listar'),
  arquivoAbrir: (vpath) => chamar('arquivo-abrir', vpath),
  arquivoBytes: (vpath, inicio, tamanho, aberto) => chamar('arquivo-bytes', vpath, inicio, tamanho, aberto),
  arquivoExportar: (vpath, aberto) => chamar('arquivo-exportar', vpath, aberto),
  arquivoDesfazer: (vpath) => chamar('arquivo-desfazer', vpath),
  textoSalvar: (vpath, alteracoes) => chamar('texto-salvar', vpath, alteracoes),
  painelSalvar: (vpath, id, valores) => chamar('painel-salvar', vpath, id, valores),
  imagemPng: (vpath, i, qual) => chamar('imagem-png', vpath, i, qual),
  imagemEscolher: (vpath, i, caminho) => chamar('imagem-escolher', vpath, i, caminho),
  imagemSalvar: (vpath, i, base64) => chamar('imagem-salvar', vpath, i, base64),
  imagemDesfazer: (vpath, i) => chamar('imagem-desfazer', vpath, i),
  imagemExportar: (vpath, i, qual, nome) => chamar('imagem-exportar', vpath, i, qual, nome),

  // menu Ferramentas
  ferrInfo: () => chamar('ferr-info'),
  ferrCancelar: () => chamar('ferr-cancelar'),
  ferrTextosExportar: (op) => chamar('ferr-textos-exportar', op),
  ferrTextosPrevia: (op) => chamar('ferr-textos-previa', op),
  ferrTextosAplicar: () => chamar('ferr-textos-aplicar'),
  ferrTextosArquivosPrevia: (op) => chamar('ferr-textos-arquivos-previa', op),
  ferrTextosArquivosAplicar: (op) => chamar('ferr-textos-arquivos-aplicar', op),
  ferrAudiosExportar: (op) => chamar('ferr-audios-exportar', op),
  ferrAudiosPrevia: () => chamar('ferr-audios-previa'),
  ferrImagensExportar: (op) => chamar('ferr-imagens-exportar', op),
  ferrImagensPrevia: () => chamar('ferr-imagens-previa'),
  ferrImagensAplicar: () => chamar('ferr-imagens-aplicar'),
  ferrPlanilha: () => chamar('ferr-planilha'),
  aoProgressoTarefa: (fn) => ipcRenderer.on('tarefa-progresso', (e, d) => fn(d)),

  // imagens
  imagensListar: () => chamar('imagens-listar'),
  imagensTexturas: (vpath) => chamar('imagens-texturas', vpath),
  imagensMarcar: (vpath, lista, pendente) => chamar('imagens-marcar', vpath, lista, pendente),
  imagensExportarArquivo: (vpath) => chamar('imagens-exportar-arquivo', vpath),
  porcentagens: () => chamar('porcentagens'),

  // áudios
  audiosListar: () => chamar('audios-listar'),
  audioInfo: (vpath) => chamar('audio-info', vpath),
  audioWav: (vpath, qual) => chamar('audio-wav', vpath, qual),
  audioArquivo: (caminho) => chamar('audio-arquivo', caminho),
  audioDublar: (vpaths, dados, arquivo) => chamar('audio-dublar', vpaths, dados, arquivo),
  audioAjustar: (vpaths, mudancas) => chamar('audio-ajustar', vpaths, mudancas),
  audioDesfazer: (vpaths) => chamar('audio-desfazer', vpaths),
  audioExportar: (vpath, formato, qual, nome) => chamar('audio-exportar', vpath, formato, qual, nome),
  mostrarArquivo: (caminho) => chamar('mostrar-arquivo', caminho),

  // caminho no disco de um arquivo arrastado para a janela
  caminhoDoArquivo: (arquivo) => { try { return webUtils.getPathForFile(arquivo) || null; } catch { return null; } },
  aoSalvar: (fn) => ipcRenderer.on('projeto-salvo', (e, d) => fn(d)),
  aoErroSalvar: (fn) => ipcRenderer.on('projeto-erro', (e, d) => fn(d)),
  aoProgressoVerificacao: (fn) => ipcRenderer.on('verificacao-progresso', (e, d) => fn(d)),
  aoProgressoSalvar: (fn) => ipcRenderer.on('salvar-progresso', (e, d) => fn(d)),
});
