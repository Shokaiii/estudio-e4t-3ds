// Formato de texto do ACNL: .umsbt (o mesmo MSBT em inglês, espanhol e francês, nessa ordem, na ROM
// americana) e o .msbt solto do teclado da tela de toque.
//
// Na aba Textos cada mensagem aparece uma vez, com o texto do idioma escolhido em "Idioma substituído pela
// tradução" (Configurações do Plugin: inglês, espanhol ou francês) e os códigos de controle em forma legível
// (lib\codigos.js). Ao salvar, a tradução entra só no lugar desse idioma; os outros dois ficam como estão
// e aparecem como referência.
//
// ID de cada mensagem: o rótulo do MSBT (LBL1) quando existe; senão "#índice".
'use strict';
const msbt = require('../../../modulos/msbt');
const umsbt = require('../../../modulos/umsbt');
const Codigos = require('./codigos');

const IDIOMAS = ['en', 'es', 'fr'];
const NOME_IDIOMA = { en: 'Inglês', es: 'Espanhol', fr: 'Francês' };
const opc = { codigos: Codigos };
// o .msbt solto do teclado usa códigos de outro sistema: ficam na forma genérica ({grupo.tipo:hex})
const opcDe = (b) => (b.toString('latin1', 0, 8) === 'MsgStdBn' ? { codigos: msbt.GENERICO } : opc);

// idioma que recebe a tradução (configuração do plugin; o que não for en/es/fr vale como inglês)
const idiomaDe = (configPlugin) => { const v = configPlugin && configPlugin.idioma; return IDIOMAS.includes(v) ? v : 'en'; };
const alvo = (opts) => idiomaDe(opts && opts.projeto && opts.projeto.dados && opts.projeto.dados.configPlugin);

// [{ idioma, nome (dentro do umsbt), bytes }]  (um .msbt solto vira um "idioma" só: en)
function idiomas(b) {
  if (b.toString('latin1', 0, 8) === 'MsgStdBn') return [{ idioma: 'en', nome: null, bytes: b }];
  return umsbt.listar(b).map((s, i) => ({ idioma: IDIOMAS[i] || 'idioma' + i, nome: s.nome, bytes: umsbt.extrair(b, s.nome) }));
}

function ler(b, opts) {
  const ls = idiomas(b), a = alvo(opts);
  const l = ls.find(x => x.idioma === a) || ls[0];
  return { entradas: msbt.ler(l.bytes, opcDe(b)).entradas.map(e => ({ id: e.id, rotulo: e.rotulo, indice: e.indice, texto: e.texto })) };
}

// Textos dos outros idiomas da mesma mensagem (para a referência da aba Textos).
function referencias(b, id, idioma = 'en') {
  const r = [];
  for (const l of idiomas(b)) {
    if (l.idioma === idioma) continue;
    const e = msbt.ler(l.bytes, opc).entradas.find(x => x.id === id);
    if (e) r.push({ nome: NOME_IDIOMA[l.idioma] || l.idioma, texto: e.texto });
  }
  return r;
}

function montar(b, traducoes, opts) {
  const ls = idiomas(b), a = alvo(opts);
  const l = ls.find(x => x.idioma === a) || ls[0];
  const r = msbt.montar(l.bytes, traducoes, opcDe(b));
  if (l.nome == null) return r;                                   // .msbt solto
  return { buf: r.buf.equals(l.bytes) ? Buffer.from(b) : umsbt.substituir(b, new Map([[l.nome, r.buf]])), erros: r.erros };
}

const formato = {
  id: 'umsbt-acnl', nome: 'Textos do ACNL (UMSBT/MSBT)', tipo: 'texto', extensoes: ['.umsbt', '.msbt'],
  detectar(nome, b) {
    if (/\.msbt$/i.test(nome)) return b.length >= 0x20 && b.toString('latin1', 0, 8) === 'MsgStdBn';
    if (!/\.umsbt$/i.test(nome)) return false;
    try { idiomas(b); return true; } catch { return false; }
  },
  ler: (b, opts) => ler(b, opts),
  montar,
  validar(texto) { try { msbt.codificar(texto, Codigos); return null; } catch (e) { return e.message; } },
};

module.exports = { formato, referencias, idiomas, idiomaDe, IDIOMAS, NOME_IDIOMA };
