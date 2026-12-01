// Áudio na interface (etapa 5): o que as abas Áudios, Arquivos e Textos usam em comum.
//  - decodificar e tocar (Web Audio), desenhar a onda
//  - importar a dublagem: o arquivo (WAV, OGG, MP3, FLAC, M4A) é decodificado aqui e convertido para a
//    taxa e o número de canais do original; o programa guarda esse WAV no projeto
//  - o "comparador": ondas do original e da dublagem, tocar juntos ou separados, deslocamento,
//    volumes (só para ouvir), sincronia aprovada, ouvir no formato do jogo, exportar e desfazer
'use strict';
(function () {
  let ctx = null;
  const actx = () => (ctx = ctx || new AudioContext());
  const fmt = (n, d = 2) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const fmtDur = (s) => s == null ? '—' : s >= 60 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')} min` : fmt(s, 1) + ' s';
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const IC = {
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4v16l13-8z"/></svg>',
    stop: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h12v12H6z"/></svg>',
    pausa: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>',
    baixar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v12m0 0-4-4m4 4 4-4M4 21h16"/></svg>',
  };

  async function decodificar(bytes) {
    const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    return actx().decodeAudioData(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength));
  }
  // clip = { buf: AudioBuffer, data: mono para desenhar, dur }
  function clipDe(ab) {
    const d = new Float32Array(ab.length);
    for (let c = 0; c < ab.numberOfChannels; c++) { const ch = ab.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] += ch[i] / ab.numberOfChannels; }
    return { buf: ab, data: d, dur: ab.duration };
  }

  // cache dos áudios já decodificados (original não muda; dublagem/jogo dependem da versão)
  const cache = new Map();
  async function carregar(vpath, qual, versao = '') {
    const k = qual + '|' + vpath + '|' + versao;
    if (cache.has(k)) return cache.get(k);
    const bytes = await E.audioWav(vpath, qual);
    const c = bytes ? clipDe(await decodificar(bytes)) : null;
    if (cache.size > 80) cache.delete(cache.keys().next().value);
    cache.set(k, c);
    return c;
  }
  const versaoDub = (dub) => dub ? `${dub.arquivo}|${dub.duracao}|${dub.off}|${dub.hash || ''}` : '';
  function esquecer(vpath) { for (const k of [...cache.keys()]) if (k.split('|')[1] === vpath) cache.delete(k); }

  // ---------- tocar ----------
  let tocando = null;     // { srcs, aoParar }
  function parar() {
    const t = tocando; tocando = null;
    if (!t) return;
    for (const s of t.srcs) { try { s.stop(); } catch {} }
    if (t.raf) cancelAnimationFrame(t.raf);
    if (t.aoParar) t.aoParar();
  }
  // faixas: [[AudioBuffer, atrasoSeg, volume, inicioSeg?]]
  function tocar(faixas, { fim, aoTique, aoParar } = {}) {
    parar();
    const c = actx(); c.resume();
    const t0 = c.currentTime + 0.05, srcs = [];
    for (const [buf, atraso, vol, ini] of faixas) {
      const s = c.createBufferSource(), g = c.createGain();
      s.buffer = buf; g.gain.value = vol == null ? 1 : vol; s.connect(g).connect(c.destination);
      s.start(t0 + Math.max(0, atraso || 0), Math.max(0, ini || 0)); srcs.push(s);
    }
    const total = fim != null ? fim : Math.max(...faixas.map(([b, a, , i]) => b.duration - (i || 0) + Math.max(0, a || 0)));
    const t = { srcs, aoParar };
    tocando = t;
    const tique = () => {
      if (tocando !== t) return;
      const el = c.currentTime - t0;
      if (el >= total) { parar(); return; }
      if (aoTique) aoTique(Math.max(0, el));
      t.raf = requestAnimationFrame(tique);
    };
    t.raf = requestAnimationFrame(tique);
    return t;
  }
  const estaTocando = (t) => !!t && tocando === t;

  // ---------- converter a dublagem ----------
  function wavDe(ab) {
    const ch = ab.numberOfChannels, n = ab.length, out = new DataView(new ArrayBuffer(44 + n * ch * 2));
    const str = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); out.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true);
    out.setUint16(22, ch, true); out.setUint32(24, ab.sampleRate, true); out.setUint32(28, ab.sampleRate * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true);
    str(36, 'data'); out.setUint32(40, n * ch * 2, true);
    const cs = Array.from({ length: ch }, (_, c) => ab.getChannelData(c));
    let o = 44;
    for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { let v = cs[c][i]; v = v > 1 ? 1 : v < -1 ? -1 : v; out.setInt16(o, Math.round(v * 32767), true); o += 2; }
    return new Uint8Array(out.buffer);
  }
  async function converter(ab, taxa, canais) {
    const oc = new OfflineAudioContext(canais, Math.max(1, Math.ceil(ab.duration * taxa)), taxa);
    const s = oc.createBufferSource(); s.buffer = ab; s.connect(oc.destination); s.start(0);
    return oc.startRendering();
  }
  // Escolhe (ou recebe o caminho arrastado), converte e guarda. -> resultado do programa, ou null se cancelou
  async function importarDublagem(vpaths, info, caminho) {
    const arq = await E.audioArquivo(caminho || null);
    if (!arq) return null;
    let ab;
    try { ab = await decodificar(arq.dados); }
    catch { throw new Error(`Não consegui ler ${arq.nome}. Use WAV, OGG, MP3, FLAC ou M4A.`); }
    const conv = await converter(ab, info.taxa, info.canais);
    const r = await E.audioDublar(vpaths, wavDe(conv), arq.nome);
    for (const v of vpaths) esquecer(v);
    r.nome = arq.nome; r.duracao = conv.duration;
    return r;
  }

  // ---------- onda ----------
  function desenharOnda(canvas, clip, desloc, total, cor, cabeca) {
    const r = canvas.getBoundingClientRect(), dpr = devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(r.width * dpr)); canvas.height = Math.max(1, Math.round(r.height * dpr));
    const x = canvas.getContext('2d'); x.clearRect(0, 0, canvas.width, canvas.height);
    const W = canvas.width, H = canvas.height, meio = H / 2, T = total || 1;
    x.fillStyle = css('--line'); x.fillRect(0, Math.floor(meio), W, 1);
    const passo = T > 30 ? 10 : T > 8 ? 1 : 0.5;
    for (let s = passo; s < T; s += passo) x.fillRect(Math.round(s / T * W), 0, 1, H);
    if (clip) {
      const ini = desloc / T * W, larg = clip.dur / T * W, d = clip.data, k = d.length / Math.max(1, larg);
      x.fillStyle = cor;
      for (let p = 0; p < larg; p++) {
        let mx = 0; const a = Math.floor(p * k), b = Math.min(d.length, Math.floor((p + 1) * k));
        for (let i = a; i < b; i++) { const v = Math.abs(d[i]); if (v > mx) mx = v; }
        const h = Math.max(1, mx * meio * 0.92); x.fillRect(ini + p, meio - h, 1, h * 2);
      }
    }
    if (cabeca != null) { x.fillStyle = css('--fg'); x.fillRect(Math.round(cabeca / T * W), 0, Math.max(1, Math.round(2 * dpr)), H); }
  }

  // arrastar um arquivo para um elemento
  function zonaDeSoltar(el, aoSoltar) {
    el.addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); e.stopPropagation(); el.classList.add('arrastando'); } });
    el.addEventListener('dragleave', () => el.classList.remove('arrastando'));
    el.addEventListener('drop', (e) => {
      el.classList.remove('arrastando');
      const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (!f) return;
      e.preventDefault(); e.stopPropagation();
      const p = E.caminhoDoArquivo(f);
      if (!p) { toast('Não consegui ler o caminho do arquivo arrastado.', true); return; }
      aoSoltar(p);
    });
  }

  // ======================= comparador =======================
  // el: onde desenhar · op.aoMudar(dub, r): a dublagem mudou (para a lista da aba)
  function comparador(el, op = {}) {
    const C = { a: null, aud: null, clipA: null, clipB: null, modo: 'juntos', volA: 80, volB: 100, token: 0, toque: null, timerOff: null, formato: 'mp3' };
    try { C.formato = localStorage.getItem('e4t-aud-fmt') === 'wav' ? 'wav' : 'mp3'; } catch {}

    function montar() {
      const a = C.a, i = a.info, dub = i.dub, ed = i.patchavel && !i.problema;
      el.innerHTML = `
        <div class="cmp">
          <div class="cmp-cab"><span class="label">Comparação</span><span id="cSync"></span>
            <span class="cmp-esp"></span>
            <div class="seg peq" id="cFmt" title="Formato da exportação"><button type="button" data-v="wav" aria-pressed="${C.formato === 'wav'}">WAV</button><button type="button" data-v="mp3" aria-pressed="${C.formato === 'mp3'}">MP3</button></div>
            <button class="btn peq" data-acao="exp-orig" title="Exportar o áudio original no formato escolhido">${IC.baixar}Original</button>
            ${dub ? `<button class="btn peq" data-acao="exp-dub" title="Exportar a dublagem (como foi importada, convertida para a taxa do jogo)">${IC.baixar}Dublagem</button>` : ''}
          </div>
          <div class="trilha"><div class="trilha-info"><b>Original</b><span id="cDurA">${fmtDur(i.duracao)}</span><span class="note">${esc(i.codec || '')} · ${i.taxa ? i.taxa.toLocaleString('pt-BR') + ' Hz' : '?'} · ${i.canais === 1 ? 'mono' : i.canais === 2 ? 'estéreo' : (i.canais || '?') + ' canais'}</span></div>
            <div class="onda" id="cOndaA"><canvas></canvas><div class="onda-msg" id="cMsgA" hidden></div></div></div>
          <div class="trilha"><div class="trilha-info"><b>Dublagem</b><span id="cDurB">${dub ? fmtDur(dub.duracao) : '—'}</span>${dub ? `<span class="note cmp-arq" title="${esc(dub.arquivo)}">${esc(dub.arquivo)}</span>` : ''}
              ${dub && ed ? '<button class="btn peq" data-acao="trocar">Trocar…</button>' : ''}</div>
            <div class="onda${ed ? ' soltar' : ''}" id="cOndaB"><canvas></canvas>
              ${dub ? '' : `<div class="onda-msg vazio">${ed ? 'Arraste o áudio dublado aqui <span class="note">(WAV, OGG, MP3, FLAC ou M4A)</span> <button class="btn peq" data-acao="escolher">Escolher arquivo…</button>'
                : esc(i.problema ? i.problema : 'Este arquivo não é aplicado pelo LayeredFS: só dá para ouvir.')}</div>`}</div></div>
          <div class="regua" id="cRegua"></div>
          <div class="transporte">
            <button class="tocar" id="cTocar" aria-label="Tocar (Espaço)" title="Tocar (Espaço)">${IC.play}</button>
            <div class="seg" id="cModo"><button type="button" data-v="juntos">Juntos</button><button type="button" data-v="a">Só original</button><button type="button" data-v="b">Só dublagem</button></div>
            <span class="tempo" id="cTempo">0,00 / 0,00 s</span>
            <span class="cmp-esp"></span>
            <label class="chk forte"><input type="checkbox" id="cAprov" ${dub && dub.status === 'aprovado' ? 'checked' : ''} ${dub && ed ? '' : 'disabled'}> Sincronia aprovada</label>
          </div>
          <div class="mix">
            <label class="campo-r"><span>Deslocamento da dublagem <output id="cOffOut">${dub ? sinal(dub.off) : '0 ms'}</output></span><input type="range" id="cOff" min="-1000" max="1000" step="10" value="${dub ? dub.off : 0}" ${dub && ed ? '' : 'disabled'}></label>
            <label class="campo-r"><span>Volume do original <output id="cVolAOut">${C.volA}%</output></span><input type="range" id="cVolA" min="0" max="100" value="${C.volA}"></label>
            <label class="campo-r"><span>Volume da dublagem <output id="cVolBOut">${C.volB}%</output></span><input type="range" id="cVolB" min="0" max="100" value="${C.volB}"></label>
          </div>
          ${dub ? `<div class="cmp-dub">
            <span class="pilula ${dub.status}">${dub.status === 'aprovado' ? 'Aprovada' : 'Dublada'}</span>
            <span class="note">${dub.convertida ? 'Já convertida para o formato do jogo.' : 'Será convertida para o formato do jogo no SALVAR.'}</span>
            <span class="cmp-esp"></span>
            <button class="btn peq" data-acao="jogo" title="Converte a dublagem para o formato do jogo (com o deslocamento) e toca o resultado">${IC.play}Ouvir como fica no jogo</button>
            ${ed ? '<button class="btn peq ghost perigo" data-acao="desfazer">Desfazer dublagem</button>' : ''}
          </div>` : ''}
          ${a.vpaths.length > 1 ? `<p class="note">A dublagem vale para os ${a.vpaths.length} lugares onde este som está.</p>` : ''}
        </div>`;
      marcarModo();
      if (ed) zonaDeSoltar($('#cOndaB', el), (p) => importar(p));
    }
    const $ = (s, raiz = el) => raiz.querySelector(s);
    const sinal = (v) => (v > 0 ? '+' : '') + v + ' ms';
    const off = () => (C.a && C.a.info.dub ? C.a.info.dub.off : 0) / 1000;
    function total() {
      const o = off(), A = C.clipA, B = C.clipB;
      if (!A && !B) return C.a ? C.a.info.duracao || 1 : 1;
      return Math.max(A ? A.dur : 0, B ? B.dur + Math.max(0, o) : 0) + Math.max(0, -o);
    }
    function marcarModo() {
      if (!C.clipB && C.modo !== 'a') C.modo = 'a';
      for (const b of el.querySelectorAll('#cModo button')) { b.setAttribute('aria-pressed', b.dataset.v === C.modo); b.disabled = (b.dataset.v !== 'a' && !C.clipB) || (b.dataset.v !== 'b' && !C.clipA); }
    }
    function desenhar(cabeca) {
      if (!C.a || !el.isConnected) return;
      const o = off(), T = total();
      const ca = $('#cOndaA canvas'), cb = $('#cOndaB canvas'); if (!ca) return;
      desenharOnda(ca, C.clipA, Math.max(0, -o), T, css('--onda-a'), cabeca);
      desenharOnda(cb, C.clipB, Math.max(0, o), T, css('--onda-b'), cabeca);
      $('#cRegua').innerHTML = [0, 1, 2, 3, 4].map(k => `<span>${fmt(T * k / 4, 1)} s</span>`).join('');
      if (cabeca == null) $('#cTempo').textContent = `0,00 / ${fmt(T)} s`;
      sincronia();
    }
    function sincronia() {
      const s = $('#cSync'); if (!s) return;
      const A = C.clipA, B = C.clipB;
      if (!A || !B) { s.innerHTML = ''; return; }
      const dif = (B.dur + off()) - A.dur, pct = Math.abs(dif) / A.dur;
      const cls = pct < 0.06 ? 'ok' : pct < 0.15 ? 'aviso' : 'ruim';
      const txt = Math.abs(dif) < 0.03 ? 'Mesma duração' : dif > 0 ? `Dublagem ${fmt(dif)} s mais longa` : `Dublagem ${fmt(-dif)} s mais curta`;
      s.innerHTML = `<span class="sinal ${cls}">${txt} (${fmt(pct * 100, 0)}%)</span>`;
    }

    async function carregarClips() {
      const a = C.a, tk = ++C.token, dub = a.info.dub;
      const [A, B] = await Promise.all([
        a.info.erro ? null : carregar(a.vpaths[0], 'original').catch(e => { const m = $('#cMsgA'); if (m) { m.hidden = false; m.textContent = 'Não consegui ler o original: ' + e.message; } return null; }),
        dub ? carregar(a.vpaths[0], 'dublagem', versaoDub(dub)).catch(() => null) : null,
      ]);
      if (tk !== C.token) return;
      C.clipA = A; C.clipB = B;
      if (A && B) C.modo = 'juntos';
      marcarModo(); desenhar();
    }

    function mostrar(a) {
      pararAqui();
      C.a = { ...a, info: { ...a.info } }; C.clipA = C.clipB = null;
      montar(); desenhar(); carregarClips();
    }

    // ---------- tocar ----------
    function pararAqui() { if (C.toque && estaTocando(C.toque)) parar(); C.toque = null; }
    function botaoTocar(on) { const b = $('#cTocar'); if (b) { b.innerHTML = on ? IC.pausa : IC.play; b.setAttribute('aria-label', on ? 'Parar' : 'Tocar'); } }
    function alternar() {
      if (C.toque && estaTocando(C.toque)) { pararAqui(); return; }
      const A = C.clipA, B = C.clipB, o = off();
      if (!A && !B) { toast('O áudio ainda está carregando.'); return; }
      const faixas = [];
      if (C.modo !== 'b' && A) faixas.push([A.buf, C.modo === 'juntos' ? Math.max(0, -o) : 0, C.volA / 100]);
      // "só dublagem" toca como fica no jogo: com o deslocamento aplicado
      if (C.modo !== 'a' && B) faixas.push(C.modo === 'juntos' ? [B.buf, Math.max(0, o), C.volB / 100] : [B.buf, Math.max(0, o), C.volB / 100, Math.max(0, -o)]);
      if (!faixas.length) return;
      const fim = C.modo === 'juntos' ? total() : C.modo === 'a' ? A.dur : Math.max(0.05, B.dur + o);
      // posição na régua: o original começa em max(0, -o) e a dublagem em max(0, o)
      const desloc = C.modo === 'juntos' ? 0 : Math.max(0, -o);
      C.toque = tocar(faixas, {
        fim, aoTique: (t) => { desenhar(t + (C.modo === 'juntos' ? 0 : desloc)); const tp = $('#cTempo'); if (tp) tp.textContent = `${fmt(t)} / ${fmt(total())} s`; },
        aoParar: () => { botaoTocar(false); desenhar(); },
      });
      botaoTocar(true);
    }

    // ---------- ações ----------
    async function importar(caminho) {
      const a = C.a; if (!a) return;
      try {
        const r = await importarDublagem(a.vpaths, a.info, caminho);
        if (!r) return;
        a.info.dub = r.dub;
        if (a.info.duracao && r.duracao > a.info.duracao * 1.15)
          toast(`A dublagem ficou ${fmt(r.duracao - a.info.duracao)} s mais longa que o original: o jogo pode cortar ou atrasar a cena seguinte.`, true);
        else toast(`Dublagem importada: ${r.nome}`);
        mudou(r);
        mostrar(a);
      } catch (e) { mostrarResultado('Não deu para usar esta dublagem', e.message, []); }
    }
    function mudou(r) { if (PROJ && PROJ.patch && r && 'pendente' in r) { PROJ.patch.pendente = r.pendente; mostrarPendente(); } if (r && r.salvo) mostrarSalvo(r.salvo); if (op.aoMudar) op.aoMudar(C.a.info.dub, C.a); }
    async function ajustar(m) {
      const a = C.a;
      try { const r = await E.audioAjustar(a.vpaths, m); a.info.dub = r.dub; mudou(r); return r; }
      catch (e) { toast(e.message, true); return null; }
    }
    async function exportar(qual) {
      try { const p = await E.audioExportar(C.a.vpaths[0], C.formato, qual, C.a.nome); if (p) toast('Áudio exportado.'); }
      catch (e) { toast('Não consegui exportar: ' + e.message, true); }
    }

    el.addEventListener('click', async (e) => {
      if (!C.a) return;
      if (e.target.closest('#cTocar')) return alternar();
      const m = e.target.closest('#cModo button');
      if (m && !m.disabled) { pararAqui(); C.modo = m.dataset.v; marcarModo(); return; }
      const f = e.target.closest('#cFmt button');
      if (f) { C.formato = f.dataset.v; try { localStorage.setItem('e4t-aud-fmt', C.formato); } catch {} for (const b of el.querySelectorAll('#cFmt button')) b.setAttribute('aria-pressed', b === f); return; }
      const b = e.target.closest('[data-acao]'); if (!b) return;
      switch (b.dataset.acao) {
        case 'escolher': case 'trocar': return importar(null);
        case 'exp-orig': return exportar('original');
        case 'exp-dub': return exportar('dublagem');
        case 'jogo': {
          if (C.toque && estaTocando(C.toque)) { pararAqui(); return; }
          b.disabled = true;
          try {
            const c = await carregar(C.a.vpaths[0], 'jogo', versaoDub(C.a.info.dub));
            if (!c) return;
            C.a.info.dub.convertida = true;
            const nota = el.querySelector('.cmp-dub .note'); if (nota) nota.textContent = 'Já convertida para o formato do jogo.';
            C.toque = tocar([[c.buf, 0, C.volB / 100]], { aoParar: () => botaoTocar(false), aoTique: (t) => { const tp = $('#cTempo'); if (tp) tp.textContent = `${fmt(t)} / ${fmt(c.dur)} s (no jogo)`; } });
            botaoTocar(true);
          } catch (err) { toast('Não consegui converter: ' + err.message, true); }
          finally { b.disabled = false; }
          return;
        }
        case 'desfazer': {
          const r = await perguntar('Desfazer dublagem', 'A dublagem deste áudio sai do projeto e o jogo volta a usar o original (depois do próximo SALVAR).', [['nao', 'Cancelar', 'ghost'], ['sim', 'Desfazer dublagem', 'primary']]);
          if (r !== 'sim') return;
          try { const x = await E.audioDesfazer(C.a.vpaths); for (const v of C.a.vpaths) esquecer(v); C.a.info.dub = null; mudou(x); mostrar(C.a); toast('Dublagem desfeita.'); }
          catch (err) { toast(err.message, true); }
        }
      }
    });
    el.addEventListener('input', (e) => {
      const a = C.a; if (!a) return;
      if (e.target.id === 'cVolA' || e.target.id === 'cVolB') {
        const k = e.target.id === 'cVolA' ? 'volA' : 'volB'; C[k] = +e.target.value;
        $(`#${e.target.id}Out`).textContent = C[k] + '%'; return;
      }
      if (e.target.id === 'cOff' && a.info.dub) {
        pararAqui();
        a.info.dub.off = +e.target.value; a.info.dub.convertida = false;
        $('#cOffOut').textContent = sinal(a.info.dub.off);
        desenhar();
        clearTimeout(C.timerOff);
        C.timerOff = setTimeout(() => ajustar({ off: a.info.dub.off }), 350);
      }
    });
    el.addEventListener('change', async (e) => {
      if (e.target.id !== 'cAprov' || !C.a || !C.a.info.dub) return;
      const r = await ajustar({ status: e.target.checked ? 'aprovado' : 'dublado' });
      if (!r) { e.target.checked = !e.target.checked; return; }
      const p = el.querySelector('.cmp-dub .pilula'); if (p) { p.className = 'pilula ' + r.dub.status; p.textContent = r.dub.status === 'aprovado' ? 'Aprovada' : 'Dublada'; }
    });
    const redesenhar = () => { if (C.a && el.isConnected && el.offsetParent) desenhar(); };
    window.addEventListener('resize', redesenhar);
    // as cores da onda vêm do tema: desenha de novo quando ele muda
    new MutationObserver(redesenhar).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'style'] });

    return {
      mostrar, alternar, parar: pararAqui, desenhar: () => desenhar(),
      // grava o deslocamento que ainda está esperando (antes de trocar de áudio ou de aba)
      async salvarPendente() { if (C.timerOff) { clearTimeout(C.timerOff); C.timerOff = null; if (C.a && C.a.info.dub) await ajustar({ off: C.a.info.dub.off }); } },
    };
  }

  window.Som = { decodificar, clipDe, carregar, esquecer, versaoDub, tocar, parar, estaTocando, importarDublagem, desenharOnda, zonaDeSoltar, comparador, fmtDur, fmt, IC };
})();
