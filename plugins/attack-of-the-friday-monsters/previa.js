// Prévia do Attack of the Friday Monsters! (roda na interface do Estúdio).
// Tela superior do 3DS (400×240): balão das falas com a placa de quem fala, ou uma caixa simples para os
// outros textos. O texto é desenhado com a fonte do jogo (kk_KN_Font, com as folhas editadas e as letras
// do português), na escala do balão (fonte de 22 px sobre a altura 29 da fonte = 0,76).
// Limites (medidos nos textos originais): falas e comentários — até 340 de largura na fonte (= os 258 px
// da caixa de texto) e até 4 linhas por balão (3 nos comentários). Nos outros grupos, a linha mais
// longa do próprio original.
'use strict';
(function () {
  const ESCALA = 22 / 29, LIM_FALA = 340, X0 = 71, Y0 = 150, LH = 19;
  const BALAO = /\{balao(?::\d+)?\}/;
  const FALAS = new Set(['episodios', 'extras', 'cartas', 'dicas']);
  let el, g, FONTE = null, atual = null, textoAtual = '', qual = 'tr', pag = 0;
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------------- texto e medidas ----------------
  const visivel = (s) => String(s).replace(/\{[^{}]*\}/g, '');
  const ehFala = (t) => t && FALAS.has(t.grupo);
  const ehComentario = (t) => t && t.grupo === 'comentarios';
  // balões -> linhas (nos comentários o jogo usa ▼ para quebrar a linha)
  function baloes(s, t) {
    const sep = ehComentario(t) ? /▼|\n/ : /\n/;
    return String(s).split(BALAO).map(b => visivel(b).split(sep));
  }
  const glifoDe = (ch) => { const gl = FONTE && FONTE.mapa.get(ch.codePointAt(0)); return gl == null ? null : gl; };
  function avanco(ch) {
    if (!FONTE) return 12;
    const gl = glifoDe(ch), m = FONTE.larg[gl == null ? FONTE.info.alter : gl] || FONTE.info.padrao;
    return m[2];
  }
  const largura = (l) => [...l].reduce((a, ch) => a + avanco(ch), 0);
  const faltando = (s) => { if (!FONTE) return []; const r = new Set(); for (const ch of visivel(s)) if (ch !== '\n' && ch !== '▼' && glifoDe(ch) == null) r.add(ch); return [...r]; };
  function limites(t) {
    if (ehFala(t)) return { larg: LIM_FALA, linhas: 4 };
    if (ehComentario(t)) return { larg: LIM_FALA, linhas: 3 };
    const ls = baloes(t.original, t).flat();
    return { larg: Math.max(60, ...ls.map(largura)), linhas: Math.max(...baloes(t.original, t).map(b => b.length)) };
  }

  // ---------------- desenho ----------------
  const tinta = document.createElement('canvas'), tg = tinta.getContext('2d');
  function desenharChar(ch, x, y, cor) {
    if (!FONTE) { g.font = '600 16px "Manrope", sans-serif'; g.fillStyle = cor; g.fillText(ch, x, y + 16); return g.measureText(ch).width / ESCALA; }
    const I = FONTE.info; let gl = glifoDe(ch); if (gl == null) gl = I.alter;
    const [esq, larg, av] = FONTE.larg[gl] || I.padrao;
    const k = Math.floor(gl / I.porFolha), r = gl % I.porFolha, cw = I.celula[0], chh = I.celula[1];
    const sx = (r % I.colunas) * (cw + 1) + 1, sy = k * I.H + Math.floor(r / I.colunas) * (chh + 1) + 1;
    tinta.width = cw; tinta.height = chh; tg.clearRect(0, 0, cw, chh); tg.globalCompositeOperation = 'source-over';
    tg.drawImage(FONTE.atlas, sx, sy, cw, chh, 0, 0, cw, chh);
    tg.globalCompositeOperation = 'source-in'; tg.fillStyle = cor; tg.fillRect(0, 0, cw, chh);
    g.imageSmoothingEnabled = true;
    g.drawImage(tinta, 0, 0, larg || cw, chh, x + esq * ESCALA, y, (larg || cw) * ESCALA, chh * ESCALA);
    return av;
  }
  function desenharLinha(l, x, y, cor) { let w = 0; for (const ch of l) w += desenharChar(ch, x + w * ESCALA, y, cor); return w; }
  function rr(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function cena() {
    const c = g.createLinearGradient(0, 0, 0, 240); c.addColorStop(0, '#F2B66B'); c.addColorStop(0.55, '#F7D9A8'); c.addColorStop(1, '#9FB98A');
    g.fillStyle = c; g.fillRect(0, 0, 400, 240);
    g.fillStyle = '#C9A27A'; [[20, 70, 60, 70], [95, 50, 50, 90], [160, 80, 70, 60], [250, 60, 55, 80], [320, 75, 70, 65]].forEach(([x, y, w, h]) => g.fillRect(x, y, w, h));
    g.fillStyle = '#7E9B6C'; g.fillRect(0, 140, 400, 100);
  }

  function desenhar() {
    if (!g) return;
    cena();
    const t = atual, texto = t ? (qual === 'tr' ? textoAtual : t.original) : '';
    const bs = t ? baloes(texto, t) : [[]]; if (pag >= bs.length) pag = 0;
    const linhas = bs[pag] || [], lim = t ? limites(t) : { larg: LIM_FALA, linhas: 4 };
    const fala = ehFala(t) || ehComentario(t);
    // caixa
    const altura = Math.max(lim.linhas, linhas.length, 1) * LH + 22;
    const y0 = fala ? 236 - altura : Math.round(120 - altura / 2);
    g.save(); rr(52, y0, 296, altura, 12); g.fillStyle = 'rgba(255,252,240,.96)'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#3A2E25'; g.stroke(); g.restore();
    // placa de quem fala
    const placa = fala && t && t.info && t.info.placa;
    if (placa) {
      const w = Math.round(largura(placa) * ESCALA) + 22;
      g.save(); rr(58, y0 - 14, w, 22, 11); g.fillStyle = '#E0573A'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#FFF6E5'; g.stroke(); g.restore();
      desenharLinha(placa, 69, y0 - 12, '#FFFFFF');
    }
    // limite de largura
    const x0 = X0, yT = y0 + 11;
    g.strokeStyle = 'rgba(160,60,40,.45)'; g.setLineDash([3, 3]); g.lineWidth = 1;
    g.beginPath(); g.moveTo(x0 + lim.larg * ESCALA + 0.5, yT - 2); g.lineTo(x0 + lim.larg * ESCALA + 0.5, yT + Math.max(lim.linhas, linhas.length) * LH); g.stroke(); g.setLineDash([]);
    if (t && !texto) { g.fillStyle = '#9A8A78'; g.font = 'italic 600 13px "Manrope", sans-serif'; g.fillText('(sem tradução)', x0, yT + 15); }
    else linhas.forEach((l, i) => desenharLinha(l, x0, yT + i * LH, i >= lim.linhas ? '#C0392B' : '#2B221C'));
    const maiorAqui = Math.max(0, ...linhas.map(largura));
    const pe = el.querySelector('[data-pv=pag]');
    pe.innerHTML = bs.length > 1 ? `<button type="button" class="btn ghost peq" data-pv-pag>balão ${pag + 1}/${bs.length} ▸</button>` : `${linhas.length} linha${linhas.length === 1 ? '' : 's'} · ${maiorAqui} de ${lim.larg}`;
    // avisos
    const al = el.querySelector('[data-pv=alertas]');
    if (!t) { al.innerHTML = ''; return; }
    const avisos = [], aviso = (tipo, txt) => avisos.push(`<div class="aviso ${tipo}">${txt}</div>`);
    if (!texto) aviso('', qual === 'tr' ? 'Este texto ainda não foi traduzido (o jogo mostra o original).' : 'Original vazio.');
    else {
      const todas = bs.flat(), maior = Math.max(0, ...todas.map(largura)), maisLinhas = Math.max(...bs.map(b => b.length));
      if (maior > lim.larg) aviso('erro', `A linha mais longa mede ${maior}; o limite é ${lim.larg}${fala ? ' (a largura da caixa de texto)' : ' (a linha mais longa do original)'}. Quebre a linha${ehComentario(t) ? ' com ▼' : ' com Enter'}.`);
      else aviso('ok', `Dentro da largura · linha mais longa: ${maior} de ${lim.larg}.`);
      if (maisLinhas > lim.linhas) aviso('erro', `Um balão ficou com ${maisLinhas} linhas; o máximo é ${lim.linhas}. Use {balao} para continuar num balão novo.`);
      const f = faltando(texto);
      if (f.length) aviso('erro', `A fonte do jogo não tem: ${f.map(c => `<b>${esc(c)}</b>`).join(' ')} — no jogo aparece outro símbolo no lugar.`);
    }
    if (!FONTE) aviso('', 'Fonte do jogo não carregada: medidas aproximadas.');
    al.innerHTML = avisos.join('');
  }

  async function iniciar(elemento, api) {
    el = elemento;
    el.innerHTML = `<div class="pv-cop">
      <div class="pv-barra">
        <div class="seg" data-pv="qual"><button type="button" data-v="tr" aria-pressed="true">Tradução</button><button type="button" data-v="orig" aria-pressed="false">Original</button></div>
        <span class="note pv-pag" data-pv="pag"></span>
      </div>
      <div class="pv-alertas" data-pv="alertas"></div>
      <canvas width="400" height="240" class="pv-canvas" aria-label="Prévia da tela superior do 3DS"></canvas>
    </div>`;
    g = el.querySelector('canvas').getContext('2d');
    el.querySelector('[data-pv=qual]').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      el.querySelectorAll('[data-pv=qual] button').forEach(x => x.setAttribute('aria-pressed', x === b)); qual = b.dataset.v; pag = 0; desenhar();
    });
    el.querySelector('[data-pv=pag]').addEventListener('click', (e) => { if (e.target.closest('[data-pv-pag]')) { pag++; desenhar(); } });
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

  // entrada: o texto selecionado · texto: a tradução atual (enquanto digita)
  function mostrar(entrada, texto) {
    if (!atual || atual.k !== entrada.k) pag = 0;
    atual = entrada; textoAtual = texto || '';
    desenhar();
  }

  window.E4TPrevias = window.E4TPrevias || {};
  window.E4TPrevias['attack-of-the-friday-monsters'] = { iniciar, mostrar };
})();
