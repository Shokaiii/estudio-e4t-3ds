// Prévia do Animal Crossing: New Leaf – Welcome amiibo (roda na interface do Estúdio). Desenha a tela de cima do 3DS
// (400×240) e mostra só o pedaço do balão (sem o cenário); os avisos ficam em cima, fora da imagem.
//
// Conversas: o balão como o jogo monta — o layout romfs\Layout\msgWin\msg_win.arc, desenhado pelo programa com as
// texturas, materiais e cores do próprio jogo (lib\balao.js; as texturas editadas na aba Imagens valem). Por cima:
//   - o texto com a fonte Garden_msg_size16 (a editada, se houver), branco, com a sombra preta 2 px para a direita e
//     para baixo; a caixa começa em (39, 150), tem 320 px de largura e uma linha a cada 30 px (painel T_msg_00_W);
//   - quando a letra seguinte passaria dos 320 px, o jogo quebra a linha sozinho (no meio da palavra; o espaço desce
//     junto); o balão tem 3 linhas: a 4ª abre um balão novo, como o {pagina};
//   - a placa com o nome de quem fala (azul: morador, rosa: moradora, verde: personagem fixo), o nome na cor da placa;
//   - a caixa do sistema (objetos, máquinas, avisos): o mesmo balão nas cores azul-claras, sem placa, com cada linha
//     no meio da largura e o bloco no meio da altura;
//   - cores do texto ({cor:…}), tamanho ({tamanho:…}: a letra cresce para cima), formas de {genero}/{plural}, nomes e
//     números de exemplo (sublinhados) e a setinha.
// Outros textos (interface, mural, cartas): a fonte do jogo numa faixa simples, com o limite da linha mais longa do
// original (ou da frase de Configurações do Plugin, se for maior).
'use strict';
(function () {
  const BASE = '../plugins/acnl-welcome-amiibo/';
  const LARG = 320, LINHAS = 3;
  const FRASE_PADRAO = 'senso de humor é uma característic';
  // cores do texto ({cor:N}); 0 (e {/cor}) = a cor do balão (branco)
  const CORES = ['#FFFFFF', '#F55AE6', '#00BEDC', '#00C300', '#F08C00', '#A5BEDC', '#FF2020'];
  // os jogos de cores do balão (anim\msg_win_win_color.bclan)
  const BALOES = [
    ['auto', 'Automático'], ['fala', 'Fala'], ['sistema', 'Sistema'],
    ['c2', 'Dourado'], ['c3', 'Rosa'], ['c4', 'Verde'], ['c6', 'Vermelho'],
  ];
  const EXEMPLO = { nome: 'Fulano', cidade: 'Nuvem', numero: '100', bordao: 'uhu', dia: 'domingo', mes: 'março' };
  let el, api, g, COD = null, FONTE = null;
  let atual = null, textoAtual = '', qual = 'tr', genero = 0, pag = 0, balaoSel = 'auto';
  const camadas = new Map();          // chave da caixa -> { fundo: canvas, seta: canvas, meta } | Promise
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function carregarScript(src) {
    return new Promise((ok, falha) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => falha(new Error('Não consegui carregar ' + src)); document.head.appendChild(s); });
  }
  const fraseLimite = () => { try { const c = (typeof PROJ !== 'undefined' && PROJ && PROJ.configPlugin) || {}; return String(c.limiteFrase || '').trim() || FRASE_PADRAO; } catch { return FRASE_PADRAO; } };

  // ---------------- fonte ----------------
  const glifoDe = (ch) => { if (!FONTE) return null; const gl = FONTE.mapa.get(ch.codePointAt(0)); return gl == null ? null : gl; };
  function avancoDe(ch) {
    if (!FONTE) { g.font = '600 15px "Nunito", sans-serif'; return g.measureText(ch).width; }
    const gl = glifoDe(ch); const m = FONTE.larg[gl == null ? FONTE.info.alter : gl] || FONTE.info.padrao; return m[2];
  }
  const tinta = document.createElement('canvas'), tg = tinta.getContext('2d');
  // um caractere da fonte em (x, y = topo da linha), na escala e (cresce para cima: a linha de base fica no lugar) e
  // na escala horizontal ex; cor: texto CSS ou [cima, baixo] (degradê). Devolve o avanço.
  function desenharChar(ch, x, y, cor, e = 1, ex = 1) {
    const I = FONTE && FONTE.info;
    if (!FONTE) { g.font = '600 15px "Nunito", sans-serif'; g.fillStyle = Array.isArray(cor) ? cor[0] : cor; g.save(); g.translate(x, y + 18 * e); g.scale(e * ex, e); g.fillText(ch, 0, 0); g.restore(); return g.measureText(ch).width * e * ex; }
    let gl = glifoDe(ch); if (gl == null) gl = I.alter;
    const [esq, larg, av] = FONTE.larg[gl] || I.padrao;
    const k = Math.floor(gl / I.porFolha), r = gl % I.porFolha, cw = I.celula[0], chh = I.celula[1];
    const sx = (r % I.colunas) * (cw + 1) + 1, sy = k * I.H + Math.floor(r / I.colunas) * (chh + 1) + 1;
    tinta.width = cw; tinta.height = chh; tg.clearRect(0, 0, cw, chh); tg.globalCompositeOperation = 'source-over';
    tg.drawImage(FONTE.atlas, sx, sy, cw, chh, 0, 0, cw, chh); tg.globalCompositeOperation = 'source-in';
    if (Array.isArray(cor)) { const gr = tg.createLinearGradient(0, 0, 0, chh); gr.addColorStop(0, cor[0]); gr.addColorStop(1, cor[1]); tg.fillStyle = gr; } else tg.fillStyle = cor;
    tg.fillRect(0, 0, cw, chh);
    g.imageSmoothingEnabled = e !== 1 || ex !== 1;
    if (larg > 0) g.drawImage(tinta, 0, 0, larg, chh, x + esq * e * ex, y + (1 - e) * I.ascendente, larg * e * ex, chh * e);
    return av * e * ex;
  }

  // ---------------- o texto como o jogo escreve ----------------
  // -> { baloes: [{ letras: [{ ch, x, linha, cor, e, ex: exemplo }], larguras: [3], quebrou }], maior, quebras, faltam }
  //    op: { quebra: o jogo quebra a linha sozinho nos 320 px, falante }
  function roteiro(texto, op) {
    const baloes = []; let b = null, linha = 0, x = 0, cor = 0, e = 1;
    const novo = () => { b = { letras: [], larguras: [0, 0, 0], quebrou: false }; baloes.push(b); linha = 0; x = 0; };
    novo();
    let maior = 0, quebras = 0; const faltam = new Set();
    const letra = (ch, ex) => {
      if (ch === '\n') { linha++; x = 0; if (linha >= LINHAS && op.quebra) { /* a próxima letra abre o balão novo */ } return; }
      const w = avancoDe(ch) * e;
      if (op.quebra && x > 0 && x + w > LARG) { linha++; x = 0; b.quebrou = true; quebras++; }
      if (op.quebra && linha >= LINHAS) { const resto = Math.min(linha - LINHAS, LINHAS - 1); novo(); linha = resto; }
      if (FONTE && glifoDe(ch) == null) faltam.add(ch);
      const l = Math.min(linha, LINHAS - 1 + (op.quebra ? 0 : 99));
      b.letras.push({ ch, x, linha: l, cor, e, ex: !!ex });
      x += w;
      if (!/\s/.test(ch)) { b.larguras[l] = Math.max(b.larguras[l] || 0, x); maior = Math.max(maior, x); }
    };
    const escrever = (s, ex) => { for (const ch of s) letra(ch, ex); };
    const s = String(texto || '');
    if (!COD) { escrever(s.replace(/\{[^{}]*\}/g, '')); return { baloes, maior, quebras, faltam: [...faltam] }; }
    let p = 0;
    for (const c of COD.listar(s)) {
      escrever(s.slice(p, c.inicio)); p = c.fim;
      if (!c.ok) { escrever(c.texto); continue; }
      if (c.literal != null) { escrever(c.literal); continue; }
      if (c.fecha) continue;
      const k = c.g + '.' + c.t;
      if (k === '0.4') { if (b.letras.length || linha) novo(); continue; }
      if (k === '0.3') { const n = c.params[0] | (c.params[1] << 8); cor = n === 0xFFFF || n >= CORES.length ? 0 : n; continue; }
      if (k === '0.2') { e = ((c.params[0] | (c.params[1] << 8)) || 100) / 100; continue; }
      const f = COD.formas(c.texto);
      if (f) { escrever(f[Math.min(genero, f.length - 1)] || ''); continue; }
      if (k === '14.1') { escrever(genero ? 'a ' : 'o ', true); continue; }
      if (k === '14.2') { escrever(genero ? 'uma ' : 'um ', true); continue; }
      if (k === '5.1' && op.falante) { escrever(op.falante, true); continue; }
      if (COD.ehNome(c)) escrever(c.g === 4 ? (c.t === 1 || c.t === 14 ? EXEMPLO.mes : EXEMPLO.numero) : k === '5.5' ? EXEMPLO.cidade : k === '5.7' ? EXEMPLO.bordao : k === '5.9' ? EXEMPLO.dia : EXEMPLO.nome, true);
    }
    escrever(s.slice(p));
    // a quebra do fim (sem letra depois) não abre balão
    while (baloes.length > 1 && !baloes[baloes.length - 1].letras.length) baloes.pop();
    return { baloes, maior, quebras, faltam: [...faltam] };
  }

  // ---------------- o balão do jogo ----------------
  function caixaDaEntrada(t) {
    const auto = t && t.info ? t.info.caixa : null;
    if (balaoSel === 'auto') return auto ? { tipo: auto, cor: auto === 'sistema' ? 1 : 0 } : null;
    if (balaoSel === 'fala') return { tipo: 'fala', cor: 0 };
    if (balaoSel === 'sistema') return { tipo: 'sistema', cor: 1 };
    return { tipo: 'fala', cor: +balaoSel.slice(1) };
  }
  function nomeDaPlaca(t, cx) {
    if (!cx || cx.tipo !== 'fala' || !t || !t.info || !t.info.personagem) return null;
    const n = String(t.info.personagem);
    return n === 'vários' || / e /.test(n) ? null : n;
  }
  const paraCanvas = (W, H, rgba) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const im = new ImageData(W, H); im.data.set(rgba); c.getContext('2d').putImageData(im, 0, 0); return c; };
  function camada(cx, placa) {
    const k = `${cx.tipo}|${cx.cor}|${placa}`;
    if (!camadas.has(k)) {
      camadas.set(k, api.recurso('balao', { caixa: 'fala', cor: cx.cor, placa: cx.tipo === 'fala' ? placa : null }).then((r) => {
        if (!r) { camadas.set(k, null); return null; }
        const v = { fundo: paraCanvas(r.W, r.H, r.rgba), seta: paraCanvas(r.W, r.H, r.seta.rgba), meta: r };
        camadas.set(k, v); return v;
      }).catch((e) => { console.error(e); camadas.set(k, null); return null; }));
    }
    return camadas.get(k);
  }

  // a tela inteira é desenhada fora (400×240) e só o pedaço do balão vai para a prévia (sem o cenário)
  const BALAO_RECORTE = [0, 104, 400, 136];       // da placa do nome até o pé da tela
  let cv = null, gv = null, recorte = BALAO_RECORTE;
  function cena() { g.clearRect(0, 0, 400, 240); }
  function mostrarTela() {
    const [x, y, w, h] = recorte.map(Math.round);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    gv.clearRect(0, 0, w, h); gv.drawImage(g.canvas, x, y, w, h, 0, 0, w, h);
  }

  function desenharBalao(t, texto, cx) {
    const placa = t && t.info && t.info.placa != null ? t.info.placa : 2;
    const nome = nomeDaPlaca(t, cx);
    const v = camada(cx, nome ? placa : null);
    if (v instanceof Promise) { v.then(() => desenhar()); return null; }
    cena();
    recorte = BALAO_RECORTE;
    if (!v) { g.fillStyle = '#333'; g.fillText('Não consegui montar o balão do jogo (msgWin\\msg_win.arc).', 20, 160); return null; }
    const m = v.meta, T = m.texto;
    g.drawImage(v.fundo, 0, 0);
    // a placa com o nome: centralizado na caixa do nome (96 px); apertado se não couber
    if (nome && m.nome) {
      const N = m.nome, w = [...nome].reduce((a, ch) => a + avancoDe(ch), 0), k = Math.min(1, N.w / Math.max(1, w));
      const mult = (c, f) => `rgb(${c.map((x, i) => Math.round(x * f[i] / 255)).join(',')})`;
      let x = N.x + (N.w - w * k) / 2;
      for (const ch of nome) x += desenharChar(ch, x, N.y + (N.h - (FONTE ? FONTE.info.celula[1] : 24)) / 2, [mult(N.cor, N.corCima), mult(N.cor, N.corBaixo)], 1, k);
    }
    const r = roteiro(texto, { quebra: true, falante: t && t.info && t.info.personagem });
    if (pag >= r.baloes.length) pag = 0;
    const b = r.baloes[pag];
    const sistema = cx.tipo === 'sistema';
    const usadas = b.letras.reduce((n, l) => Math.max(n, l.linha + 1), 1);
    const dx = (l) => (sistema ? Math.max(0, (T.largura - b.larguras[l]) / 2) : 0), dy = sistema ? (LINHAS - usadas) / 2 * T.linha : 0;
    for (const l of b.letras) {
      const x = T.x + l.x + dx(l.linha), y = T.y + l.linha * T.linha + dy;
      g.globalAlpha = T.alfaSombra; desenharChar(l.ch, x + T.sombra[0], y + T.sombra[1], '#000000', l.e);
      g.globalAlpha = 1; const av = desenharChar(l.ch, x, y, CORES[l.cor] || '#FFFFFF', l.e);
      if (l.ex) { g.fillStyle = 'rgba(255,255,255,.55)'; for (let i = 0; i < av - 1; i += 3) g.fillRect(x + i, y + 21, 2, 1); }
    }
    g.globalAlpha = 1;
    g.drawImage(v.seta, 0, 0);
    return r;
  }

  // textos que não são balão (interface, mural, cartas): a fonte numa faixa, com o limite de largura
  function desenharFaixa(t, texto) {
    cena();
    const ref = roteiro(fraseLimite(), { quebra: false }).maior;
    const orig = t ? roteiro(t.original, { quebra: false }).maior : 0;
    const lim = Math.max(ref, orig);
    const r = roteiro(texto, { quebra: false });
    const linhas = r.baloes.flatMap(b => b.letras).reduce((n, l) => Math.max(n, l.linha + 1), 1);
    const LH = 26, alt = Math.min(200, linhas * LH + 20), y0 = Math.max(10, (240 - alt) / 2), x0 = 20;
    recorte = [10, y0 - 10, 380, alt + (alt < 200 ? 0 : 20)];
    g.fillStyle = 'rgba(20,16,8,.86)'; g.beginPath(); g.roundRect(10, y0 - 10, 380, alt, 10); g.fill();
    const k = Math.min(1, 360 / Math.max(1, lim));
    g.save(); g.translate(x0, y0); g.scale(k, k);
    g.strokeStyle = 'rgba(255,255,255,.4)'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(lim + 0.5, -4); g.lineTo(lim + 0.5, linhas * LH); g.stroke(); g.setLineDash([]);
    for (const l of r.baloes.flatMap(b => b.letras)) desenharChar(l.ch, l.x, l.linha * LH, CORES[l.cor] || '#FFFFFF', l.e);
    g.restore();
    if (k < 1) { g.fillStyle = 'rgba(255,255,255,.7)'; g.font = '600 11px sans-serif'; g.fillText(`(reduzido a ${Math.round(k * 100)}%)`, 16, y0 + alt - 14); }
    return { ...r, lim };
  }

  function desenhar() {
    if (!g) return;
    const t = atual;
    const texto = t ? (qual === 'tr' ? textoAtual : t.original) : '';
    const cx = caixaDaEntrada(t);
    const r = cx ? desenharBalao(t, texto, cx) : desenharFaixa(t, texto);
    if (!r) { mostrarTela(); return; }
    mostrarTela();
    const pe = el.querySelector('[data-pv=pag]');
    pe.innerHTML = cx && r.baloes.length > 1 ? `<button type="button" class="btn ghost peq" data-pv-pag>balão ${pag + 1}/${r.baloes.length} ▸</button>` : (cx ? `${r.baloes[0].letras.length ? r.baloes[0].letras.reduce((n, l) => Math.max(n, l.linha + 1), 1) : 0} linha(s)` : `${Math.round(r.maior)} px`);
    const al = el.querySelector('[data-pv=alertas]');
    if (!t) { al.innerHTML = ''; return; }
    const avisos = [];
    // o balão mostrado agora tem quebra de linha feita pelo jogo
    if (cx && texto && r.baloes[pag] && r.baloes[pag].quebrou) avisos.push(`<div class="aviso erro">↵ Este balão${r.baloes.length > 1 ? ` (${pag + 1} de ${r.baloes.length})` : ''} tem quebra de linha do jogo.</div>`);
    const aviso = (tipo, txt) => avisos.push(`<div class="aviso ${tipo}">${txt}</div>`);
    if (!texto) aviso('', qual === 'tr' ? 'Este texto ainda não foi traduzido (o jogo mostra o original).' : 'Original vazio.');
    else {
      if (cx) {
        if (r.quebras) aviso('erro', `${r.quebras === 1 ? 'Uma linha passa' : r.quebras + ' linhas passam'} dos ${LARG} px do balão: o jogo quebra sozinho, no meio da palavra. Quebre a linha com Enter antes.`);
        else aviso('ok', `Dentro do balão · linha mais longa: ${Math.round(r.maior)} de ${LARG} px.`);
        const orig = roteiro(t.original, { quebra: true }).baloes.length;
        if (qual === 'tr' && r.baloes.length > orig) aviso('', `A tradução ocupa ${r.baloes.length} balões (o original, ${orig}). O balão tem ${LINHAS} linhas: a 4ª abre um balão novo.`);
      } else if (r.maior > r.lim) aviso('erro', `A linha mais longa tem ${Math.round(r.maior)} px; o limite é ${Math.round(r.lim)} px (a linha mais longa do original ou a frase de Configurações do Plugin). Quebre a linha com Enter.`);
      else aviso('ok', `Dentro da largura · linha mais longa: ${Math.round(r.maior)} de ${Math.round(r.lim)} px.`);
      if (r.faltam.length) aviso('erro', `A fonte do jogo não tem: ${r.faltam.map(c => `<b>${esc(c)}</b>`).join(' ')} — no jogo aparece um símbolo no lugar. Troque esses caracteres.`);
      if (COD && qual === 'tr') {
        const c = COD.conferir(t.original, texto);
        if (c.invalidos.length) aviso('erro', 'Código inválido: ' + c.invalidos.map(x => esc(x.texto + ' (' + x.erro + ')')).join(' · '));
        if (c.falta.length) aviso('', 'Falta código do original: ' + esc(c.falta.join(' ')));
        if (c.sobra.length) aviso('', 'Código que não existe no original: ' + esc(c.sobra.join(' ')));
      }
    }
    if (!FONTE) aviso('', 'Fonte do jogo não carregada: medidas aproximadas.');
    al.innerHTML = avisos.join('');
  }

  async function iniciar(elemento, a) {
    el = elemento; api = a;
    el.innerHTML = `<div class="pv-cop">
      <div class="pv-barra">
        <div class="seg" data-pv="qual"><button type="button" data-v="tr" aria-pressed="true">Tradução</button><button type="button" data-v="orig" aria-pressed="false">Original</button></div>
        <label class="note">Balão <select data-pv="balao">${BALOES.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></label>
        <div class="seg" data-pv="genero" title="Forma dos códigos {genero}/{plural} e dos artigos"><button type="button" data-v="0" aria-pressed="true">Masc./sing.</button><button type="button" data-v="1" aria-pressed="false">Fem./plural</button></div>
        <span class="note pv-pag" data-pv="pag"></span>
      </div>
      <div class="pv-alertas" data-pv="alertas"></div>
      <canvas width="400" height="136" class="pv-canvas" style="aspect-ratio:auto;height:auto;background:transparent;border:0;border-radius:0" aria-label="Prévia do balão do jogo (tela de cima do 3DS)"></canvas>
    </div>`;
    cv = el.querySelector('canvas'); gv = cv.getContext('2d');
    const tela = document.createElement('canvas'); tela.width = 400; tela.height = 240; g = tela.getContext('2d');
    const seg = (nome, fn) => el.querySelector(`[data-pv=${nome}]`).addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      el.querySelectorAll(`[data-pv=${nome}] button`).forEach(x => x.setAttribute('aria-pressed', x === b)); fn(b.dataset.v); desenhar();
    });
    seg('qual', v => { qual = v; pag = 0; }); seg('genero', v => { genero = +v; });
    el.querySelector('[data-pv=balao]').addEventListener('change', (e) => { balaoSel = e.target.value; pag = 0; desenhar(); });
    el.querySelector('[data-pv=pag]').addEventListener('click', (e) => { if (e.target.closest('[data-pv-pag]')) { pag++; desenhar(); } });
    try { if (!window.Codigos || !window.Codigos.escaparTexto) await carregarScript(BASE + 'lib/codigos.js?v=2'); COD = window.Codigos || null; } catch (e) { console.error(e); }
    try {
      const f = await api.recurso('fonte');
      if (f) {
        const W = f.info.W, H = f.info.H * f.info.folhas, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
        const img = new ImageData(W, H), d = img.data, alfa = f.alfa;
        for (let i = 0; i < alfa.length; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; d[i * 4 + 3] = alfa[i]; }
        cv.getContext('2d').putImageData(img, 0, 0);
        FONTE = { info: f.info, mapa: new Map(f.mapa), larg: f.larg, atlas: cv };
      }
    } catch (e) { console.error(e); }
    desenhar();
  }

  // entrada: a mensagem selecionada · texto: a tradução atual (enquanto digita)
  function mostrar(entrada, texto) {
    if (!atual || atual.k !== entrada.k) pag = 0;
    atual = entrada; textoAtual = texto || '';
    desenhar();
  }

  window.E4TPrevias = window.E4TPrevias || {};
  window.E4TPrevias['acnl-welcome-amiibo'] = { iniciar, mostrar };
})();
