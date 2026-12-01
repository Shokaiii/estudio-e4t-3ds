// Prévia do Code of Princess (roda na interface do Estúdio; vinda do Estúdio Code of Princess).
// Monta a tela superior do 3DS (400×240) com os arquivos do próprio jogo:
//   fundo do balão e placa do nome (common_all_ui.rtx), retrato (romfs\bu\BUP_*.rani) e fonte script12.fnt.
// Os recursos vêm do plugin (plugin.js -> textos.previa.recurso) pela api.recurso().
'use strict';
(function () {
  const LAY = { fundo: { x: -40, y: 173, w: 450, h: 84 }, placa: { x: 12, y: 159 }, nome: { x: 35, y: 166 }, texto: { x: 40, y: 185 }, lh: 17, retrato: { x: 349, y: 286, escala: 1.2 } };
  const CODIGO = /\{[^{}]*\}/g;
  let el, api, g, cv, FONTE = null, BALAO = null, LIM = { largura: 300, linhas: 3 };
  let atual = null, textoAtual = '', qual = 'tr', mostrarRetrato = true, retrato = null, exprEscolhida = {};
  const cacheRet = new Map();
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function paraCanvas(img) {
    const c = document.createElement('canvas'); c.width = img.w; c.height = img.h;
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(img.rgba), img.w, img.h), 0, 0);
    return c;
  }
  const larguraLinha = (l) => { if (!FONTE) return l.length * 7; let w = 0; for (const ch of l.replace(CODIGO, '')) { const gl = FONTE.glifos[ch] || FONTE.glifos['?']; w += gl ? gl.w : 0; } return w; };
  const semGlifo = (s) => FONTE ? [...new Set([...s.replace(CODIGO, '').replace(/\n/g, '')].filter(c => !FONTE.glifos[c]))] : [];

  async function iniciar(elemento, a) {
    el = elemento; api = a;
    el.innerHTML = `<div class="pv-cop">
      <div class="pv-barra">
        <div class="seg" data-pv="qual"><button type="button" data-v="tr" aria-pressed="true">Tradução</button><button type="button" data-v="orig" aria-pressed="false">Original</button></div>
        <label class="chk"><input type="checkbox" data-pv="ret" checked> Retrato</label>
        <span class="pv-expr" data-pv="expr"></span>
        <span class="note pv-pag" data-pv="pag"></span>
      </div>
      <div class="pv-alertas" data-pv="alertas"></div>
      <canvas width="400" height="240" class="pv-canvas" aria-label="Prévia da tela superior do 3DS"></canvas>
    </div>`;
    cv = el.querySelector('canvas'); g = cv.getContext('2d');
    el.querySelector('[data-pv=qual]').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; qual = b.dataset.v; el.querySelectorAll('[data-pv=qual] button').forEach(x => x.setAttribute('aria-pressed', x === b)); desenhar(); });
    el.querySelector('[data-pv=ret]').addEventListener('change', (e) => { mostrarRetrato = e.target.checked; desenhar(); });
    el.querySelector('[data-pv=expr]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-d]'); if (!b || !retrato || !atual) return;
      const l = retrato.expressoes, i = l.indexOf(retrato.expressao);
      exprEscolhida[atual.k] = l[(i + +b.dataset.d + l.length) % l.length];
      carregarRetrato();
    });
    try {
      const [f, b, lim] = await Promise.all([api.recurso('fonte'), api.recurso('balao'), api.recurso('limites')]);
      if (f) FONTE = { ...f, atlas: paraCanvas({ w: f.W, h: f.H, rgba: f.rgba }) };
      if (b) BALAO = { fundo: paraCanvas(b.fundo), placa: paraCanvas(b.placa) };
      if (lim) LIM = lim;
    } catch (e) { console.error(e); }
    desenhar();
  }

  async function obterRetrato(bup, expr) {
    const k = bup + ':' + expr;
    if (cacheRet.has(k)) return cacheRet.get(k);
    let r = null;
    try { const x = await api.recurso('retrato', bup, expr); if (x) r = { ...x, canvas: paraCanvas(x) }; } catch (e) { console.error(e); }
    cacheRet.set(k, r);
    return r;
  }
  async function carregarRetrato() {
    const t = atual; retrato = null;
    const r = t && t.info && t.info.tipo === 'fala' && t.info.retrato;
    if (r) {
      const expr = exprEscolhida[t.k] != null ? exprEscolhida[t.k] : r.expr;
      const x = await obterRetrato(r.bup, expr);
      if (atual !== t) return;
      retrato = x;
    }
    renderExpr(); desenhar();
  }
  function renderExpr() {
    const e = el.querySelector('[data-pv=expr]');
    if (!retrato) { e.innerHTML = atual && atual.info && atual.info.tipo === 'fala' ? '<span class="note">Sem retrato</span>' : ''; return; }
    const l = retrato.expressoes || [], i = l.indexOf(retrato.expressao);
    const doRoteiro = atual.info.retrato && atual.info.retrato.expr === retrato.expressao;
    e.innerHTML = `<button type="button" class="btn ghost peq" data-d="-1" aria-label="Expressão anterior">‹</button><span class="note" title="${esc(retrato.arquivo || '')}">${esc((retrato.arquivo || '').replace(/\.rani$/i, ''))} · ${i + 1}/${l.length}${doRoteiro ? ' · roteiro' : ''}</span><button type="button" class="btn ghost peq" data-d="1" aria-label="Próxima expressão">›</button>`;
  }

  function cena() {
    const grd = g.createLinearGradient(0, 0, 0, 240); grd.addColorStop(0, '#33476b'); grd.addColorStop(.6, '#2a3d58'); grd.addColorStop(1, '#1d2738');
    g.fillStyle = grd; g.fillRect(0, 0, 400, 240);
    g.fillStyle = 'rgba(20,28,44,.55)'; for (let i = 0; i < 9; i++) { const x = i * 48 - 14, h = 36 + ((i * 29) % 44); g.fillRect(x, 150 - h, 30, h); g.fillRect(x + 9, 150 - h - 10, 12, 10); }
    g.fillStyle = 'rgba(120,140,170,.18)'; g.fillRect(0, 150, 400, 90);
  }
  // texto com a fonte do jogo; cor opcional (tinge a letra e mantém o contorno escuro)
  const mC = document.createElement('canvas'), tmpC = document.createElement('canvas'); tmpC.width = 400; tmpC.height = 120;
  const tg = tmpC.getContext('2d');
  function textoNaFonte(s, x, y, cor) {
    if (!FONTE) { g.font = '12px monospace'; g.fillStyle = cor || '#fff'; s.split('\n').forEach((l, i) => g.fillText(l, x, y + 12 + i * LAY.lh)); return; }
    const linhas = s.replace(CODIGO, '').split('\n'), H = linhas.length * LAY.lh + FONTE.celulaA;
    if (tmpC.height < H) tmpC.height = H;
    tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, 400, tmpC.height); tg.imageSmoothingEnabled = false;
    linhas.forEach((l, i) => { let cx = 0; for (const ch of l) { const gl = FONTE.glifos[ch] || FONTE.glifos['?']; if (!gl) continue; tg.drawImage(FONTE.atlas, gl.x, gl.y, FONTE.celulaL, FONTE.celulaA, cx, i * LAY.lh, FONTE.celulaL, FONTE.celulaA); cx += gl.w; } });
    if (cor) {
      mC.width = 400; mC.height = tmpC.height; mC.getContext('2d').drawImage(tmpC, 0, 0);
      tg.globalCompositeOperation = 'multiply'; tg.fillStyle = cor; tg.fillRect(0, 0, 400, H);
      tg.globalCompositeOperation = 'destination-in'; tg.drawImage(mC, 0, 0); tg.globalCompositeOperation = 'source-over';
    }
    g.imageSmoothingEnabled = false; g.drawImage(tmpC, 0, 0, 400, H, x, y, 400, H);
  }
  function rr(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  function desenhar() {
    if (!g) return;
    cena();
    const t = atual;
    const alertas = el.querySelector('[data-pv=alertas]'), pag = el.querySelector('[data-pv=pag]');
    if (!t) { alertas.innerHTML = ''; pag.textContent = ''; return; }
    const texto = qual === 'tr' ? textoAtual : t.original;
    const fala = t.info && t.info.tipo === 'fala';
    g.imageSmoothingEnabled = false;
    if (!fala) {
      rr(20, 60, 360, 120, 8); g.fillStyle = 'rgba(16,18,36,.88)'; g.fill(); g.strokeStyle = '#C9B48A'; g.lineWidth = 2; g.stroke();
      textoNaFonte(texto || ' ', 34, 72);
    } else {
      if (retrato && mostrarRetrato) { const e = LAY.retrato.escala; g.imageSmoothingEnabled = true; g.drawImage(retrato.canvas, LAY.retrato.x - retrato.ox * e, LAY.retrato.y - retrato.oy * e, retrato.w * e, retrato.h * e); g.imageSmoothingEnabled = false; }
      if (BALAO) { g.imageSmoothingEnabled = true; g.drawImage(BALAO.fundo, LAY.fundo.x, LAY.fundo.y, LAY.fundo.w, LAY.fundo.h); g.imageSmoothingEnabled = false; }
      else { g.fillStyle = 'rgba(85,34,17,.73)'; g.fillRect(0, LAY.fundo.y, 400, 240 - LAY.fundo.y); }
      const nome = t.info.personagem || '';
      if (nome) { if (BALAO) g.drawImage(BALAO.placa, LAY.placa.x, LAY.placa.y); textoNaFonte(nome, LAY.nome.x, LAY.nome.y, '#F2DC9A'); }
      // limite de largura (guia discreta)
      g.strokeStyle = 'rgba(255,230,170,.28)'; g.setLineDash([2, 3]); g.lineWidth = 1; g.beginPath();
      g.moveTo(LAY.texto.x + LIM.largura + .5, LAY.texto.y + 2); g.lineTo(LAY.texto.x + LIM.largura + .5, LAY.texto.y + LAY.lh * LIM.linhas); g.stroke(); g.setLineDash([]);
      let s = texto || '';
      if (s && /\{08\}/.test(t.info.fim || '')) s += '▼';
      textoNaFonte(s || ' ', LAY.texto.x, LAY.texto.y);
    }
    if (!texto) { g.fillStyle = '#E9DCC8'; g.font = 'italic 12px "Manrope", sans-serif'; g.fillText('(sem tradução)', fala ? LAY.texto.x : 34, fala ? LAY.texto.y + 13 : 86); }
    const ls = (texto || '').split('\n'), larg = Math.max(0, ...ls.map(larguraLinha));
    pag.textContent = `${ls.length} linha${ls.length > 1 ? 's' : ''} · ${larg} px`;
    const sg = semGlifo(texto || '');
    const al = (tipo, txt) => `<div class="aviso ${tipo}">${txt}</div>`;
    alertas.innerHTML = !texto ? al('', qual === 'tr' ? 'Este texto ainda não foi traduzido (o jogo mostra o original).' : 'Original vazio.')
      : sg.length ? al('erro', `A fonte do jogo não tem: ${esc(sg.join(' '))}. Troque esses caracteres.`)
      : !fala ? al('info', 'Texto de interface: confira a largura na tela onde ele aparece.')
      : ls.length > LIM.linhas ? al('erro', `O texto tem ${ls.length} linhas; as falas originais usam no máximo ${LIM.linhas}.`)
      : larg > LIM.largura ? al('erro', `A linha mais longa tem ${larg} px; o limite das falas originais é ${LIM.largura} px. Quebre a linha com Enter.`)
      : al('ok', `Cabe no balão · linha mais longa: ${larg} de ${LIM.largura} px.`);
  }

  // entrada: a mensagem selecionada; texto: a tradução atual (enquanto digita)
  function mostrar(entrada, texto) {
    const mudou = !atual || atual.k !== entrada.k;
    atual = entrada; textoAtual = texto || '';
    if (mudou) carregarRetrato(); else desenhar();
  }

  window.E4TPrevias = window.E4TPrevias || {};
  window.E4TPrevias['code-of-princess'] = { iniciar, mostrar };
})();
