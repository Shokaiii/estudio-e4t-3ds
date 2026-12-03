// Prévia do New Love Plus+ (roda na interface do Estúdio).
// Tela superior do 3DS (400×240) com a janela de fala: o texto é desenhado com a fonte das falas do jogo
// (img.bin 5371, 14×14, com as letras do português e as folhas editadas na aba Imagens), em tamanho real.
// A quebra de linha imita a do jogo: cada caractere ASCII ou letra acentuada conta 1 coluna, o resto 2; a linha
// quebra antes do caractere que passa de 30 colunas (26 nos botões de escolha). O jogo quebra NO MEIO da palavra:
// use Enter para quebrar as linhas no lugar certo. Os códigos ▲...▲ contam com um tamanho estimado (o jogo troca
// pelo nome, apelido, horário...).
'use strict';
(function () {
  const COL_FALA = 30, COL_ESCOLHA = 26, MAX_LINHAS = 5, LH = 17;
  // larguras estimadas dos códigos (em colunas)
  const MARCAS = { '▲苗字▲': 10, '▲名前▲': 10, '▲主人公＊▲': 10, '▲新主人公▲': 10, '▲彼女＊＊▲': 10, '▲ＨＮ＊＊＊＊▲': 10, '▲高嶺＊＊▲': 10, '▲小早川＊▲': 10,
    '▲姉ヶ崎＊▲': 10, '▲月▲': 9, '▲現在月▲': 9, '▲日▲': 4, '▲現在日▲': 4, '▲曜日▲': 9, '▲現在曜日▲': 9, '▲時▲': 5, '▲時刻▲': 8, '▲現在時刻▲': 8, '●': 2 };
  const MARCA_PADRAO = 16;
  let el, g, FONTE = null, atual = null, textoAtual = '', qual = 'tr';
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------------- colunas (como o jogo conta) ----------------
  function colunasDe(cp) {
    if (cp < 0x80 || cp === 0xAA || cp === 0xBA) return 1;
    if (cp === 0xD7 || cp === 0xF7) return 2;
    return cp >= 0xC0 && cp < 0x250 ? 1 : 2;
  }
  // texto -> peças: { s, col, marca? }
  function pecas(linha) {
    const r = [], rx = /▲[^▲\n]*▲|●|[\s\S]/gu;
    let m;
    while ((m = rx.exec(linha))) {
      const s = m[0];
      if (s.length > 1 && s[0] === '▲' || s === '●') r.push({ s, col: MARCAS[s] || MARCA_PADRAO, marca: true });
      else r.push({ s, col: colunasDe(s.codePointAt(0)) });
    }
    return r;
  }
  // quebra como o jogo: antes da peça que passa do limite (as linhas do Enter continuam valendo)
  function quebrar(texto, lim) {
    const linhas = [];
    for (const bruta of String(texto).split('\n')) {
      let atualL = [], c = 0, auto = false;
      for (const p of pecas(bruta)) {
        if (c + p.col > lim && atualL.length) { linhas.push({ pecas: atualL, col: c, auto }); atualL = []; c = 0; auto = true; }
        atualL.push(p); c += p.col;
      }
      linhas.push({ pecas: atualL, col: c, auto });
    }
    return linhas;
  }
  const ehEscolha = (t) => t && t.info && t.info.tipo === 'escolha';

  // ---------------- desenho ----------------
  const tinta = document.createElement('canvas'), tg = tinta.getContext('2d');
  function glifo(ch) { if (!FONTE) return null; const k = FONTE.mapa.get(ch.codePointAt(0)); return k == null ? null : k; }
  function desenharChar(ch, x, y, cor) {
    if (!FONTE) { g.font = '600 13px "Manrope", sans-serif'; g.fillStyle = cor; g.fillText(ch, x, y + 12); return colunasDe(ch.codePointAt(0)) * 7; }
    let k = glifo(ch);
    if (ch === ' ' || ch === '　') return ch === ' ' ? FONTE.larg[glifo('!') ?? 0][1] || 7 : 14;
    if (k == null) { g.strokeStyle = '#C0392B'; g.strokeRect(x + 1.5, y + 1.5, 11, 11); return 14; }
    const [cx, av] = FONTE.larg[k], w = FONTE.w, h = FONTE.h;
    const img = new ImageData(w, h);
    for (let p = 0; p < w * h; p++) { img.data[p * 4] = img.data[p * 4 + 1] = img.data[p * 4 + 2] = 255; img.data[p * 4 + 3] = FONTE.alfa[k * w * h + p]; }
    tinta.width = w; tinta.height = h; tg.putImageData(img, 0, 0);
    tg.globalCompositeOperation = 'source-in'; tg.fillStyle = cor; tg.fillRect(0, 0, w, h); tg.globalCompositeOperation = 'source-over';
    g.drawImage(tinta, cx, 0, av, h, x, y, av, h);
    return av;
  }
  function desenharLinha(l, x, y, cor) {
    let w = 0;
    for (const p of l.pecas) {
      if (p.marca) {           // código: uma caixa com o tamanho estimado
        const larg = p.col * 7;
        g.fillStyle = 'rgba(214,120,150,.25)'; g.fillRect(x + w, y + 1, larg - 1, 13);
        g.fillStyle = '#B04A6E'; g.font = '600 9px "Manrope", sans-serif'; g.fillText(p.s === '●' ? 'eu' : 'código', x + w + 2, y + 10);
        w += larg; continue;
      }
      w += desenharChar(p.s, x + w, y, cor);
    }
    return w;
  }
  function rr(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function cena() {
    const c = g.createLinearGradient(0, 0, 0, 240); c.addColorStop(0, '#BFD9F2'); c.addColorStop(0.6, '#F4E7EF'); c.addColorStop(1, '#E7C9D6');
    g.fillStyle = c; g.fillRect(0, 0, 400, 240);
    g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(200, 92, 46, 58, 0, 0, Math.PI * 2); g.fill();
  }

  function desenhar() {
    if (!g) return;
    cena();
    const t = atual, texto = t ? (qual === 'tr' ? textoAtual : t.original) : '';
    const lim = ehEscolha(t) ? COL_ESCOLHA : COL_FALA;
    const linhas = t && texto ? quebrar(texto, lim) : [];
    const larguraCaixa = lim * 7 + 28, x0 = Math.round((400 - larguraCaixa) / 2) + 14;
    if (ehEscolha(t)) {
      // botão de escolha
      const alt = Math.max(1, linhas.length) * LH + 12, y0 = 120 - alt / 2;
      g.save(); rr(x0 - 14, y0, larguraCaixa, alt, alt / 2 > 18 ? 18 : alt / 2); g.fillStyle = 'rgba(255,255,255,.95)'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#E07FA3'; g.stroke(); g.restore();
      linhas.forEach((l, i) => desenharLinha(l, x0, y0 + 7 + i * LH, i >= 2 ? '#C0392B' : '#4A3440'));
    } else {
      const n = Math.max(3, linhas.length), alt = n * LH + 16, y0 = 236 - alt;
      g.save(); rr(x0 - 14, y0, larguraCaixa, alt, 10); g.fillStyle = 'rgba(255,255,255,.93)'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#D9799B'; g.stroke(); g.restore();
      const nome = t && t.info && t.info.falante;
      if (nome) {
        g.font = '600 12px "Manrope", sans-serif';
        const w = Math.max(48, [...nome].reduce((a, ch) => a + colunasDe(ch.codePointAt(0)) * 7, 0) + 16);
        g.save(); rr(x0 - 8, y0 - 12, w, 18, 9); g.fillStyle = '#D9799B'; g.fill(); g.restore();
        desenharLinha({ pecas: pecas(nome) }, x0, y0 - 10, '#FFFFFF');
      }
      linhas.forEach((l, i) => desenharLinha(l, x0, y0 + 9 + i * LH, i >= MAX_LINHAS ? '#C0392B' : '#3A2A33'));
    }
    // limite de largura
    g.strokeStyle = 'rgba(190,60,90,.45)'; g.setLineDash([3, 3]); g.lineWidth = 1;
    g.beginPath(); g.moveTo(x0 + lim * 7 + 0.5, 6); g.lineTo(x0 + lim * 7 + 0.5, 234); g.stroke(); g.setLineDash([]);
    if (t && !texto) { g.fillStyle = '#9A8A90'; g.font = 'italic 600 13px "Manrope", sans-serif'; g.fillText('(sem tradução)', x0, 200); }

    const pe = el.querySelector('[data-pv=pag]');
    const maior = Math.max(0, ...linhas.map(l => l.col));
    pe.textContent = t ? `${linhas.length} linha${linhas.length === 1 ? '' : 's'} · maior: ${maior} de ${lim} colunas` : '';
    // avisos
    const al = el.querySelector('[data-pv=alertas]');
    if (!t) { al.innerHTML = ''; return; }
    const avisos = [], aviso = (tipo, txt) => avisos.push(`<div class="aviso ${tipo}">${txt}</div>`);
    if (!texto) aviso('', qual === 'tr' ? 'Este texto ainda não foi traduzido (o jogo mostra o original).' : 'Original vazio.');
    else {
      const autos = linhas.filter(l => l.auto).length;
      if (autos && /[A-Za-zÀ-ɏ]/.test(texto)) aviso('erro', `${autos} linha${autos > 1 ? 's passam' : ' passa'} de ${lim} colunas e o jogo quebra no meio da palavra. Use Enter para quebrar antes.`);
      else if (autos) aviso('', `O jogo quebra ${autos} linha${autos > 1 ? 's' : ''} sozinho (passa de ${lim} colunas).`);
      else aviso('ok', `Dentro da largura · linha mais longa: ${maior} de ${lim} colunas.`);
      if (ehEscolha(t) && linhas.length > 2) aviso('erro', `O botão de escolha mostra 2 linhas; este ficou com ${linhas.length}.`);
      if (!ehEscolha(t) && linhas.length > MAX_LINHAS) aviso('erro', `Ficou com ${linhas.length} linhas; as falas originais usam até ${MAX_LINHAS}.`);
      if (FONTE) {
        const falta = new Set();
        for (const l of linhas) for (const p of l.pecas) if (!p.marca && p.s !== ' ' && p.s !== '　' && glifo(p.s) == null) falta.add(p.s);
        if (falta.size) aviso('erro', `A fonte do jogo não tem: ${[...falta].map(c => `<b>${esc(c)}</b>`).join(' ')} — aparece um espaço no lugar.`);
      }
      if (linhas.some(l => l.pecas.some(p => p.marca))) aviso('', 'As caixas cor-de-rosa são códigos (▲...▲): o jogo troca pelo nome, apelido, horário... A largura deles é uma estimativa.');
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
      el.querySelectorAll('[data-pv=qual] button').forEach(x => x.setAttribute('aria-pressed', x === b)); qual = b.dataset.v; desenhar();
    });
    try {
      const f = await api.recurso('fonte');
      if (f) FONTE = { w: f.w, h: f.h, mapa: new Map(f.mapa), larg: f.larg, alfa: f.alfa instanceof Uint8Array ? f.alfa : Uint8Array.from(Object.values(f.alfa)) };
    } catch (e) { console.error(e); }
    desenhar();
  }

  // entrada: o texto selecionado · texto: a tradução atual (enquanto digita)
  function mostrar(entrada, texto) { atual = entrada; textoAtual = texto || ''; desenhar(); }

  window.E4TPrevias = window.E4TPrevias || {};
  window.E4TPrevias['new-love-plus'] = { iniciar, mostrar };
})();
