// Pacote ZIP usado pelo arquivo de projeto (.e4t).
// Leitura direto do arquivo (sem carregar tudo na memória) e gravação em um arquivo novo.
// Na gravação, uma entrada pode vir de outro ZIP "como está" (bytes já compactados copiados sem
// recompactar) — é o que deixa o salvamento rápido mesmo com muitas imagens e áudios no projeto.
// Sem ZIP64: cada arquivo e o pacote inteiro precisam ficar abaixo de 4 GB.
'use strict';
const fs = require('fs');
const zlib = require('zlib');

const CRC = new Int32Array(256);
for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c; }
function crc32(buf) { let c = -1; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }

const LIMITE = 0xFFFFFFFF;

function lerBytes(fd, pos, tam) {
  const b = Buffer.alloc(tam);
  let lidos = 0;
  while (lidos < tam) {
    const n = fs.readSync(fd, b, lidos, tam - lidos, pos + lidos);
    if (n === 0) throw new Error('Arquivo ZIP incompleto.');
    lidos += n;
  }
  return b;
}

// Abre um ZIP para leitura. Devolve { nomes(), tem(nome), ler(nome), bruto(nome), fechar() }.
function abrir(caminho) {
  const fd = fs.openSync(caminho, 'r');
  try {
    const tamanho = fs.fstatSync(fd).size;
    if (tamanho < 22) throw new Error('O arquivo não é um projeto válido (pacote vazio ou corrompido).');
    const fim = Math.min(tamanho, 22 + 0xFFFF);
    const cauda = lerBytes(fd, tamanho - fim, fim);
    let eocd = -1;
    for (let i = cauda.length - 22; i >= 0; i--) if (cauda.readUInt32LE(i) === 0x06054B50) { eocd = i; break; }
    if (eocd < 0) throw new Error('O arquivo não é um projeto válido (fim do pacote não encontrado).');
    const total = cauda.readUInt16LE(eocd + 10);
    const tamCentral = cauda.readUInt32LE(eocd + 12);
    const posCentral = cauda.readUInt32LE(eocd + 16);
    const central = lerBytes(fd, posCentral, tamCentral);
    const entradas = new Map();
    let p = 0;
    for (let k = 0; k < total; k++) {
      if (central.readUInt32LE(p) !== 0x02014B50) throw new Error('Pacote do projeto corrompido (diretório central).');
      const metodo = central.readUInt16LE(p + 10);
      const crc = central.readUInt32LE(p + 16);
      const comp = central.readUInt32LE(p + 20);
      const tam = central.readUInt32LE(p + 24);
      const lenNome = central.readUInt16LE(p + 28), lenExtra = central.readUInt16LE(p + 30), lenCom = central.readUInt16LE(p + 32);
      const local = central.readUInt32LE(p + 42);
      const nome = central.toString('utf8', p + 46, p + 46 + lenNome);
      entradas.set(nome, { nome, metodo, crc, comp, tam, local });
      p += 46 + lenNome + lenExtra + lenCom;
    }
    // posição dos dados (depois do cabeçalho local)
    function inicioDados(e) {
      if (e.dados == null) {
        const h = lerBytes(fd, e.local, 30);
        if (h.readUInt32LE(0) !== 0x04034B50) throw new Error('Pacote do projeto corrompido: ' + e.nome);
        e.dados = e.local + 30 + h.readUInt16LE(26) + h.readUInt16LE(28);
      }
      return e.dados;
    }
    function entrada(nome) { const e = entradas.get(nome); if (!e) throw new Error('Não existe no projeto: ' + nome); return e; }
    return {
      nomes: () => [...entradas.keys()],
      tem: (nome) => entradas.has(nome),
      tamanho: (nome) => entrada(nome).tam,
      // bytes compactados + metadados (para copiar sem recompactar)
      bruto(nome) { const e = entrada(nome); return { metodo: e.metodo, crc: e.crc, tam: e.tam, comp: lerBytes(fd, inicioDados(e), e.comp) }; },
      ler(nome) {
        const e = entrada(nome);
        const c = lerBytes(fd, inicioDados(e), e.comp);
        let d;
        if (e.metodo === 0) d = c;
        else if (e.metodo === 8) d = zlib.inflateRawSync(c);
        else throw new Error(`Compactação não suportada (${e.metodo}) em ${nome}`);
        if (d.length !== e.tam || crc32(d) !== e.crc) throw new Error('Arquivo corrompido dentro do projeto: ' + nome);
        return d;
      },
      fechar() { try { fs.closeSync(fd); } catch {} },
    };
  } catch (e) { fs.closeSync(fd); throw e; }
}

// Grava um ZIP novo em "caminho".
// itens: [{ nome, dados: Buffer, comprimir?: bool }] ou [{ nome, bruto: <resultado de bruto()> }]
function gravar(caminho, itens) {
  const fd = fs.openSync(caminho, 'w');
  const central = [];
  let pos = 0;
  const escrever = (b) => { let n = 0; while (n < b.length) n += fs.writeSync(fd, b, n, b.length - n); pos += b.length; };
  try {
    const vistos = new Set();
    for (const it of itens) {
      if (vistos.has(it.nome)) throw new Error('Nome repetido no pacote: ' + it.nome);
      vistos.add(it.nome);
      let metodo, crc, tam, comp;
      if (it.bruto) ({ metodo, crc, tam, comp } = it.bruto);
      else {
        const d = Buffer.isBuffer(it.dados) ? it.dados : Buffer.from(it.dados);
        tam = d.length; crc = crc32(d);
        if (it.comprimir === false) { metodo = 0; comp = d; }
        else { const z = zlib.deflateRawSync(d, { level: 6 }); if (z.length < d.length) { metodo = 8; comp = z; } else { metodo = 0; comp = d; } }
      }
      if (tam > LIMITE || comp.length > LIMITE || pos > LIMITE) throw new Error('O projeto passou do limite de 4 GB.');
      const nome = Buffer.from(it.nome, 'utf8');
      const h = Buffer.alloc(30);
      h.writeUInt32LE(0x04034B50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(metodo, 8);
      h.writeUInt32LE(0, 10); h.writeUInt32LE(crc, 14); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(tam, 22);
      h.writeUInt16LE(nome.length, 26); h.writeUInt16LE(0, 28);
      const local = pos;
      escrever(h); escrever(nome); escrever(comp);
      const c = Buffer.alloc(46);
      c.writeUInt32LE(0x02014B50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(metodo, 10);
      c.writeUInt32LE(0, 12); c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(tam, 24);
      c.writeUInt16LE(nome.length, 28); c.writeUInt32LE(local, 42);
      central.push(c, nome);
    }
    const inicioCentral = pos;
    for (const b of central) escrever(b);
    const fim = Buffer.alloc(22);
    fim.writeUInt32LE(0x06054B50, 0); fim.writeUInt16LE(itens.length, 8); fim.writeUInt16LE(itens.length, 10);
    fim.writeUInt32LE(pos - inicioCentral, 12); fim.writeUInt32LE(inicioCentral, 16);
    if (itens.length > 0xFFFF) throw new Error('Arquivos demais no projeto (máximo 65.535).');
    escrever(fim);
    fs.fsyncSync(fd);
  } finally { fs.closeSync(fd); }
}

module.exports = { abrir, gravar, crc32 };
