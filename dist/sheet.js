const enc = new TextEncoder();
const dec = new TextDecoder();
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const MAX_PART = 18 * 1024 * 1024;
const xml = text => String(text).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[ch])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');

function docs(source) {
  const doc = new DOMParser().parseFromString(source, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('엑셀 파일 구조를 읽을 수 없습니다.');
  return doc;
}

function nodes(doc, tag) { return [...doc.getElementsByTagNameNS('*', tag)]; }

function csvRows(text) {
  const rows = [];
  let row = [], value = '', quoted = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '"' && quoted && s[i + 1] === '"') { value += '"'; i++; }
    else if (ch === '"' && (quoted || value === '')) quoted = !quoted;
    else if (!quoted && ch === ',') { row.push(value); value = ''; }
    else if (!quoted && (ch === '\r' || ch === '\n')) {
      row.push(value);
      rows.push(row);
      row = []; value = '';
      if (ch === '\r' && s[i + 1] === '\n') i++;
    } else value += ch;
  }
  if (quoted) throw new Error('CSV 파일의 따옴표를 확인하세요.');
  if (row.length || value) { row.push(value); rows.push(row); }
  return rows;
}

async function zipReader(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = i => view.getUint16(i, true);
  const u32 = i => view.getUint32(i, true);
  let footer = bytes.length - 22;
  for (; footer >= Math.max(0, bytes.length - 65557); footer--) {
    if (u32(footer) === 0x06054b50 && footer + 22 + u16(footer + 20) === bytes.length) break;
  }
  if (footer < Math.max(0, bytes.length - 65557)) throw new Error('올바른 .xlsx 파일을 선택하세요.');
  let cursor = u32(footer + 16);
  const entries = new Map();
  for (let i = 0; i < u16(footer + 10); i++) {
    if (cursor + 46 > footer || u32(cursor) !== 0x02014b50) throw new Error('엑셀 파일의 압축 정보를 읽을 수 없습니다.');
    const length = u16(cursor + 28);
    const name = dec.decode(bytes.subarray(cursor + 46, cursor + 46 + length));
    entries.set(name, { method: u16(cursor + 10), size: u32(cursor + 20), output: u32(cursor + 24), offset: u32(cursor + 42) });
    cursor += 46 + length + u16(cursor + 30) + u16(cursor + 32);
  }
  return async name => {
    const entry = entries.get(name);
    if (!entry) return null;
    if (entry.output > MAX_PART || entry.offset + 30 > footer || u32(entry.offset) !== 0x04034b50) throw new Error('엑셀 파일이 너무 크거나 손상되었습니다.');
    const start = entry.offset + 30 + u16(entry.offset + 26) + u16(entry.offset + 28);
    if (start + entry.size > footer) throw new Error('엑셀 파일 일부가 손상되었습니다.');
    const source = bytes.subarray(start, start + entry.size);
    if (entry.method === 0 && source.length === entry.output) return dec.decode(source);
    if (entry.method !== 8) throw new Error('지원하지 않는 엑셀 압축 형식입니다.');
    const stream = new Blob([source]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const reader = stream.getReader();
    const parts = [];
    let total = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > entry.output) { await reader.cancel(); throw new Error('엑셀 파일의 압축 정보가 일치하지 않습니다.'); }
      parts.push(value);
    }
    if (total !== entry.output) throw new Error('엑셀 파일 일부가 손상되었습니다.');
    return new Blob(parts).text();
  };
}

function columnFromAddress(address, fallback) {
  const letters = address?.match(/^[A-Z]+/i)?.[0];
  if (!letters) return fallback;
  return [...letters.toUpperCase()].reduce((column, letter) => column * 26 + letter.charCodeAt(0) - 64, 0) - 1;
}

export async function readSpreadsheet(file) {
  if (file.size > 15 * 1024 * 1024) throw new Error('15MB 이하 파일을 선택하세요.');
  if (file.name.toLowerCase().endsWith('.csv')) {
    const bytes = await file.arrayBuffer();
    let source;
    try { source = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch { source = new TextDecoder('euc-kr').decode(bytes); }
    return [{ name: 'CSV', read: async () => csvRows(source) }];
  }
  if (!file.name.toLowerCase().endsWith('.xlsx')) throw new Error('.xlsx 또는 .csv 파일을 선택하세요.');
  const part = await zipReader(new Uint8Array(await file.arrayBuffer()));
  const workbook = await part('xl/workbook.xml');
  const links = await part('xl/_rels/workbook.xml.rels');
  if (!workbook || !links) throw new Error('엑셀 통합 문서를 읽을 수 없습니다.');
  const assignments = new Map(nodes(docs(links), 'Relationship').map(rel => [rel.getAttribute('Id'), rel.getAttribute('Target')]));
  const sharedXml = await part('xl/sharedStrings.xml');
  const shared = sharedXml ? nodes(docs(sharedXml), 'si').map(si => nodes(si, 't').map(t => t.textContent).join('')) : [];

  function getPath(target) {
    if (target.startsWith('/')) return target.slice(1);
    const segments = ['xl'];
    for (const segment of target.split('/')) {
      if (segment === '..') segments.pop();
      else if (segment !== '.') segments.push(segment);
    }
    return segments.join('/');
  }

  const result = [];
  for (const sheet of nodes(docs(workbook), 'sheet')) {
    const target = assignments.get(sheet.getAttributeNS(REL, 'id') ?? sheet.getAttribute('r:id'));
    if (!target) continue;
    result.push({
      name: sheet.getAttribute('name'),
      async read() {
        const content = await part(getPath(target));
        if (!content) throw new Error('선택한 시트를 읽을 수 없습니다.');
        return nodes(docs(content), 'row').map(row => {
          const values = [];
          values.line = Number(row.getAttribute('r')) || undefined;
          for (const cell of nodes(row, 'c')) {
            const column = columnFromAddress(cell.getAttribute('r'), values.length);
            if (column >= 16384) continue;
            const type = cell.getAttribute('t');
            const value = nodes(cell, 'v')[0]?.textContent ?? '';
            values[column] = type === 's' ? shared[Number(value)] ?? ''
              : type === 'inlineStr' ? nodes(cell, 't').map(t => t.textContent).join('') : value;
          }
          return values;
        });
      }
    });
  }
  if (!result.length) throw new Error('가져올 엑셀 시트가 없습니다.');
  return result;
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function binary(size, fields) {
  const out = new Uint8Array(size), view = new DataView(out.buffer);
  for (const [offset, width, value] of fields) view['setUint' + width](offset, value, true);
  return out;
}

function zip(files) {
  const blocks = [], central = [];
  let offset = 0, centralSize = 0;
  for (const [name, text] of Object.entries(files)) {
    const path = enc.encode(name), content = enc.encode(text), crc = crc32(content);
    const local = binary(30, [[0,32,0x04034b50],[4,16,20],[12,16,33],[14,32,crc],[18,32,content.length],[22,32,content.length],[26,16,path.length]]);
    const entry = binary(46, [[0,32,0x02014b50],[4,16,20],[6,16,20],[14,16,33],[16,32,crc],[20,32,content.length],[24,32,content.length],[28,16,path.length],[42,32,offset]]);
    blocks.push(local, path, content);
    central.push(entry, path);
    offset += local.length + path.length + content.length;
    centralSize += entry.length + path.length;
  }
  const count = Object.keys(files).length;
  const end = binary(22, [[0,32,0x06054b50],[8,16,count],[10,16,count],[12,32,centralSize],[16,32,offset]]);
  return new Blob([...blocks, ...central, end], { type: MIME });
}

export function makeWorkbook(rows) {
  const cells = rows.map((row, index) => {
    const r = index + 1;
    const contents = row.map((val, column) => {
      const ref = String.fromCharCode(65 + column) + r;
      if (typeof val === 'number') return '<c r="' + ref + '"><v>' + val + '</v></c>';
      return '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + xml(val) + '</t></is></c>';
    }).join('');
    return '<row r="' + r + '">' + contents + '</row>';
  }).join('');
  const packageRel = 'http://schemas.openxmlformats.org/package/2006/relationships';
  return zip({
    '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    '_rels/.rels': '<Relationships xmlns="' + packageRel + '"><Relationship Id="rId1" Type="' + REL + '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': '<workbook xmlns="' + NS + '" xmlns:r="' + REL + '"><sheets><sheet name="실습재료" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships xmlns="' + packageRel + '"><Relationship Id="rId1" Type="' + REL + '/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': '<worksheet xmlns="' + NS + '"><cols><col min="1" max="7" width="18" customWidth="1"/></cols><sheetData>' + cells + '</sheetData></worksheet>'
  });
}
