// Menu Ferramentas (etapa 7): as janelas de extrair/importar todos os textos, áudios e imagens e a
// planilha do plugin. O trabalho pesado fica no programa (nucleo\ferramentas.js); a conversão das
// dublagens importadas é feita aqui, como na aba Áudios (src\som.js).
'use strict';
(function () {
  const dlg = $('#dlgFerr');
  let INFO = null;
  async function info() { INFO = await E.ferrInfo(); return INFO; }

  // ---------- janela ----------
  // campos: [{ id, rotulo, tipo: 'select' | 'radio', opcoes: [[valor, rótulo, nota?]], valor }]
  function janela({ titulo, texto, campos = [], botoes }) {
    return new Promise((resolve) => {
      $('#ferrTit').textContent = titulo; $('#ferrTexto').innerHTML = texto || '';
      $('#ferrResumo').hidden = true; $('#ferrResumo').innerHTML = '';
      $('#ferrCampos').innerHTML = campos.map(c => c.tipo === 'radio'
        ? `<fieldset class="ferr-radio"><legend>${esc(c.rotulo)}</legend>${c.opcoes.map(([v, r, n]) => `<label><input type="radio" name="${c.id}" value="${esc(v)}" ${v === c.valor ? 'checked' : ''}><span><b>${esc(r)}</b>${n ? `<span class="note">${esc(n)}</span>` : ''}</span></label>`).join('')}</fieldset>`
        : `<label class="campo">${esc(c.rotulo)}<select name="${c.id}">${c.opcoes.map(([v, r]) => `<option value="${esc(v)}" ${v === c.valor ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></label>`).join('');
      $('#ferrBotoes').innerHTML = botoes.map(([v, rot, cls]) => `<button type="button" class="btn ${cls || ''}" data-v="${v}">${esc(rot)}</button>`).join('');
      const fim = (v) => {
        const vals = {};
        for (const c of campos) { const el = dlg.querySelector(c.tipo === 'radio' ? `input[name="${c.id}"]:checked` : `select[name="${c.id}"]`); vals[c.id] = el ? el.value : null; }
        dlg.close(); resolve(v === null ? null : { acao: v, ...vals });
      };
      $('#ferrBotoes').onclick = (e) => { const b = e.target.closest('button'); if (b) fim(b.dataset.v === 'cancelar' ? null : b.dataset.v); };
      dlg.oncancel = (e) => { e.preventDefault(); fim(null); };
      dlg.showModal();
      const ult = $('#ferrBotoes button:last-child'); if (ult) ult.focus();
    });
  }
  // resumo antes de aplicar uma importação -> true se confirmou
  function confirmar(titulo, linhas, listas, rotuloOk, podeAplicar) {
    return new Promise((resolve) => {
      $('#ferrTit').textContent = titulo; $('#ferrTexto').innerHTML = ''; $('#ferrCampos').innerHTML = '';
      $('#ferrResumo').hidden = false;
      $('#ferrResumo').innerHTML = `<div class="ferr-numeros">${linhas.map(([n, r, cls]) => `<div class="${cls || ''}"><b>${n}</b><span>${esc(r)}</span></div>`).join('')}</div>`
        + listas.filter(l => l.itens.length).map(l => `<details ${l.aberto ? 'open' : ''}><summary>${esc(l.titulo)} (${l.total ?? l.itens.length})</summary><ul class="problemas">${l.itens.slice(0, 300).map(x => `<li class="${l.cls || ''}">${esc(x)}</li>`).join('')}${(l.total ?? l.itens.length) > 300 ? `<li>… e mais ${(l.total ?? l.itens.length) - 300}</li>` : ''}</ul></details>`).join('');
      $('#ferrBotoes').innerHTML = `<button type="button" class="btn ghost" data-v="nao">${podeAplicar ? 'Cancelar' : 'Fechar'}</button>` + (podeAplicar ? `<button type="button" class="btn primary" data-v="sim">${esc(rotuloOk)}</button>` : '');
      const fim = (v) => { dlg.close(); resolve(v); };
      $('#ferrBotoes').onclick = (e) => { const b = e.target.closest('button'); if (b) fim(b.dataset.v === 'sim'); };
      dlg.oncancel = (e) => { e.preventDefault(); fim(false); };
      dlg.showModal();
      const ult = $('#ferrBotoes button:last-child'); if (ult) ult.focus();
    });
  }

  // ---------- andamento ----------
  let cancelarLocal = false, emAndamento = false;
  function andamento(titulo, fn, { local = false } = {}) {
    cancelarLocal = false;
    $('#tarefaTit').textContent = titulo; $('#tarefaTexto').textContent = 'Começando…'; $('#tarefaConta').textContent = ''; $('#tarefaArq').textContent = ''; $('#tarefaBarra').style.width = '0';
    $('#tarefaCancelar').disabled = false; $('#tarefaCancelar').textContent = 'Cancelar';
    $('#tarefaCancelar').onclick = () => { $('#tarefaCancelar').disabled = true; $('#tarefaCancelar').textContent = 'Cancelando…'; if (local) cancelarLocal = true; else E.ferrCancelar(); };
    // tarefas do programa: a tela aparece no primeiro aviso de andamento (depois das janelas de escolher pasta)
    emAndamento = true;
    const t = local ? setTimeout(() => { $('#tarefa').hidden = false; }, 250) : null;
    return Promise.resolve().then(fn).finally(() => { clearTimeout(t); emAndamento = false; $('#tarefa').hidden = true; });
  }
  function mostrarAndamento(p) {
    $('#tarefaTexto').textContent = p.texto || '';
    $('#tarefaConta').textContent = p.total ? `${p.atual} de ${p.total}` : '';
    $('#tarefaArq').textContent = p.arquivo ? String(p.arquivo).split('::').join(' › ') : '';
    $('#tarefaBarra').style.width = p.total ? (p.atual / p.total * 100) + '%' : '0';
  }
  E.aoProgressoTarefa((p) => { if (!emAndamento) return; $('#tarefa').hidden = false; mostrarAndamento(p); });

  // ---------- depois de importar: as abas leem de novo ----------
  function atualizarAbas(tipo, estado) {
    if (estado) atualizarProjeto(estado);
    if (tipo === 'textos') window.E4T_VERSAO_TEXTOS = (window.E4T_VERSAO_TEXTOS || 0) + 1;
    if (tipo === 'imagens') window.E4T_VERSAO_IMAGENS = (window.E4T_VERSAO_IMAGENS || 0) + 1;
    if (tipo === 'audios') window.E4T_VERSAO_AUDIOS = (window.E4T_VERSAO_AUDIOS || 0) + 1;
    if (ABA === 'textos' && window.Textos) Textos.aoMostrar();
    if (ABA === 'imagens' && window.Imagens) Imagens.aoMostrar();
    if (ABA === 'audios' && window.Audios) Audios.aoMostrar();
    if (ABA === 'arquivos' && window.Arquivos) Arquivos.aoMostrar();
    if (window.Textos) Textos.atualizarPorcentagem();
    if (window.Imagens) Imagens.atualizarPorcentagens();
  }
  const escopos = (gs, todos) => [['', todos], ...gs.map(g => [g.id, 'Só ' + g.nome])];
  const plural = (n, s, p) => `${n} ${n === 1 ? s : p}`;
  function terminar(titulo, texto, erros, caminho) {
    if (!erros.length && caminho) { toast(texto); return; }
    mostrarResultado(titulo, texto, erros.slice(0, 300).map(t => ({ tipo: 'erro', texto: t })));
  }
  const falhou = (titulo) => (e) => mostrarResultado(titulo, e.message, []);

  // ======================= textos =======================
  async function extrairTextos() {
    const I = await info();
    const r = await janela({
      titulo: 'Extrair todos os textos',
      texto: 'Gera um arquivo com os textos do jogo para traduzir fora do programa. Depois use <b>Importar todos os textos</b> com o mesmo formato.',
      campos: [
        { id: 'escopo', rotulo: 'O quê', tipo: 'select', opcoes: escopos(I.grupos.textos, 'Todos os textos'), valor: '' },
        { id: 'formato', rotulo: 'Formato', tipo: 'radio', valor: I.formatosTexto[0] && I.formatosTexto[0].id, opcoes: I.formatosTexto.map(f => [f.id, f.nome, notaFormato(f.id)]) },
      ],
      botoes: [['cancelar', 'Cancelar', 'ghost'], ['ok', 'Exportar…', 'primary']],
    });
    if (!r) return;
    try {
      const s = await E.ferrTextosExportar({ formato: r.formato, escopo: r.escopo || null });
      if (s) toast(`${plural(s.quantidade, 'texto exportado', 'textos exportados')}.`);
    } catch (e) { falhou('Não deu para exportar os textos')(e); }
  }
  function notaFormato(id) {
    const plugin = PROJ && PROJ.plugin ? PROJ.plugin.id : '';
    if (id === 'txt' && plugin === 'code-of-princess') return 'Um arquivo só, uma linha por mensagem, com o texto original: troque cada linha pela tradução (quebra de linha = \\n).';
    if (id === 'txt') return 'Um bloco por mensagem, com o texto original embaixo da linha "####": troque pelo texto traduzido.';
    if (id === 'json') return 'Lista com arquivo, ID, grupo, original, tradução e status (para scripts e outras ferramentas).';
    if (id === 'planilha') return 'Uma aba por grupo, com as colunas ID, original, tradução e status (Excel, LibreOffice, Google Planilhas).';
    return '';
  }
  async function importarTextos() {
    const I = await info();
    const r = await janela({
      titulo: 'Importar todos os textos',
      texto: 'Escolha o formato do arquivo. Antes de gravar, aparece um resumo do que vai mudar. Tradução vazia não apaga o que já está no projeto; no TXT, a linha igual ao original também não muda nada.',
      campos: [
        { id: 'formato', rotulo: 'Formato', tipo: 'radio', valor: I.formatosTexto[0] && I.formatosTexto[0].id, opcoes: I.formatosTexto.map(f => [f.id, f.nome]) },
        { id: 'escopo', rotulo: 'O arquivo tem', tipo: 'select', opcoes: [['', 'Reconhecer sozinho (todos os textos ou um grupo)'], ...I.grupos.textos.map(g => [g.id, 'Só ' + g.nome])], valor: '' },
      ],
      botoes: [['cancelar', 'Cancelar', 'ghost'], ['ok', 'Escolher arquivo…', 'primary']],
    });
    if (!r) return;
    return previaEAplicar(r.formato, r.escopo || null);
  }
  // lê o arquivo, mostra o resumo do que muda e grava (importar textos e importar a planilha do plugin)
  async function previaEAplicar(formato, escopo) {
    let p;
    try { p = await andamento('Lendo os textos', () => E.ferrTextosPrevia({ formato, escopo })); }
    catch (e) { return falhou('Não deu para ler o arquivo')(e); }
    if (!p) return;
    const ok = await confirmar(`Importar textos — ${p.arquivo}`, [
      [p.novas, 'traduções novas', 'ok'], [p.alteradas, 'traduções que mudam', p.alteradas ? 'aviso' : ''],
      [p.iguais, 'iguais ao projeto'], [p.ignoradas, 'vazias ou iguais ao original (não mexe)'], [p.totalErros, 'com erro', p.totalErros ? 'ruim' : ''],
    ], [
      { titulo: 'Exemplos', aberto: true, itens: p.exemplos.map(x => `${x.id}: ${x.antes ? `"${x.antes}" → ` : ''}"${x.texto}"`) },
      { titulo: 'Erros', cls: 'erro', itens: p.erros, total: p.totalErros, aberto: true },
    ], `Importar ${p.aplicar} texto${p.aplicar === 1 ? '' : 's'}`, p.aplicar > 0);
    if (!ok) return;
    try {
      const a = await E.ferrTextosAplicar();
      atualizarAbas('textos', a.estado);
      terminar('Textos importados', `${plural(a.salvas, 'texto gravado', 'textos gravados')} no projeto.`, a.erros, true);
    } catch (e) { falhou('Não deu para importar os textos')(e); }
  }

  // arquivos do jogo já traduzidos (ex.: os .umsbt de outro programa de tradução): cada mensagem casa pelo ID
  async function importarArquivosTexto() {
    const I = await info();
    const r = await janela({
      titulo: 'Importar arquivos do jogo traduzidos',
      texto: 'Traz para o projeto as traduções de arquivos do jogo traduzidos em outro programa (o mesmo arquivo, com o texto traduzido). '
        + 'Cada arquivo é reconhecido pelo caminho (ex.: <code>romfs\\Script\\Talk\\…</code>) e cada mensagem pelo ID. O que estiver diferente do original vira tradução. '
        + 'Antes de gravar, aparece um resumo; se alguma mensagem já tiver outra tradução no projeto, você escolhe qual fica.'
        + (I.notaArquivos ? `<div class="aviso" style="margin-top:8px">${esc(I.notaArquivos)}</div>` : ''),
      campos: [],
      botoes: [['cancelar', 'Cancelar', 'ghost'], ['arquivos', 'Escolher arquivos…', ''], ['pasta', 'Escolher pasta…', 'primary']],
    });
    if (!r) return;
    let p;
    try { p = await andamento('Lendo os arquivos', () => E.ferrTextosArquivosPrevia({ pasta: r.acao === 'pasta' })); }
    catch (e) { return falhou('Não deu para ler os arquivos')(e); }
    if (!p) return;
    const conflitos = await confirmarArquivos(p);
    if (conflitos == null) return;
    try {
      const a = await E.ferrTextosArquivosAplicar({ conflitos });
      atualizarAbas('textos', a.estado);
      terminar('Textos importados', `${plural(a.salvas, 'texto gravado', 'textos gravados')} no projeto.`, a.erros, true);
    } catch (e) { falhou('Não deu para importar os textos')(e); }
  }
  // resumo da importação dos arquivos -> 'manter' | 'usar' (conflitos) ou null (cancelou)
  function confirmarArquivos(p) {
    const ex = (l) => l.map(x => `${x.id}: ${x.antes ? `"${x.antes}" → ` : ''}"${x.texto}"`);
    const aplicaveis = (c) => p.novas + (c === 'usar' ? p.conflitos : 0);
    return new Promise((resolve) => {
      const linhas = [[p.arquivosLidos, 'arquivos reconhecidos'], [p.novas, 'traduções novas', 'ok'], [p.conflitos, 'já traduzidas de outro jeito', p.conflitos ? 'aviso' : ''],
        [p.iguais, 'iguais ao projeto'], [p.ocultas, 'mensagens que a aba Textos não mostra (ficam de fora)'], [p.totalErros, 'com erro', p.totalErros ? 'ruim' : '']];
      const listas = [
        { titulo: 'Exemplos', aberto: true, itens: ex(p.exemplos) },
        { titulo: 'Já traduzidas de outro jeito (exemplos)', aberto: true, itens: ex(p.exemplosConflito) },
        { titulo: 'Arquivos deixados de fora', itens: p.deFora || [] },
        { titulo: 'Arquivos que não são do jogo (ou da aba Textos)', itens: p.foraDoJogo, total: p.totalFora },
        { titulo: 'Erros', cls: 'erro', itens: p.erros, total: p.totalErros, aberto: true },
      ];
      $('#ferrTit').textContent = 'Importar arquivos traduzidos — ' + p.origem; $('#ferrTexto').innerHTML = '';
      $('#ferrCampos').innerHTML = p.conflitos ? `<fieldset class="ferr-radio"><legend>Nas ${plural(p.conflitos, 'mensagem que já tem', 'mensagens que já têm')} outra tradução no projeto</legend>`
        + `<label><input type="radio" name="conflitos" value="manter" checked><span><b>Manter a tradução do projeto</b><span class="note">Vale para todas essas mensagens de uma vez.</span></span></label>`
        + `<label><input type="radio" name="conflitos" value="usar"><span><b>Usar a tradução do arquivo</b><span class="note">Vale para todas essas mensagens de uma vez.</span></span></label></fieldset>` : '';
      $('#ferrResumo').hidden = false;
      $('#ferrResumo').innerHTML = `<div class="ferr-numeros">${linhas.map(([n, r, cls]) => `<div class="${cls || ''}"><b>${n}</b><span>${esc(r)}</span></div>`).join('')}</div>`
        + listas.filter(l => l.itens.length).map(l => `<details ${l.aberto ? 'open' : ''}><summary>${esc(l.titulo)} (${l.total ?? l.itens.length})</summary><ul class="problemas">${l.itens.slice(0, 300).map(x => `<li class="${l.cls || ''}">${esc(x)}</li>`).join('')}${(l.total ?? l.itens.length) > 300 ? `<li>… e mais ${(l.total ?? l.itens.length) - 300}</li>` : ''}</ul></details>`).join('');
      const escolha = () => { const el = dlg.querySelector('input[name="conflitos"]:checked'); return el ? el.value : 'manter'; };
      const botoes = () => {
        const n = aplicaveis(escolha());
        $('#ferrBotoes').innerHTML = `<button type="button" class="btn ghost" data-v="nao">${n ? 'Cancelar' : 'Fechar'}</button>` + (n ? `<button type="button" class="btn primary" data-v="sim">Importar ${plural(n, 'texto', 'textos')}</button>` : '');
      };
      botoes();
      $('#ferrCampos').onchange = botoes;
      const fim = (v) => { $('#ferrCampos').onchange = null; const c = escolha(); dlg.close(); resolve(v ? c : null); };
      $('#ferrBotoes').onclick = (e) => { const b = e.target.closest('button'); if (b) fim(b.dataset.v === 'sim'); };
      dlg.oncancel = (e) => { e.preventDefault(); fim(false); };
      dlg.showModal();
      const ult = $('#ferrBotoes button:last-child'); if (ult) ult.focus();
    });
  }

  // ======================= áudios =======================
  async function extrairAudios() {
    const I = await info();
    const r = await janela({
      titulo: 'Extrair todos os áudios',
      texto: 'Os arquivos ficam em pastas por grupo e personagem (ex.: <code>Cenas\\Solange\\HIME_01.mp3</code>).',
      campos: [
        { id: 'escopo', rotulo: 'O quê', tipo: 'select', opcoes: escopos(I.grupos.audios, 'Todos os áudios'), valor: '' },
        { id: 'qual', rotulo: 'Quais', tipo: 'radio', valor: 'original', opcoes: [['original', 'Originais do jogo'], ['dublagem', 'Dublagens', 'Só os áudios que já têm dublagem (como foram importadas, na taxa do jogo).']] },
        { id: 'formato', rotulo: 'Formato', tipo: 'radio', valor: 'mp3', opcoes: [['mp3', 'MP3', 'Menor; as taxas que o MP3 não aceita viram 44.100 Hz.'], ['wav', 'WAV', 'Sem perda, na taxa original.']] },
      ],
      botoes: [['cancelar', 'Cancelar', 'ghost'], ['ok', 'Escolher pasta…', 'primary']],
    });
    if (!r) return;
    try {
      const s = await andamento('Extraindo os áudios', () => E.ferrAudiosExportar({ escopo: r.escopo || null, qual: r.qual, formato: r.formato }));
      if (!s) return;
      terminar('Áudios extraídos', `${plural(s.feitos, 'áudio extraído', 'áudios extraídos')} em ${s.pasta}${s.cancelado ? ' (cancelado)' : ''}.`, s.erros, !s.cancelado);
    } catch (e) { falhou('Não deu para extrair os áudios')(e); }
  }
  async function importarAudios() {
    const ok0 = await janela({
      titulo: 'Importar todos os áudios',
      texto: 'Escolha a pasta com as dublagens. Cada arquivo (WAV, OGG, MP3, FLAC ou M4A) é ligado ao áudio do jogo pelo <b>nome</b> — ex.: <code>HIME_01.ogg</code> vai para HIME_01 —, procurando também nas subpastas. Quando o áudio já tem dublagem, ela é substituída.',
      botoes: [['cancelar', 'Cancelar', 'ghost'], ['ok', 'Escolher pasta…', 'primary']],
    });
    if (!ok0) return;
    let p;
    try { p = await andamento('Procurando os áudios', () => E.ferrAudiosPrevia()); } catch (e) { return falhou('Não deu para ler a pasta')(e); }
    if (!p) return;
    const ok = await confirmar('Importar todos os áudios', [
      [p.novos, 'dublagens novas', 'ok'], [p.substituidos, 'substituem a dublagem atual', p.substituidos ? 'aviso' : ''],
      [p.naoReconhecidos.length, 'não reconhecidos', p.naoReconhecidos.length ? 'ruim' : ''],
    ], [
      { titulo: 'Não reconhecidos (o nome não bate com nenhum áudio)', cls: 'aviso', itens: p.naoReconhecidos },
      { titulo: 'Repetidos (já tinha outro arquivo com o mesmo nome)', cls: 'aviso', itens: p.repetidos },
    ], `Importar ${plural(p.ligados.length, 'dublagem', 'dublagens')}`, p.ligados.length > 0);
    if (!ok) return;
    const erros = [], longas = [];
    let feitos = 0;
    await andamento('Importando as dublagens', async () => {
      for (let k = 0; k < p.ligados.length; k++) {
        if (cancelarLocal) break;
        const x = p.ligados[k];
        mostrarAndamento({ texto: 'Convertendo para a taxa do jogo…', atual: k, total: p.ligados.length, arquivo: x.relativo });
        try {
          const r = await Som.importarDublagem(x.vpaths, { taxa: x.taxa, canais: x.canais }, x.caminho);
          if (r) { feitos++; if (x.duracao && r.duracao > x.duracao * 1.15) longas.push(`${x.nome}: ${Som.fmt(r.duracao - x.duracao)} s mais longa que o original`); }
        } catch (e) { erros.push(`${x.relativo}: ${e.message}`); }
      }
    }, { local: true });
    atualizarAbas('audios', await E.estadoProjeto().catch(() => null));
    const itens = [...erros.map(t => ({ tipo: 'erro', texto: t })), ...longas.map(t => ({ tipo: 'aviso', texto: t }))];
    if (itens.length || cancelarLocal) mostrarResultado('Dublagens importadas', `${plural(feitos, 'dublagem importada', 'dublagens importadas')}${cancelarLocal ? ' (cancelado)' : ''}.${longas.length ? ' Algumas ficaram bem mais longas que o original: o jogo pode cortar.' : ''}`, itens.slice(0, 300));
    else toast(`${plural(feitos, 'dublagem importada', 'dublagens importadas')}.`);
  }

  // ======================= imagens =======================
  async function exportarImagens() {
    const I = await info();
    const r = await janela({
      titulo: 'Exportar todas as imagens',
      texto: 'As imagens saem em PNG, na estrutura de pastas do jogo (<code>romfs\\…\\arquivo\\textura.png</code>). As que já foram editadas saem na versão editada. Para importar de volta, use a mesma estrutura.',
      campos: [
        { id: 'escopo', rotulo: 'O quê', tipo: 'select', opcoes: escopos(I.grupos.imagens, 'Todas as imagens'), valor: '' },
        { id: 'quais', rotulo: 'Quais', tipo: 'radio', valor: 'todas', opcoes: [['todas', 'Todas'], ['pendentes', 'Só as pendentes', 'As marcadas como pendentes na aba Imagens (o que ainda precisa ser editado).']] },
      ],
      botoes: [['cancelar', 'Cancelar', 'ghost'], ['ok', 'Escolher pasta…', 'primary']],
    });
    if (!r) return;
    try {
      const s = await andamento('Exportando as imagens', () => E.ferrImagensExportar({ escopo: r.escopo || null, quais: r.quais }));
      if (!s) return;
      terminar('Imagens exportadas', `${plural(s.feitos, 'imagem exportada', 'imagens exportadas')} (${plural(s.arquivos, 'arquivo', 'arquivos')}) em ${s.pasta}${s.cancelado ? ' (cancelado)' : ''}.`, s.erros, !s.cancelado);
    } catch (e) { falhou('Não deu para exportar as imagens')(e); }
  }
  async function importarImagens() {
    const ok0 = await janela({
      titulo: 'Importar todas as imagens',
      texto: 'Escolha a pasta com os PNGs na mesma estrutura da exportação. Os que estiverem <b>diferentes</b> do original viram edição (status "editada"); os iguais são ignorados.',
      botoes: [['cancelar', 'Cancelar', 'ghost'], ['ok', 'Escolher pasta…', 'primary']],
    });
    if (!ok0) return;
    let p;
    try { p = await andamento('Conferindo as imagens', () => E.ferrImagensPrevia()); } catch (e) { return falhou('Não deu para ler a pasta')(e); }
    if (!p) return;
    const ok = await confirmar('Importar todas as imagens', [
      [p.novas, 'imagens novas', 'ok'], [p.alteradas, 'trocam uma edição', p.alteradas ? 'aviso' : ''], [p.iguais, 'iguais (não mexe)'],
      [p.erros.length + p.naoReconhecidos.length, 'com erro ou não reconhecidas', p.erros.length + p.naoReconhecidos.length ? 'ruim' : ''],
    ], [
      { titulo: 'Erros', cls: 'erro', itens: p.erros, aberto: true },
      { titulo: 'Não reconhecidas (o caminho não bate com nenhuma textura)', cls: 'aviso', itens: p.naoReconhecidos },
      { titulo: 'Avisos', cls: 'aviso', itens: p.avisos },
    ], `Importar ${plural(p.aplicar, 'imagem', 'imagens')}`, p.aplicar > 0 && !p.cancelado);
    if (!ok) return;
    try {
      const a = await andamento('Importando as imagens', () => E.ferrImagensAplicar());
      atualizarAbas('imagens', a.estado);
      terminar('Imagens importadas', `${plural(a.feitas, 'imagem importada', 'imagens importadas')}${a.cancelado ? ' (cancelado)' : ''}.`, a.erros, !a.cancelado);
    } catch (e) { falhou('Não deu para importar as imagens')(e); }
  }

  // ======================= planilha do plugin =======================
  async function planilha() {
    try {
      if (window.Textos) await Textos.salvarPendente();
      const s = await andamento('Montando a planilha', () => E.ferrPlanilha());
      if (s) toast(`Planilha exportada: ${plural(s.abas.length, 'aba', 'abas')}, ${s.abas.reduce((a, x) => a + x.linhas, 0)} linhas.`);
    } catch (e) { falhou('Não deu para exportar a planilha')(e); }
  }

  // planilha do plugin (ex.: a da dublagem): só a coluna da tradução entra, achada pelo ID de cada linha
  async function importarPlanilha() {
    const nome = (PROJ && PROJ.plugin && PROJ.plugin.ferramentas.nomePlanilha) || 'planilha';
    const r = await janela({
      titulo: 'Importar ' + nome,
      texto: 'Escolha a planilha (.xlsx) com as traduções. Antes de gravar, aparece um resumo do que vai mudar. Tradução vazia não apaga o que já está no projeto; tradução igual ao original conta como traduzida.',
      campos: [],
      botoes: [['cancelar', 'Cancelar', 'ghost'], ['ok', 'Escolher planilha…', 'primary']],
    });
    if (!r) return;
    return previaEAplicar('planilha-plugin', null);
  }

  async function antes(fn) {
    if (window.Arquivos && !(await Arquivos.salvarPendente())) return;
    if (window.Textos) await Textos.salvarPendente();
    if (window.Audios) await Audios.salvarPendente();
    return fn();
  }
  window.Ferramentas = {
    acoes: {
      'extrair-textos': () => antes(extrairTextos), 'importar-textos': () => antes(importarTextos), 'importar-arquivos-texto': () => antes(importarArquivosTexto),
      'extrair-audios': () => antes(extrairAudios), 'importar-audios': () => antes(importarAudios),
      'exportar-imagens': () => antes(exportarImagens), 'importar-imagens': () => antes(importarImagens),
      planilha: () => antes(planilha), 'importar-planilha': () => antes(importarPlanilha),
    },
  };
})();
