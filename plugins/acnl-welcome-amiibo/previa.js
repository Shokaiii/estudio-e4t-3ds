// Prévia do Animal Crossing: New Leaf – Welcome amiibo (roda na interface do Estúdio; vinda do Estúdio ACNLWA).
// Tela superior do 3DS (400×240), 1 pixel do 3DS = 1 pixel da prévia:
//   balão de fala (contorno listrado, etiqueta verde com quem fala) ou caixa de sistema,
//   texto com a fonte Garden_msg_size16 (do jogo; a editada na aba Imagens, se houver),
//   3 linhas por balão, {pagina} começa um balão novo, cores, tamanho e as formas de {genero}/{plural}.
// Limite de largura: a frase de Configurações do Plugin ou a linha mais longa do original (a maior).
'use strict';
(function () {
  const BASE = '../plugins/acnl-welcome-amiibo/';
  const PAGINA = /\{pagina\}|\{0\.4\}/;
  const LINHAS_BALAO = 3, NOME_PV = 'Fulano', FONTE_PV = '600 15px "Nunito", "Manrope", sans-serif';
  const LH_FALA = 30, X_FALA = 39, Y_FALA = 151, LH_SIS = 24, COR_FALA = '#FFFFFF', COR_SIS = '#4A3B2A';
  const FRASE_PADRAO = 'senso de humor é uma característic';
  let el, api, g, COD = null, FONTE = null;
  let atual = null, textoAtual = '', qual = 'tr', estilo = 'fala', genero = 0, pag = 0;
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function carregarScript(src) {
    return new Promise((ok, falha) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => falha(new Error('Não consegui carregar ' + src)); document.head.appendChild(s); });
  }
  const fraseLimite = () => { try { const c = (typeof PROJ !== 'undefined' && PROJ && PROJ.configPlugin) || {}; return String(c.limiteFrase || '').trim() || FRASE_PADRAO; } catch { return FRASE_PADRAO; } };

  // ---------------- fonte e medidas ----------------
  const glifoDe = (ch) => { const gl = FONTE.mapa.get(ch.codePointAt(0)); return gl == null ? null : gl; };
  function avancoDe(ch) {
    if (!FONTE) { g.font = FONTE_PV; return g.measureText(ch).width; }
    const gl = glifoDe(ch); const m = FONTE.larg[gl == null ? FONTE.info.alter : gl] || FONTE.info.padrao; return m[2];
  }
  const faltando = (s) => { if (!FONTE || !COD) return []; const r = new Set(); for (const ch of COD.textoVisivel(s)) if (ch !== '\n' && glifoDe(ch) == null) r.add(ch); return [...r]; };

  // linha -> pedaços [{ t, cor, esc }] (genero 0/1 escolhe a forma de {genero}/{plural}; nomes viram "Fulano")
  function pedacos(linha, gen) {
    if (!COD) return [{ t: linha.replace(/\{[^{}]*\}/g, ''), cor: null, esc: 1 }];
    const r = []; let cor = null, escala = 1, p = 0;
    for (const c of COD.listar(linha)) {
      if (c.inicio > p) r.push({ t: linha.slice(p, c.inicio), cor, esc: escala });
      p = c.fim;
      if (!c.ok) { r.push({ t: c.texto, cor: '#D33', esc: escala }); continue; }
      if (c.g === 0 && c.t === 3) { const n = c.params[0] | (c.params[1] << 8); cor = n === 0xFFFF || n === 0 ? null : (COD.CORES[n] || {}).rgb || null; continue; }
      if (c.g === 0 && c.t === 2) { escala = ((c.params[0] | (c.params[1] << 8)) || 100) / 100; continue; }
      const f = COD.formas(c.texto);
      if (f) { r.push({ t: f[Math.min(gen, f.length - 1)] || '', cor, esc: escala }); continue; }
      if (COD.ehNome(c)) r.push({ t: NOME_PV, cor, esc: escala });
    }
    if (p < linha.length) r.push({ t: linha.slice(p), cor, esc: escala });
    return r;
  }
  const larguraPedacos = (ps) => { let w = 0; for (const x of ps) for (const ch of x.t) w += avancoDe(ch) * x.esc; return Math.round(w); };
  const larguraLinha = (l) => Math.max(larguraPedacos(pedacos(l, 0)), larguraPedacos(pedacos(l, 1)));
  const paginas = (s) => s.split(PAGINA);
  function baloes(s) { const r = []; for (const p of paginas(s)) { const ls = p.replace(/^\n/, '').split('\n'); for (let k = 0; k < ls.length; k += LINHAS_BALAO) r.push(ls.slice(k, k + LINHAS_BALAO)); } return r; }
  function limitePx(t) {
    const ref = larguraPedacos([{ t: fraseLimite(), esc: 1 }]);
    if (!t) return ref;
    return Math.max(ref, ...paginas(t.original).flatMap(p => p.split('\n')).map(larguraLinha));
  }

  // ---------------- desenho ----------------
  function cena() {
    const grd = g.createLinearGradient(0, 0, 0, 150); grd.addColorStop(0, '#8FD3F0'); grd.addColorStop(1, '#CDEFF5');
    g.fillStyle = grd; g.fillRect(0, 0, 400, 240);
    g.fillStyle = '#FFFFFF'; [[70, 36, 18], [92, 30, 14], [300, 52, 16], [322, 46, 12]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); });
    g.fillStyle = '#7CC46A'; g.fillRect(0, 108, 400, 132);
    g.fillStyle = '#6AB45A'; for (let i = 0; i < 14; i++) { g.beginPath(); g.ellipse(i * 31 + 8, 116 + (i % 3) * 6, 10, 4, 0, 0, 7); g.fill(); }
    for (const [x, y] of [[40, 86], [120, 74], [300, 80], [368, 90]]) { g.fillStyle = '#8A5A35'; g.fillRect(x - 4, y, 8, 22); g.fillStyle = '#3F9A48'; g.beginPath(); g.arc(x, y - 4, 20, 0, 7); g.fill(); g.fillStyle = '#4DAE56'; g.beginPath(); g.arc(x - 6, y - 10, 11, 0, 7); g.fill(); }
  }
  function rr(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  // contorno do balão do jogo (a parte de baixo sai da tela)
  function contornoBalao() {
    g.beginPath(); g.moveTo(30, 139);
    g.bezierCurveTo(60, 130, 100, 126, 150, 125.5); g.lineTo(250, 126);
    g.bezierCurveTo(310, 127, 350, 133, 372, 143); g.bezierCurveTo(392, 152, 398, 166, 393, 178);
    g.bezierCurveTo(390, 186, 382, 190, 378, 193); g.bezierCurveTo(392, 197, 404, 206, 404, 222);
    g.lineTo(404, 250); g.lineTo(-4, 250); g.lineTo(-4, 222);
    g.bezierCurveTo(-1, 208, 6, 201, 17, 197); g.bezierCurveTo(4, 193, -3, 184, -3, 172); g.bezierCurveTo(-3, 158, 6, 147, 30, 139);
    g.closePath();
  }
  let listras = null, pontos = null;
  function padroes() {
    if (listras) return;
    const a = document.createElement('canvas'); a.width = a.height = 8; const c = a.getContext('2d');
    c.fillStyle = '#FFFBE3'; c.fillRect(0, 0, 8, 8); c.strokeStyle = '#E5C28C'; c.lineWidth = 2.6;
    for (const o of [-8, 0, 8]) { c.beginPath(); c.moveTo(o, 0); c.lineTo(o + 8, 8); c.stroke(); }
    listras = g.createPattern(a, 'repeat');
    const b = document.createElement('canvas'); b.width = b.height = 6; const d = b.getContext('2d');
    d.fillStyle = 'rgba(255,255,255,.06)'; d.fillRect(1, 1, 2, 2); d.fillRect(4, 4, 2, 2);
    pontos = g.createPattern(b, 'repeat');
  }
  function balaoFala(nome) {
    padroes();
    g.save(); contornoBalao();
    g.fillStyle = 'rgba(6,16,11,.9)'; g.fill(); g.fillStyle = pontos; g.fill();
    g.lineJoin = 'round'; g.lineWidth = 6.5; g.strokeStyle = listras; g.stroke();
    g.restore();
    g.beginPath(); g.moveTo(362.5, 219.5); g.lineTo(375.5, 219.5); g.lineTo(369, 228.5); g.closePath();
    g.fillStyle = '#BA7106'; g.fill(); g.strokeStyle = '#FFF4D8'; g.lineWidth = 1.2; g.stroke();
    if (!nome) return;
    const E = 0.95, larg = Math.round(larguraPedacos([{ t: nome, esc: E }])) + 34;
    g.save(); rr(15, 112, larg, 25, 12.5);
    const gr = g.createLinearGradient(0, 112, 0, 137); gr.addColorStop(0, '#86E585'); gr.addColorStop(1, '#4CCB55');
    g.fillStyle = gr; g.fill(); g.lineWidth = 2; g.strokeStyle = '#FFFBE6'; g.stroke(); g.restore();
    let cx = 32; for (const ch of nome) cx += desenharChar(ch, cx, 131.5 - 18 * E, '#123B12', E);
  }
  const tinta = document.createElement('canvas'), tg = tinta.getContext('2d');
  // desenha um caractere da fonte do jogo em (x, y = topo da linha); devolve o avanço
  function desenharChar(ch, x, y, cor, e) {
    if (!FONTE) { g.font = FONTE_PV; g.fillStyle = cor; g.textBaseline = 'alphabetic'; g.save(); g.translate(x, y + 18 * e); g.scale(e, e); g.fillText(ch, 0, 0); g.restore(); return g.measureText(ch).width * e; }
    const I = FONTE.info; let gl = glifoDe(ch); if (gl == null) gl = I.alter;
    const [esq, larg, av] = FONTE.larg[gl] || I.padrao;
    const k = Math.floor(gl / I.porFolha), r = gl % I.porFolha, cw = I.celula[0], chh = I.celula[1];
    const sx = (r % I.colunas) * (cw + 1) + 1, sy = k * I.H + Math.floor(r / I.colunas) * (chh + 1) + 1;
    tinta.width = cw; tinta.height = chh; tg.clearRect(0, 0, cw, chh); tg.globalCompositeOperation = 'source-over';
    tg.drawImage(FONTE.atlas, sx, sy, cw, chh, 0, 0, cw, chh); tg.globalCompositeOperation = 'source-in'; tg.fillStyle = cor; tg.fillRect(0, 0, cw, chh);
    g.imageSmoothingEnabled = e !== 1;
    g.drawImage(tinta, 0, 0, larg || cw, chh, Math.round(x + esq * e), Math.round(y + (1 - e) * I.ascendente), (larg || cw) * e, chh * e);
    return av * e;
  }
  function desenharLinha(l, x, y, corBase) { let cx = x; for (const p of pedacos(l, genero)) for (const ch of p.t) cx += desenharChar(ch, cx, y, p.cor || corBase, p.esc); return cx - x; }

  function desenhar() {
    if (!g) return;
    cena();
    const t = atual;
    const texto = t ? (qual === 'tr' ? textoAtual : t.original) : '';
    const bs = baloes(texto); if (pag >= bs.length) pag = 0;
    const linhas = bs[pag] || [];
    const sis = estilo === 'sistema';
    if (sis) { g.fillStyle = 'rgba(255,255,255,.95)'; rr(24, 60, 352, LH_SIS * LINHAS_BALAO + 36, 14); g.fill(); g.strokeStyle = '#C9B98F'; g.lineWidth = 2; g.stroke(); }
    else balaoFala(t && t.info && t.info.personagem ? String(t.info.personagem).replace(/\?$/, '') : '');
    const LH = sis ? LH_SIS : LH_FALA, x0 = sis ? 40 : X_FALA, y0 = sis ? 78 : Y_FALA, lim = limitePx(t), corTexto = sis ? COR_SIS : COR_FALA;
    g.strokeStyle = sis ? 'rgba(160,120,60,.5)' : 'rgba(255,255,255,.35)'; g.setLineDash([3, 3]); g.lineWidth = 1;
    g.beginPath(); g.moveTo(x0 + lim + 0.5, y0); g.lineTo(x0 + lim + 0.5, y0 + LH * (LINHAS_BALAO - 1) + 22); g.stroke(); g.setLineDash([]);
    if (t && !texto) { g.fillStyle = sis ? '#A89878' : 'rgba(255,255,255,.55)'; g.font = 'italic 600 13px "Nunito", sans-serif'; g.fillText('(sem tradução)', x0, y0 + 16); }
    else linhas.forEach((l, i) => desenharLinha(l, x0, y0 + i * LH, corTexto));
    const larg = Math.max(0, ...linhas.map(larguraLinha));
    const pe = el.querySelector('[data-pv=pag]');
    pe.innerHTML = bs.length > 1 ? `<button type="button" class="btn ghost peq" data-pv-pag>balão ${pag + 1}/${bs.length} ▸</button>` : `${linhas.length} linha${linhas.length === 1 ? '' : 's'} · ${larg} px`;
    const al = el.querySelector('[data-pv=alertas]');
    if (!t) { al.innerHTML = ''; return; }
    const todas = paginas(texto).flatMap(p => p.split('\n')), maior = Math.max(0, ...todas.map(larguraLinha)), ref = larguraPedacos([{ t: fraseLimite(), esc: 1 }]);
    const avisos = [];
    const aviso = (tipo, txt) => avisos.push(`<div class="aviso ${tipo}">${txt}</div>`);
    if (!texto) aviso('', qual === 'tr' ? 'Este texto ainda não foi traduzido (o jogo mostra o original).' : 'Original vazio.');
    else {
      if (maior > lim) aviso('erro', `A linha mais longa tem ${maior} px; o limite é ${lim} px (${lim > ref ? 'a linha mais longa do original' : `a frase “${esc(fraseLimite())}”`}). Quebre a linha com Enter.`);
      else aviso('ok', `Dentro da largura · linha mais longa: ${maior} de ${lim} px.`);
      const f = faltando(texto);
      if (f.length) aviso('erro', `A fonte do jogo não tem: ${f.map(c => `<b>${esc(c)}</b>`).join(' ')} — no jogo aparece um símbolo no lugar. Troque esses caracteres.`);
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
        <div class="seg" data-pv="estilo"><button type="button" data-v="fala" aria-pressed="true">Fala</button><button type="button" data-v="sistema" aria-pressed="false">Sistema</button></div>
        <div class="seg" data-pv="genero" title="Forma dos códigos {genero}/{plural}"><button type="button" data-v="0" aria-pressed="true">Masc./sing.</button><button type="button" data-v="1" aria-pressed="false">Fem./plural</button></div>
        <span class="note pv-pag" data-pv="pag"></span>
      </div>
      <div class="pv-alertas" data-pv="alertas"></div>
      <canvas width="400" height="240" class="pv-canvas" aria-label="Prévia da tela superior do 3DS"></canvas>
    </div>`;
    g = el.querySelector('canvas').getContext('2d');
    const seg = (nome, fn) => el.querySelector(`[data-pv=${nome}]`).addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      el.querySelectorAll(`[data-pv=${nome}] button`).forEach(x => x.setAttribute('aria-pressed', x === b)); fn(b.dataset.v); desenhar();
    });
    seg('qual', v => { qual = v; pag = 0; }); seg('estilo', v => { estilo = v; }); seg('genero', v => { genero = +v; });
    el.querySelector('[data-pv=pag]').addEventListener('click', (e) => { if (e.target.closest('[data-pv-pag]')) { pag++; desenhar(); } });
    try { if (!window.Codigos) await carregarScript(BASE + 'lib/codigos.js'); COD = window.Codigos || null; } catch (e) { console.error(e); }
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
    if (!atual || atual.k !== entrada.k) {
      pag = 0;
      // balão de fala nas conversas; caixa de sistema nos outros grupos (dá para trocar)
      estilo = entrada.grupo === 'conversas' || entrada.grupo === 'cartas' || entrada.grupo === 'mural' ? 'fala' : 'sistema';
      el.querySelectorAll('[data-pv=estilo] button').forEach(x => x.setAttribute('aria-pressed', x.dataset.v === estilo));
    }
    atual = entrada; textoAtual = texto || '';
    desenhar();
  }

  window.E4TPrevias = window.E4TPrevias || {};
  window.E4TPrevias['acnl-welcome-amiibo'] = { iniciar, mostrar };
})();
