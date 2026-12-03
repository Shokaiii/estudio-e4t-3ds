// Aba Imagens do New Love Plus+: o catálogo das imagens do img.bin e a referência em inglês.
//   Interface      BCLIM dos .arc (menus, botões, telas) — filtro: o nome do .arc
//   Cartões        BCLIM dos .arc ExCard* (cartões de visita das namoradas)
//   Minijogos      texturas .l2mgtex
//   Texturas soltas TEX/TEXI fora dos modelos (abertura, aviso CESA, loja...) — filtro: o pacote
//   Modelos 3D     TEX/TEXI dos pacotes com modelos (personagens, roupas, cenários 3D) — filtro: o pacote
//   Cenários       fotos JPG (bs_*, bg_*) — filtro: o pacote
//   Fonte          as duas fontes das falas e da interface
//   Traduzidas no patch em inglês: tudo o que o patch em inglês mudou (aparece só aqui; precisa da pasta
//   da ROM com o patch, nas Configurações do Plugin) — filtro: o .arc ou o pacote
// Para montar a lista, o plugin lê só os cabeçalhos dos pacotes e descomprime os .arc (alguns segundos na
// primeira vez; depois fica guardada enquanto o programa está aberto).
'use strict';
const fs = require('fs');
const path = require('path');
const IB = require('./imgbin');
const P = require('./pak');
const darc = require('../../../modulos/darc');

const GRUPOS = [
  { id: 'ingles', nome: 'Traduzidas no patch em inglês', descricao: 'Imagens que o patch em inglês mudou: quase sempre as que têm texto.' },
  { id: 'interface', nome: 'Interface' },
  { id: 'cartoes', nome: 'Cartões de visita' },
  { id: 'minijogos', nome: 'Minijogos' },
  { id: 'texturas', nome: 'Texturas soltas' },
  { id: 'modelos', nome: 'Modelos 3D' },
  { id: 'cenarios', nome: 'Cenários (fotos)' },
  { id: 'fonte', nome: 'Fonte' },
];

let pastaIngles = '';
function definirPastaIngles(p) { if (p !== pastaIngles) { pastaIngles = p || ''; catalogo = null; cacheEn.clear(); } }

// leitura aos pedaços de um arquivo qualquer (para o img.bin em inglês)
function leitorArquivo(arq) {
  return (pos, n) => {
    const fd = fs.openSync(arq, 'r');
    try { const b = Buffer.alloc(n); const k = fs.readSync(fd, b, 0, n, pos); return b.subarray(0, k); } finally { fs.closeSync(fd); }
  };
}
const imgIngles = () => { if (!pastaIngles) return null; const a = path.join(pastaIngles, 'romfs', 'img.bin'); return fs.existsSync(a) ? a : null; };

// pacote inteiro (comprimido) de uma entrada
function lerPacote(ler, e) { const tam = IB.tamanhoDe(e, ler); return ler(e.inicio, tam); }

const semNumero = (n) => n.replace(/\.arc$/i, '').replace(/[_]?\d+$/, '') || n;
function grupoArc(nome) { return /^ExCard/i.test(nome) ? 'cartoes' : 'interface'; }

let catalogo = null;
function arquivos(ctx) {
  if (catalogo) return catalogo;
  const lerJ = (p, n) => ctx.lerTrecho(IB.REL, p, n);
  const ents = IB.lerIndice(lerJ);
  const arqEn = imgIngles();
  const lerE = arqEn ? leitorArquivo(arqEn) : null;
  let entsE = null;
  try { if (lerE) { entsE = IB.lerIndice(lerE); if (entsE.length !== ents.length) entsE = null; } } catch { entsE = null; }
  const lista = [];
  const add = (vpath, grupo, filtro) => lista.push({ vpath, grupo, filtro });
  for (const e of IB.comDados(ents)) {
    const nomeE = IB.nomeDe(e), base = IB.REL + '::' + nomeE;
    if (e.tipo === 'FNTB') { add(base, 'fonte', e.i === 5371 ? 'Fonte das falas (14×14)' : 'Fonte da interface (12×13)'); continue; }
    if (e.tipo !== 'PAK ') continue;
    let b;
    try { b = lerPacote(lerJ, e); } catch { continue; }
    let bE = null;
    if (entsE && entsE[e.i] && entsE[e.i].inicio === e.inicio) { try { bE = lerPacote(lerE, entsE[e.i]); if (bE.equals(b)) bE = null; } catch { bE = null; } }
    let p; try { p = P.ler(b); } catch { continue; }
    const its = P.itens(b, p);
    const temModelo = p.els.some(x => x.tipo === 'MDL ' || x.tipo === 'SMES');
    const itsE = bE ? (() => { try { return P.itens(bE); } catch { return null; } })() : null;
    const mudou = (it) => {
      if (!itsE) return false;
      const o = itsE.find(x => x.nome === it.nome); if (!o) return false;
      try { return !P.dadosDe(b, it.el).equals(P.dadosDe(bE, o.el)) || (it.texi && o.texi && !P.dadosDe(b, it.texi).equals(P.dadosDe(bE, o.texi))); } catch { return false; }
    };
    const pacote = `Pacote ${nomeE}`;
    for (const it of its) {
      const t = it.el.tipo, vp = base + '::' + it.nome;
      if (t === 'ARC ') {
        let d, arqs;
        try { d = P.dadosDe(b, it.el); arqs = darc.listar(d); } catch { continue; }
        let dE = null;
        if (itsE) { const o = itsE.find(x => x.nome === it.nome); try { if (o) { dE = P.dadosDe(bE, o.el); if (dE.equals(d)) dE = null; } } catch { dE = null; } }
        for (const a of arqs) {
          if (!/\.bclim$/i.test(a.nome)) continue;
          let en = false;
          if (dE) { try { en = !darc.extrair(dE, a.nome).equals(darc.extrair(d, a.nome)); } catch { en = false; } }
          add(vp + '::' + a.nome, en ? 'ingles' : grupoArc(it.nome), semNumero(it.nome));
        }
      } else if (t === 'TEX ') add(vp, mudou(it) ? 'ingles' : temModelo ? 'modelos' : 'texturas', pacote);
      else if (t === 'L2MG' || /\.l2mgtex$/i.test(it.nome)) add(vp, mudou(it) ? 'ingles' : 'minijogos', pacote);
      else if (t === 'JPG ' || /\.jpe?g$/i.test(it.nome)) add(vp, mudou(it) ? 'ingles' : 'cenarios', pacote);
    }
  }
  catalogo = lista;
  return lista;
}

// referência: o mesmo arquivo no img.bin em inglês (só quando é diferente do original)
const cacheEn = new Map();
function referencias(vpath, original) {
  const arq = imgIngles(); if (!arq) return [];
  const partes = String(vpath).split('::');
  if (partes[0] !== IB.REL || partes.length < 2) return [];
  try {
    const ler = leitorArquivo(arq);
    if (!cacheEn.has('idx')) cacheEn.set('idx', IB.lerIndice(ler));
    const ents = cacheEn.get('idx'), e = ents[IB.idDe(partes[1])];
    if (!e || e.inicio == null) return [];
    const chave = 'pak' + e.i;
    if (!cacheEn.has(chave)) {
      for (const k of [...cacheEn.keys()]) if (k !== 'idx') cacheEn.delete(k);      // guarda só o último pacote
      cacheEn.set(chave, lerPacote(ler, e));
    }
    let b = cacheEn.get(chave);
    for (let k = 2; k < partes.length; k++) b = k === 2 ? P.extrair(b, partes[k]) : darc.extrair(b, partes[k]);
    if (original && b.equals(original)) return [];
    return [{ nome: 'Inglês', bytes: Buffer.from(b) }];
  } catch { return []; }
}

module.exports = { GRUPOS, arquivos, referencias, definirPastaIngles, limpar: () => { catalogo = null; } };
