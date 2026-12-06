// Prévia do Attack of the Friday Monsters! (roda na interface do Estúdio). Tela superior do 3DS (400×240).
//
// Falas (Episódios, Conversas extras, Batalha de cartas, Dicas): o balão montado como o jogo monta — as peças do
// layout msgWin_and_cardBattle (pontas, bordas e miolo, nas posições e tamanhos do layout), a placa e o rosto de
// quem fala (as imagens editadas na aba Imagens, se houver) e o texto com a fonte do jogo, no tamanho, espaçamento,
// sombra e centralização do jogo. Detalhes e endereços do código em lib\balao.js.
//   {2001} no começo → balão de grito (pontas B) · {2003} → marca do episódio · seta quando há outro balão depois.
//   O jogo não quebra linha nas falas: cada Enter é uma linha; mais de 3 linhas aperta o espaço entre elas.
//   A primeira linha fica centralizada e as outras começam no mesmo ponto da primeira.
// Interface (layouts): o texto no tamanho do painel do layout. O jogo quebra a linha sozinho quando o texto passa
//   da largura do painel — a prévia mostra onde.
// Outros textos: caixa simples com a fonte do jogo e o limite da linha mais longa do original.
'use strict';
(function () {
  // ---- medidas do jogo (lib\balao.js) ----
  const FX = 20.64 / 24, FY = 22.04 / 29, ESP_LETRAS = -0.4;
  const MAIOR_ORIGINAL = 273, BORDA = 300, MAX_LINHAS = 4;
  const POSICOES = [
    ['Embaixo (padrão)', 0, -64], ['Embaixo, à esquerda', -46, -64], ['Embaixo, à direita', 48, -64],
    ['Em cima', 0, 64], ['Em cima, à esquerda', -46, 64], ['Em cima, à direita', 48, 64],
    ['No meio', 0, 8], ['No meio, à esquerda', -46, 8], ['No meio, à direita', 48, 8],
  ];
  const BALAO = /\{balao(?::\d+)?\}/;
  const FALAS = new Set(['episodios', 'extras', 'cartas', 'dicas']);
  const LIM_SIMPLES = 340, ESC_SIMPLES = 22 / 29;

  let el, g, api, FONTE = null, PECAS = null, atual = null, textoAtual = '', qual = 'tr', pag = 0, pos = 0;
  const falantes = new Map(), paineis = new Map();
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const X = (x) => 200 + x, Y = (y) => 120 - y;     // layout (centro, y para cima) → canvas

  // ---------------- texto e medidas ----------------
  const visivel = (s) => String(s).replace(/\{[^{}]*\}/g, '');
  const ehFala = (t) => t && FALAS.has(t.grupo);
  const ehComentario = (t) => t && t.grupo === 'comentarios';
  const ehLayout = (t) => t && /\.bclyt$/i.test(t.vpath || '');
  const paginas = (s) => String(s).split(BALAO);
  const glifoDe = (ch) => { const gl = FONTE && FONTE.mapa.get(ch.codePointAt(0)); return gl == null ? null : gl; };
  function metr(ch) {
    if (!FONTE) return [0, 12, 12];
    const gl = glifoDe(ch);
    return FONTE.larg[gl == null ? FONTE.info.alter : gl] || FONTE.info.padrao;
  }
  // largura em pixels de uma linha (fx = escala horizontal, esp = espaço entre letras)
  function larguraPx(l, fx, esp) { const cs = [...l]; return cs.reduce((a, ch) => a + metr(ch)[2] * fx, 0) + Math.max(0, cs.length - 1) * esp; }
  const larguraFonte = (l) => [...l].reduce((a, ch) => a + metr(ch)[2], 0);
  const faltando = (s) => { if (!FONTE) return []; const r = new Set(); for (const ch of visivel(s)) if (ch !== '\n' && ch !== '▼' && glifoDe(ch) == null) r.add(ch); return [...r]; };

  // ---------------- desenho ----------------
  const tinta = document.createElement('canvas'), tg = tinta.getContext('2d');
  function desenharChar(ch, x, yTopo, fx, fy, cor) {
    if (!FONTE) { g.font = `600 ${Math.round(29 * fy * 0.8)}px sans-serif`; g.fillStyle = cor; g.fillText(ch, x, yTopo + 29 * fy * 0.8); return; }
    const I = FONTE.info; let gl = glifoDe(ch); if (gl == null) gl = I.alter;
    const [esq, larg] = FONTE.larg[gl] || I.padrao;
    const k = Math.floor(gl / I.porFolha), r = gl % I.porFolha, cw = I.celula[0], chh = I.celula[1];
    const sx = (r % I.colunas) * (cw + 1) + 1, sy = k * I.H + Math.floor(r / I.colunas) * (chh + 1) + 1;
    tinta.width = cw; tinta.height = chh; tg.clearRect(0, 0, cw, chh); tg.globalCompositeOperation = 'source-over';
    tg.drawImage(FONTE.atlas, sx, sy, cw, chh, 0, 0, cw, chh);
    tg.globalCompositeOperation = 'source-in'; tg.fillStyle = cor; tg.fillRect(0, 0, cw, chh);
    g.imageSmoothingEnabled = true;
    const w = larg || cw;
    g.drawImage(tinta, 0, 0, w, chh, x + esq * fx, yTopo, w * fx, chh * fy);
  }
  function desenharLinha(l, x, yTopo, fx, fy, esp, cor) { let px = x; for (const ch of l) { desenharChar(ch, px, yTopo, fx, fy, cor); px += metr(ch)[2] * fx + esp; } }
  // bloco de texto do balão, como aparece no jogo: centralizado na vertical; a primeira linha centralizada na
  // horizontal e as outras começando no mesmo ponto da primeira (conferido no jogo)
  function blocoCentrado(linhas, cx, cy, fx, fy, esp, espLinhas, cor) {
    const alt = 29 * fy, passo = alt + espLinhas, total = (linhas.length - 1) * passo + alt;
    const topo = Y(cy) - total / 2;
    const x0 = X(cx) - larguraPx(linhas[0] || '', fx, esp) / 2;
    linhas.forEach((l, i) => desenharLinha(l, x0, topo + i * passo, fx, fy, esp, cor));
  }

  function imagem(t) {
    if (!t) return null;
    const c = document.createElement('canvas'); c.width = t.W; c.height = t.H;
    const d = new ImageData(new Uint8ClampedArray(t.rgba.buffer ? t.rgba.buffer.slice(t.rgba.byteOffset || 0, (t.rgba.byteOffset || 0) + t.W * t.H * 4) : t.rgba), t.W, t.H);
    c.getContext('2d').putImageData(d, 0, 0);
    return c;
  }
  function peca(img, cx, cy, w, h, { origem = 'centro', virarV = false } = {}) {
    if (!img) return;
    const x0 = origem === 'esquerda' ? X(cx) : X(cx) - w / 2, y0 = Y(cy) - h / 2;
    g.save(); g.imageSmoothingEnabled = false;
    if (virarV) { g.translate(0, y0 * 2 + h); g.scale(1, -1); }
    g.drawImage(img, x0, y0, w, h);
    g.restore();
  }
  function cena() {
    const c = g.createLinearGradient(0, 0, 0, 240); c.addColorStop(0, '#F2B66B'); c.addColorStop(0.55, '#F7D9A8'); c.addColorStop(1, '#9FB98A');
    g.fillStyle = c; g.fillRect(0, 0, 400, 240);
    g.fillStyle = '#C9A27A'; [[20, 70, 60, 70], [95, 50, 50, 90], [160, 80, 70, 60], [250, 60, 55, 80], [320, 75, 70, 65]].forEach(([x, y, w, h]) => g.fillRect(x, y, w, h));
    g.fillStyle = '#7E9B6C'; g.fillRect(0, 140, 400, 100);
  }

  // ---------------- balão das falas ----------------
  function desenharBalao(t, texto) {
    const pgs = paginas(texto); if (pag >= pgs.length) pag = 0;
    const bruto = pgs[pag] || '', grito = /^\{2001\}/.test(bruto), marca = /^(\{2001\})?\{2003\}/.test(bruto);
    const linhas = visivel(bruto).split('\n');
    const [, bx, by] = POSICOES[pos];
    const P = PECAS || {};
    const ponta0 = P[grito ? 'msg_win_B0' : 'msg_win_A0'], ponta1 = P[grito ? 'msg_win_B1' : 'msg_win_A1'];
    // miolo (Window_01): a cor de dentro do balão, a mesma do meio das pontas
    if (ponta0) {
      const d = ponta0.getContext('2d').getImageData(ponta0.width - 1, ponta0.height >> 1, 1, 1).data;
      g.fillStyle = `rgba(${d[0]},${d[1]},${d[2]},${d[3] / 255})`;
    } else g.fillStyle = 'rgba(0,0,0,.53)';
    g.fillRect(X(bx - 104), Y(by + 28), 208, 56);
    peca(ponta0, bx - 132, by, 56, 96);
    peca(ponta1, bx + 132, by, 56, 96);
    peca(P.msg_win_y, bx - 104, by + 36, 208, 16, { origem: 'esquerda', virarV: true });
    peca(P.msg_win_y, bx - 104, by - 36, 208, 16, { origem: 'esquerda' });
    if (!PECAS) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(X(bx - 158), Y(by + 46), 316, 92); }
    // placa e rosto
    const f = t.info && t.info.falante != null ? falantes.get(t.info.falante) : null;
    if (f && f.placa) peca(f.placa, bx - 56, by + 42, 144, 24);
    else if (t.info && t.info.placa && !f) {  // ainda carregando: nome em texto
      g.fillStyle = '#fff'; g.font = '700 12px sans-serif'; g.fillText(t.info.placa, X(bx - 120), Y(by + 38));
    }
    if (f && f.rosto) peca(f.rosto, bx - 139, by + 38, 32, 32);
    if (marca) { peca(P.epi_mk_07, bx + 128, by + 18, 27, 27); peca(P.epi_mk_00, bx + 128, by - 6, 22.4, 22.4); }
    if (pag < pgs.length - 1) peca(P.page_mk, bx + 116, by - 28, 24, 24);
    // texto: sombra (TextBox_3) e branco (TextBox_3_0) 1 px acima e à esquerda
    const espLinhas = linhas.length > 3 ? -5.5 : -3.5;
    if (!bruto && !texto) return { linhas: [], pgs };
    blocoCentrado(linhas, bx + 2, by, FX, FY, ESP_LETRAS, espLinhas, '#080808');
    blocoCentrado(linhas, bx + 1, by + 1, FX, FY, ESP_LETRAS, espLinhas, '#FFFFFF');
    return { linhas, pgs };
  }

  // ---------------- painel de layout ----------------
  // quebra como o jogo: quando a próxima letra passa da largura do painel, ela vai para a linha de baixo
  function quebrar(texto, pn) {
    const out = [];
    for (const l of visivel(texto).split('\n')) {
      let atualL = '', w = 0;
      for (const ch of l) {
        const a = metr(ch)[2] * (pn.fonteX / 24);
        const nw = atualL ? w + pn.espacoLetras + a : a;
        if (atualL && nw > pn.largura + 0.01) { out.push({ t: atualL, auto: true }); atualL = ch; w = a; } else { atualL += ch; w = nw; }
      }
      out.push({ t: atualL, auto: false });
    }
    return out;
  }
  function desenharPainel(t, texto, pn) {
    const fx = pn.fonteX / 24, fy = pn.fonteY / 29, linhas = quebrar(texto, pn);
    const alt = 29 * fy, passo = alt + pn.espacoLinhas, total = (linhas.length - 1) * passo + alt;
    const w = pn.largura, h = Math.max(pn.altura, total);
    g.save(); g.fillStyle = 'rgba(28,24,40,.82)'; g.fillRect(200 - w / 2 - 10, 120 - h / 2 - 10, w + 20, h + 20); g.restore();
    g.strokeStyle = 'rgba(255,214,102,.9)'; g.setLineDash([3, 3]); g.lineWidth = 1; g.strokeRect(200 - w / 2 + 0.5, 120 - pn.altura / 2 + 0.5, w, pn.altura); g.setLineDash([]);
    const topo = 120 - total / 2;
    linhas.forEach((l, i) => {
      const lw = larguraPx(l.t, fx, pn.espacoLetras);
      const x = pn.alinhamento === 1 ? 200 - lw / 2 : pn.alinhamento === 2 ? 200 + w / 2 - lw : 200 - w / 2;
      desenharLinha(l.t, x, topo + i * passo, fx, fy, pn.espacoLetras, i > 0 && linhas[i - 1].auto ? '#FF8A7A' : '#FFFFFF');
    });
    return linhas;
  }

  // ---------------- caixa simples (outros textos) ----------------
  function desenharSimples(t, texto) {
    const sep = ehComentario(t) ? /▼|\n/ : /\n/;
    const bs = paginas(texto).map(b => visivel(b).split(sep)); if (pag >= bs.length) pag = 0;
    const linhas = bs[pag] || [];
    const lim = ehComentario(t) ? { larg: LIM_SIMPLES, linhas: 3 } : (() => { const o = paginas(t.original).map(b => visivel(b).split(sep)); return { larg: Math.max(60, ...o.flat().map(larguraFonte)), linhas: Math.max(...o.map(b => b.length)) }; })();
    const LH = 19, altura = Math.max(lim.linhas, linhas.length, 1) * LH + 22, y0 = Math.round(120 - altura / 2);
    g.fillStyle = 'rgba(255,252,240,.96)'; g.fillRect(52, y0, 296, altura); g.lineWidth = 3; g.strokeStyle = '#3A2E25'; g.strokeRect(52, y0, 296, altura);
    g.strokeStyle = 'rgba(160,60,40,.45)'; g.setLineDash([3, 3]); g.lineWidth = 1;
    g.beginPath(); g.moveTo(71 + lim.larg * ESC_SIMPLES + 0.5, y0 + 9); g.lineTo(71 + lim.larg * ESC_SIMPLES + 0.5, y0 + 11 + Math.max(lim.linhas, linhas.length) * LH); g.stroke(); g.setLineDash([]);
    linhas.forEach((l, i) => desenharLinha(l, 71, y0 + 11 + i * LH, ESC_SIMPLES, ESC_SIMPLES, 0, i >= lim.linhas ? '#C0392B' : '#2B221C'));
    return { bs, linhas, lim };
  }

  // ---------------- tudo ----------------
  function desenhar() {
    if (!g) return;
    cena();
    const t = atual, texto = t ? (qual === 'tr' ? textoAtual : t.original) : '';
    const al = el.querySelector('[data-pv=alertas]'), pe = el.querySelector('[data-pv=pag]'), ps = el.querySelector('[data-pv=pos]');
    ps.hidden = !ehFala(t);
    const avisos = [], aviso = (tipo, txt) => avisos.push(`<div class="aviso ${tipo}">${txt}</div>`);
    if (!t) { al.innerHTML = ''; pe.textContent = ''; return; }
    if (!texto) aviso('', qual === 'tr' ? 'Este texto ainda não foi traduzido (o jogo mostra o original).' : 'Original vazio.');

    if (ehFala(t)) {
      const { linhas, pgs } = desenharBalao(t, texto);
      const maiorAqui = Math.max(0, ...linhas.map(l => larguraPx(l, FX, ESP_LETRAS)));
      pe.innerHTML = pgs.length > 1 ? `<button type="button" class="btn ghost peq" data-pv-pag>balão ${pag + 1}/${pgs.length} ▸</button>` : `${linhas.length} linha${linhas.length === 1 ? '' : 's'} · ${Math.round(maiorAqui)} px`;
      if (texto) {
        const todas = pgs.map(p => visivel(p).split('\n'));
        const maior = Math.max(0, ...todas.flat().map(l => larguraPx(l, FX, ESP_LETRAS))), maisLinhas = Math.max(...todas.map(b => b.length));
        // as linhas depois da primeira começam onde ela começa: uma linha maior que a primeira avança só para a
        // direita. Conta a distância do centro até a ponta mais longe, dos dois lados.
        const ocupa = Math.max(0, ...todas.map(b => { const w0 = larguraPx(b[0] || '', FX, ESP_LETRAS); return 2 * Math.max(w0 / 2, ...b.map(l => larguraPx(l, FX, ESP_LETRAS) - w0 / 2)); }));
        const desloc = ocupa > maior + 0.5 ? ' (uma linha maior que a primeira avança só para a direita)' : '';
        if (ocupa > BORDA) aviso('erro', `O texto ocupa ${Math.round(ocupa)} px${desloc} e passa da borda do balão (cerca de ${BORDA} px). O jogo não quebra a linha sozinho: quebre com Enter.`);
        else if (ocupa > MAIOR_ORIGINAL) aviso('alerta', `O texto ocupa ${Math.round(ocupa)} px${desloc} — mais que a maior linha do jogo (${MAIOR_ORIGINAL} px). Confira se não encosta na borda.`);
        else aviso('ok', `Dentro do balão · linha mais longa: ${Math.round(maior)} px (a maior do jogo tem ${MAIOR_ORIGINAL}).`);
        if (maisLinhas > MAX_LINHAS) aviso('erro', `Um balão ficou com ${maisLinhas} linhas; o jogo usa no máximo ${MAX_LINHAS}. Use {balao} para continuar num balão novo.`);
      }
      if (!PECAS) aviso('', 'Peças do balão não carregadas: desenho aproximado.');
    } else if (ehLayout(t)) {
      const pn = paineis.get(`${t.vpath}|${t.id}`);
      if (pn) {
        const linhas = desenharPainel(t, texto, pn);
        const auto = linhas.filter(l => l.auto).length;
        pe.textContent = `painel de ${Math.round(pn.largura)} px · ${linhas.length} linha${linhas.length === 1 ? '' : 's'}`;
        if (texto && auto) aviso('erro', `O texto passa da largura do painel (${Math.round(pn.largura)} px) e o jogo quebra a linha sozinho ${auto === 1 ? 'uma vez' : auto + ' vezes'} (as linhas em vermelho).`);
        else if (texto) aviso('ok', `Cabe no painel: ${Math.round(Math.max(...linhas.map(l => larguraPx(l.t, pn.fonteX / 24, pn.espacoLetras))))} de ${Math.round(pn.largura)} px.`);
      } else { desenharSimples(t, texto); pe.textContent = ''; }
    } else {
      const { bs, linhas, lim } = desenharSimples(t, texto);
      pe.innerHTML = bs.length > 1 ? `<button type="button" class="btn ghost peq" data-pv-pag>balão ${pag + 1}/${bs.length} ▸</button>` : `${linhas.length} linha${linhas.length === 1 ? '' : 's'} · ${Math.max(0, ...linhas.map(larguraFonte))} de ${lim.larg}`;
      if (texto) {
        const todas = bs.flat(), maior = Math.max(0, ...todas.map(larguraFonte)), maisLinhas = Math.max(...bs.map(b => b.length));
        if (maior > lim.larg) aviso('erro', `A linha mais longa mede ${maior}; o limite é ${lim.larg}. Quebre a linha${ehComentario(t) ? ' com ▼' : ' com Enter'}.`);
        else aviso('ok', `Dentro da largura · linha mais longa: ${maior} de ${lim.larg}.`);
        if (maisLinhas > lim.linhas) aviso('erro', `Um balão ficou com ${maisLinhas} linhas; o máximo é ${lim.linhas}.`);
      }
    }
    const f = faltando(texto);
    if (texto && f.length) aviso('erro', `A fonte do jogo não tem: ${f.map(c => `<b>${esc(c)}</b>`).join(' ')} — no jogo essas letras não aparecem.`);
    if (!FONTE) aviso('', 'Fonte do jogo não carregada: medidas aproximadas.');
    al.innerHTML = avisos.join('');
  }

  // ---------------- recursos ----------------
  async function carregarFalante(n) {
    if (n == null || falantes.has(n)) return;
    falantes.set(n, null);
    try { const r = await api.recurso('falante', n); falantes.set(n, { placa: imagem(r && r.placa), rosto: imagem(r && r.rosto) }); }
    catch (e) { console.error(e); falantes.set(n, { placa: null, rosto: null }); }
  }
  async function carregarPainel(t) {
    const k = `${t.vpath}|${t.id}`;
    if (paineis.has(k)) return;
    try { const r = await api.recurso('painel', t.vpath, t.id); if (r) paineis.set(k, r); } catch (e) { console.error(e); }
  }

  async function iniciar(elemento, apiPrevia) {
    el = elemento; api = apiPrevia;
    el.innerHTML = `<div class="pv-cop">
      <div class="pv-barra">
        <div class="seg" data-pv="qual"><button type="button" data-v="tr" aria-pressed="true">Tradução</button><button type="button" data-v="orig" aria-pressed="false">Original</button></div>
        <select data-pv="pos" aria-label="Posição do balão" hidden>${POSICOES.map((p, i) => `<option value="${i}">${esc(p[0])}</option>`).join('')}</select>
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
    el.querySelector('[data-pv=pos]').addEventListener('change', (e) => { pos = Number(e.target.value) || 0; desenhar(); });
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
    try {
      const p = await api.recurso('balao');
      if (p) { PECAS = {}; for (const [k, v] of Object.entries(p)) PECAS[k] = imagem(v); }
    } catch (e) { console.error(e); }
    desenhar();
  }

  // entrada: o texto selecionado · texto: a tradução atual (enquanto digita)
  function mostrar(entrada, texto) {
    // outra fala: busca de novo a placa e o rosto (podem ter sido editados na aba Imagens)
    if (!atual || atual.k !== entrada.k) { pag = 0; falantes.clear(); }
    atual = entrada; textoAtual = texto || '';
    desenhar();
    const espera = [];
    if (ehFala(entrada) && entrada.info && entrada.info.falante != null && !falantes.has(entrada.info.falante)) espera.push(carregarFalante(entrada.info.falante));
    if (ehLayout(entrada) && !paineis.has(`${entrada.vpath}|${entrada.id}`)) espera.push(carregarPainel(entrada));
    if (espera.length) Promise.all(espera).then(() => { if (atual === entrada) desenhar(); });
  }

  window.E4TPrevias = window.E4TPrevias || {};
  window.E4TPrevias['attack-of-the-friday-monsters'] = { iniciar, mostrar };
})();
