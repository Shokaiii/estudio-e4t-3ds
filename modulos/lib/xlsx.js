// Planilha .xlsx (Excel, LibreOffice, Google Planilhas) sem bibliotecas externas.
//   gravarXlsx(abas, titulo) -> Buffer   aba = { nome, colunas: [{ titulo, largura }], linhas: [[texto, ...]] }
//     cabeçalho em negrito, primeira linha congelada, filtro, quebra de linha automática.
//   lerXlsx(Buffer) -> [{ nome, linhas: [[texto, ...]] }]
// A gravação veio do Estúdio Code of Princess (ferramentas\\planilha.js).
'use strict';
const zlib = require('zlib');

// ---------- ZIP ----------
const TAB_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = TAB_CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

function zip(arquivos) {               // arquivos: [{ nome, dados: Buffer }]
  const partes = [], centrais = [];
  let pos = 0;
  const agora = new Date();
  const hora = (agora.getHours() << 11) | (agora.getMinutes() << 5) | (agora.getSeconds() >> 1);
  const data = ((agora.getFullYear() - 1980) << 9) | ((agora.getMonth() + 1) << 5) | agora.getDate();
  for (const a of arquivos) {
    const nome = Buffer.from(a.nome, 'utf8'), comp = zlib.deflateRawSync(a.dados, { level: 9 }), crc = crc32(a.dados);
    const loc = Buffer.alloc(30);
    loc.writeUInt32LE(0x04034b50, 0); loc.writeUInt16LE(20, 4); loc.writeUInt16LE(0x0800, 6); loc.writeUInt16LE(8, 8);
    loc.writeUInt16LE(hora, 10); loc.writeUInt16LE(data, 12); loc.writeUInt32LE(crc, 14);
    loc.writeUInt32LE(comp.length, 18); loc.writeUInt32LE(a.dados.length, 22); loc.writeUInt16LE(nome.length, 26);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8); cen.writeUInt16LE(8, 10);
    cen.writeUInt16LE(hora, 12); cen.writeUInt16LE(data, 14); cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(comp.length, 20); cen.writeUInt32LE(a.dados.length, 24); cen.writeUInt16LE(nome.length, 28); cen.writeUInt32LE(pos, 42);
    partes.push(loc, nome, comp); centrais.push(cen, nome);
    pos += 30 + nome.length + comp.length;
  }
  const dir = Buffer.concat(centrais), fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(arquivos.length, 8); fim.writeUInt16LE(arquivos.length, 10);
  fim.writeUInt32LE(dir.length, 12); fim.writeUInt32LE(pos, 16);
  return Buffer.concat([...partes, dir, fim]);
}

// ---------- XLSX ----------
const xml = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const coluna = i => { let s = ''; i++; while (i) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = (i - 1 - r) / 26; } return s; };

// Nome de aba válido: até 31 caracteres, sem : \ / ? * [ ], sem apóstrofo nas pontas, único.
function nomesDeAba(nomes) {
  const usados = new Set();
  return nomes.map(n => {
    let s = String(n || '').replace(/[:\\/?*[\]]/g, '').replace(/\s+/g, ' ').trim().replace(/^'+|'+$/g, '') || 'Sem nome';
    s = s.slice(0, 31);
    let f = s, k = 2;
    while (usados.has(f.toLowerCase())) { const suf = ` (${k++})`; f = s.slice(0, 31 - suf.length) + suf; }
    usados.add(f.toLowerCase());
    return f;
  });
}

function planilhaXml(aba) {
  const ncol = aba.colunas.length, ult = coluna(ncol - 1), nlin = aba.linhas.length + 1;
  const cel = (c, r, v, estilo) => v == null || v === '' ? `<c r="${coluna(c)}${r}" s="${estilo}"/>`
    : `<c r="${coluna(c)}${r}" s="${estilo}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
  const linhas = [`<row r="1">${aba.colunas.map((c, i) => cel(i, 1, c.titulo, 1)).join('')}</row>`];
  aba.linhas.forEach((l, j) => linhas.push(`<row r="${j + 2}">${aba.colunas.map((_, i) => cel(i, j + 2, l[i], 2)).join('')}</row>`));
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    `<dimension ref="A1:${ult}${nlin}"/>` +
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews>' +
    '<sheetFormatPr defaultRowHeight="15"/>' +
    `<cols>${aba.colunas.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.largura || 20}" customWidth="1"/>`).join('')}</cols>` +
    `<sheetData>${linhas.join('')}</sheetData>` +
    `<autoFilter ref="A1:${ult}${nlin}"/>` +
    '<pageMargins left="0.511811024" right="0.511811024" top="0.787401575" bottom="0.787401575" header="0.31496062" footer="0.31496062"/>' +
    '</worksheet>';
}

function gravarXlsx(abas, titulo) {
  if (!abas.length) throw new Error('Nada para exportar.');
  const nomes = nomesDeAba(abas.map(a => a.nome));
  const arqs = [];
  const add = (nome, s) => arqs.push({ nome, dados: Buffer.from(s, 'utf8') });
  const cab = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  add('[Content_Types].xml', cab + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    abas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
    '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>');
  add('_rels/.rels', cab + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
    '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>');
  const iso = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  add('docProps/core.xml', cab + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
    `<dc:title>${xml(titulo || 'Estúdio E4T 3DS')}</dc:title><dc:creator>Estúdio E4T 3DS</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${iso}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${iso}</dcterms:modified></cp:coreProperties>`);
  add('docProps/app.xml', cab + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Estúdio E4T 3DS</Application></Properties>');
  add('xl/workbook.xml', cab + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<bookViews><workbookView/></bookViews><sheets>' +
    nomes.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets>' +
    '<definedNames>' + abas.map((a, i) => `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${xml(nomes[i].replace(/'/g, "''"))}'!$A$1:$${coluna(a.colunas.length - 1)}$${a.linhas.length + 1}</definedName>`).join('') + '</definedNames>' +
    '</workbook>');
  add('xl/_rels/workbook.xml.rels', cab + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    abas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') +
    `<Relationship Id="rId${abas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  add('xl/styles.xml', cab + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts>' +
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9E1F2"/><bgColor indexed="64"/></patternFill></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
    '<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
  abas.forEach((a, i) => add(`xl/worksheets/sheet${i + 1}.xml`, planilhaXml(a)));
  return zip(arqs);
}


// ---------- leitura ----------
// Lê um .xlsx (inclusive salvo pelo Excel, LibreOffice ou Google Planilhas): só os textos das células.
// -> [{ nome, linhas: [[texto, ...]] }]   (linhas e colunas vazias viram '')
function abrirZip(buf) {
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('O arquivo não é uma planilha .xlsx.');
  const n = buf.readUInt16LE(e + 10), ini = buf.readUInt32LE(e + 16), mapa = new Map();
  let p = ini;
  for (let i = 0; i < n; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const metodo = buf.readUInt16LE(p + 10), comp = buf.readUInt32LE(p + 20), ln = buf.readUInt16LE(p + 28), lx = buf.readUInt16LE(p + 30), lc = buf.readUInt16LE(p + 32), loc = buf.readUInt32LE(p + 42);
    const nome = buf.toString('utf8', p + 46, p + 46 + ln);
    mapa.set(nome, { metodo, comp, loc });
    p += 46 + ln + lx + lc;
  }
  return (nome) => {
    const x = mapa.get(nome); if (!x) return null;
    const d = x.loc + 30 + buf.readUInt16LE(x.loc + 26) + buf.readUInt16LE(x.loc + 28);
    const bruto = buf.subarray(d, d + x.comp);
    return (x.metodo === 8 ? zlib.inflateRawSync(bruto) : bruto).toString('utf8');
  };
}
const desxml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&')
  .replace(/_x000D_/g, '\r').replace(/\r\n?/g, '\n');
// texto de um <si> ou <is>: junta os <t> (inclusive dos trechos com formatação <r>), sem a parte fonética <rPh>
const textoDe = (s) => { s = s.replace(/<rPh\b[\s\S]*?<\/rPh>/g, ''); let r = ''; for (const m of s.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t(?:\s[^>]*)?\/>/g)) r += m[1] ? desxml(m[1]) : ''; return r; };
const colunaN = (ref) => { const l = ref.replace(/\d+/g, ''); let n = 0; for (const c of l) n = n * 26 + (c.charCodeAt(0) - 64); return n - 1; };
function lerXlsx(buf) {
  const ler = abrirZip(buf);
  const wb = ler('xl/workbook.xml');
  if (!wb) throw new Error('O arquivo não é uma planilha .xlsx.');
  const rels = ler('xl/_rels/workbook.xml.rels') || '';
  const alvo = new Map([...rels.matchAll(/<Relationship\b[^>]*>/g)].map(m => [(/Id="([^"]+)"/.exec(m[0]) || [])[1], (/Target="([^"]+)"/.exec(m[0]) || [])[1]]));
  const ss = ler('xl/sharedStrings.xml');
  const comp = ss ? [...ss.matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map(m => m[1] ? textoDe(m[1]) : '') : [];
  const abas = [];
  for (const m of wb.matchAll(/<sheet\b[^>]*>/g)) {
    const nome = desxml((/name="([^"]*)"/.exec(m[0]) || [])[1] || '');
    const id = (/r:id="([^"]+)"/.exec(m[0]) || [])[1];
    let t = alvo.get(id) || ''; t = t.startsWith('/') ? t.slice(1) : 'xl/' + t.replace(/^\.\//, '');
    const xmlAba = ler(t); if (!xmlAba) continue;
    const linhas = [];
    for (const r of xmlAba.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
      const nr = +((/r="(\d+)"/.exec(r[1]) || [])[1] || linhas.length + 1) - 1;
      const linha = [];
      let col = 0;
      for (const c of r[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = (/r="([A-Z]+\d+)"/.exec(c[1]) || [])[1];
        if (ref) col = colunaN(ref);
        const tipo = (/t="([^"]+)"/.exec(c[1]) || [])[1], dentro = c[2] || '';
        let v = '';
        if (tipo === 'inlineStr') v = textoDe(dentro);
        else { const vv = /<v>([\s\S]*?)<\/v>/.exec(dentro); if (vv) v = tipo === 's' ? (comp[+vv[1]] || '') : desxml(vv[1]); }
        linha[col++] = v;
      }
      for (let i = 0; i < linha.length; i++) if (linha[i] == null) linha[i] = '';
      linhas[nr] = linha;
    }
    for (let i = 0; i < linhas.length; i++) if (!linhas[i]) linhas[i] = [];
    abas.push({ nome, linhas });
  }
  return abas;
}

module.exports = { gravarXlsx, lerXlsx, nomesDeAba };
