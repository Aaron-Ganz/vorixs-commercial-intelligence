/* Vorixs economic assessment (rebuilt 17 Dec 2026 to Sara's brief).
   A presale tool that shows a client two things: what securing the business costs without Vorixs,
   and how much of that Vorixs could save. Vorixs pricing is deliberately left out: savings are shown
   before licensing so that pricing can later be set as a share of them. Same page in both builds
   (deal desk artifact and public site). */
{
const BUILD = 'internal';
const L = window.VXLib, V = window.VXViz;
const { money, int, esc } = V;
const $ = id => document.getElementById(id);

/* ---------- Minimal Excel (.xlsx) writer: no libraries ----------
   Cells, live formulas with cached values, a small style table, defined names, list validation,
   frozen panes, column widths and print setup. Files are stored uncompressed in the zip. */
const XL = (() => {
  const enc = new TextEncoder();
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) {
    const parts = [], central = []; let off = 0;
    const d = new Date(), tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    for (const f of files) {
      const name = enc.encode(f.name), data = enc.encode(f.data), crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, tm, 2], [12, dt, 2], [14, crc, 4], [18, data.length, 4], [22, data.length, 4], [26, name.length, 2], [28, 0, 2]].forEach(([o, v, n]) => n === 4 ? h.setUint32(o, v, true) : h.setUint16(o, v, true));
      parts.push(new Uint8Array(h.buffer), name, data);
      const c = new DataView(new ArrayBuffer(46));
      [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, tm, 2], [14, dt, 2], [16, crc, 4], [20, data.length, 4], [24, data.length, 4], [28, name.length, 2], [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, off, 4]].forEach(([o, v, n]) => n === 4 ? c.setUint32(o, v, true) : c.setUint16(o, v, true));
      central.push(new Uint8Array(c.buffer), name);
      off += 30 + name.length + data.length;
    }
    const size = central.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
    const all = parts.concat(central, [new Uint8Array(e.buffer)]), out = new Uint8Array(all.reduce((a, b) => a + b.length, 0));
    let p = 0; all.forEach(b => { out.set(b, p); p += b.length; }); return out;
  }
  const x = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const col = n => { let s = ''; n++; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  const ref = (r, c) => col(c) + (r + 1);

  // Style table. Fonts, fills, borders and number formats are named; a cell style is any combination.
  const FONTS = { base: '<sz val="10"/><color rgb="FF101B30"/><name val="Arial"/>', bold: '<b/><sz val="10"/><color rgb="FF101B30"/><name val="Arial"/>',
    input: '<sz val="10"/><color rgb="FF0000FF"/><name val="Arial"/>', link: '<sz val="10"/><color rgb="FF008000"/><name val="Arial"/>',
    title: '<b/><sz val="14"/><color rgb="FF000000"/><name val="Arial"/>', sub: '<sz val="9"/><color rgb="FF595959"/><name val="Arial"/>',
    band: '<b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/>', note: '<sz val="8"/><color rgb="FF595959"/><name val="Arial"/>',
    key: '<b/><sz val="10"/><color rgb="FF000000"/><name val="Arial"/>', head: '<b/><sz val="10"/><color rgb="FF000000"/><name val="Arial"/>',
    big: '<b/><sz val="10"/><color rgb="FF000000"/><name val="Arial"/>', bigInk: '<b/><sz val="10"/><color rgb="FF000000"/><name val="Arial"/>', ok: '<b/><sz val="10"/><color rgb="FF008000"/><name val="Arial"/>',
    linkB: '<b/><sz val="10"/><color rgb="FF008000"/><name val="Arial"/>', cost: '<b/><sz val="11"/><color rgb="FFC62828"/><name val="Arial"/>', save: '<b/><sz val="11"/><color rgb="FF1B7F3B"/><name val="Arial"/>', brand: '<b/><sz val="11"/><color rgb="FF000000"/><name val="Arial"/>' };
  const FILLS = { none: null, band: 'FF1F2A44', soft: 'FFF2F2F2', key: 'FFFFFF99', canvas: 'FFF5F6FA', cobalt: 'FF2338B5' };
  const BORDERS = { none: '<left/><right/><top/><bottom/><diagonal/>', bottom: '<left/><right/><top/><bottom/><diagonal/>', sub: '<left/><right/><top style="thin"><color rgb="FF000000"/></top><bottom/><diagonal/>',
    total: '<left/><right/><top style="thin"><color rgb="FF101B30"/></top><bottom style="double"><color rgb="FF101B30"/></bottom><diagonal/>', box: '<left style="thin"><color rgb="FF000000"/></left><right style="thin"><color rgb="FF000000"/></right><top style="thin"><color rgb="FF000000"/></top><bottom style="thin"><color rgb="FF000000"/></bottom><diagonal/>' };
  const FMTS = { gen: 0, usd: '$#,##0_);($#,##0);"–"_)', usd2: '$#,##0.00_);($#,##0.00);"–"_)', pct: '0.0%_);(0.0%);"–"_)', pct2: '0.00%_);(0.00%);"–"_)', num: '#,##0_);(#,##0);"–"_)',
    num1: '#,##0.0_);(#,##0.0);"–"_)', year: '"Year "0', yrs: '0" yrs"', mult: '0.0"x"', months: '0" mos"', text: '@', dec: '#,##0.00_);(#,##0.00);"–"_)', k: '#,##0,_);(#,##0,);"–"_)', usdk: '$#,##0,_);($#,##0,);"–"_)' };
  const fontKeys = Object.keys(FONTS), fillKeys = Object.keys(FILLS), borderKeys = Object.keys(BORDERS), fmtKeys = Object.keys(FMTS);
  function book() {
    const sheets = [], names = [], xfs = [], xfIdx = {};
    const style = (o = {}) => {
      const k = [o.font || 'base', o.fill || 'none', o.border || 'none', o.fmt || 'gen', o.align || '', o.wrap ? 1 : 0, o.indent || 0].join('|');
      if (xfIdx[k] === undefined) { xfIdx[k] = xfs.length; xfs.push(k); } return xfIdx[k];
    };
    style();
    function sheet(name, opts = {}) {
      const cells = {}, merges = [], dv = [], widths = opts.widths || [], sh = { name, opts, cells, merges, dv };
      sh.set = (r, c, v, o = {}) => { cells[ref(r, c)] = { r, c, v, f: o.f, s: style(o) }; return ref(r, c); };
      sh.merge = (a, b) => merges.push(a + ':' + b);
      sh.list = (cellRef, items) => dv.push({ sqref: cellRef, items });
      sh.xml = () => {
        const rows = {}; Object.values(cells).forEach(c => { (rows[c.r] = rows[c.r] || []).push(c); });
        const body = Object.keys(rows).map(Number).sort((a, b) => a - b).map(r => `<row r="${r + 1}"${opts.heights && opts.heights[r] ? ` ht="${opts.heights[r]}" customHeight="1"` : ''}>${rows[r].sort((a, b) => a.c - b.c).map(c => {
          const R = ref(c.r, c.c);
          if (c.f !== undefined) { const isStr = typeof c.v === 'string'; return `<c r="${R}" s="${c.s}"${isStr ? ' t="str"' : ''}><f>${x(c.f)}</f>${c.v === undefined || c.v === null ? '' : `<v>${x(isStr ? c.v : (isFinite(c.v) ? +c.v : 0))}</v>`}</c>`; }
          if (c.v === undefined || c.v === null || c.v === '') return `<c r="${R}" s="${c.s}"/>`;
          if (typeof c.v === 'number') return `<c r="${R}" s="${c.s}"><v>${isFinite(c.v) ? c.v : 0}</v></c>`;
          return `<c r="${R}" s="${c.s}" t="inlineStr"><is><t xml:space="preserve">${x(c.v)}</t></is></c>`;
        }).join('')}</row>`).join('');
        const fr = opts.freeze ? `<pane${opts.freeze[1] ? ` xSplit="${opts.freeze[1]}"` : ''} ySplit="${opts.freeze[0]}" topLeftCell="${ref(opts.freeze[0], opts.freeze[1] || 0)}" activePane="${opts.freeze[1] ? 'bottomRight' : 'bottomLeft'}" state="frozen"/>` : '';
        return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`
          + `<sheetPr>${opts.tab ? `<tabColor rgb="${opts.tab}"/>` : ''}<pageSetUpPr fitToPage="1"/></sheetPr>`
          + `<sheetViews><sheetView workbookViewId="0" showGridLines="0"${sheets.indexOf(sh) === 0 ? ' tabSelected="1"' : ''} zoomScale="${opts.zoom || 100}">${fr}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>`
          + (widths.length ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '')
          + `<sheetData>${body}</sheetData>`
          + (merges.length ? `<mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '')
          + (dv.length ? `<dataValidations count="${dv.length}">${dv.map(d => `<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="${d.sqref}"><formula1>"${x(d.items.join(','))}"</formula1></dataValidation>`).join('')}</dataValidations>` : '')
          + `<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup orientation="${opts.landscape ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/>`
          + `<headerFooter><oddFooter>&amp;L&amp;8Vorixs | ${x(name)} | Confidential&amp;R&amp;8Page &amp;P of &amp;N</oddFooter></headerFooter></worksheet>`;
      };
      sheets.push(sh); return sh;
    }
    const name = (n, sheetName, cellRef) => { const m = cellRef.match(/^([A-Z]+)(\d+)$/); names.push({ n, v: `'${sheetName}'!$${m[1]}$${m[2]}` }); };
    function stylesXml() {
      const fmtIds = {}; let nf = 164; const nfXml = [];
      fmtKeys.forEach(k => { if (typeof FMTS[k] === 'number') fmtIds[k] = FMTS[k]; else { fmtIds[k] = nf; nfXml.push(`<numFmt numFmtId="${nf}" formatCode="${x(FMTS[k])}"/>`); nf++; } });
      const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'].concat(fillKeys.slice(1).map(k => `<fill><patternFill patternType="solid"><fgColor rgb="${FILLS[k]}"/><bgColor indexed="64"/></patternFill></fill>`));
      const fillId = k => k === 'none' ? 0 : fillKeys.indexOf(k) + 1;
      const xf = xfs.map(k => { const [fo, fi, bo, fm, al, wr, ind] = k.split('|'); const align = al || wr === '1' || +ind ? `<alignment${al ? ` horizontal="${al}"` : ''} vertical="center"${wr === '1' ? ' wrapText="1"' : ''}${+ind ? ` indent="${ind}"` : ''}/>` : '<alignment vertical="center"/>';
        return `<xf numFmtId="${fmtIds[fm]}" fontId="${fontKeys.indexOf(fo)}" fillId="${fillId(fi)}" borderId="${borderKeys.indexOf(bo)}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${align}</xf>`; });
      return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
        + `<numFmts count="${nfXml.length}">${nfXml.join('')}</numFmts><fonts count="${fontKeys.length}">${fontKeys.map(k => `<font>${FONTS[k]}</font>`).join('')}</fonts>`
        + `<fills count="${fills.length}">${fills.join('')}</fills><borders count="${borderKeys.length}">${borderKeys.map(k => `<border>${BORDERS[k]}</border>`).join('')}</borders>`
        + `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xf.length}">${xf.join('')}</cellXfs>`
        + `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
    }
    function build() {
      const files = [];
      files.push({ name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>` });
      files.push({ name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>` });
      files.push({ name: 'docProps/core.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>Vorixs economic impact model</dc:title><dc:creator>Vorixs</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</dcterms:created></cp:coreProperties>` });
      files.push({ name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${sheets.map((s, i) => `<sheet name="${x(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${names.length ? `<definedNames>${names.map(n => `<definedName name="${n.n}">${x(n.v)}</definedName>`).join('')}</definedNames>` : ''}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>` });
      files.push({ name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` });
      sheets.forEach((s, i) => files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: s.xml() }));
      files.push({ name: 'xl/styles.xml', data: stylesXml() });
      return zip(files);
    }
    return { sheet, name, build, ref };
  }
  // Reader: enough of the format to pull cell values and defined names back out of a workbook saved by Excel, Numbers or Sheets
  async function read(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), dec = new TextDecoder();
    let eocd = -1; for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('not a zip');
    const n = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true); const files = {};
    for (let i = 0; i < n; i++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('bad zip');
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nl)); files[name] = { method, csize, lo }; p += 46 + nl + el + cl;
    }
    const text = async name => {
      const f = files[name] || files[Object.keys(files).find(k => k.toLowerCase() === name.toLowerCase())]; if (!f) return null;
      const start = f.lo + 30 + dv.getUint16(f.lo + 26, true) + dv.getUint16(f.lo + 28, true), raw = u8.subarray(start, start + f.csize);
      if (f.method === 0) return dec.decode(raw);
      if (f.method !== 8 || typeof DecompressionStream === 'undefined') throw new Error('unsupported compression');
      const out = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer(); return dec.decode(out);
    };
    const xml = t => new DOMParser().parseFromString(t, 'application/xml');
    const wb = xml(await text('xl/workbook.xml')), rels = xml(await text('xl/_rels/workbook.xml.rels'));
    const target = {}; [...rels.getElementsByTagName('Relationship')].forEach(r => { target[r.getAttribute('Id')] = r.getAttribute('Target'); });
    const ss = []; const sst = await text('xl/sharedStrings.xml'); if (sst) [...xml(sst).getElementsByTagName('si')].forEach(si => ss.push([...si.getElementsByTagName('t')].map(t => t.textContent).join('')));
    const sheets = {};
    for (const sh of [...wb.getElementsByTagName('sheet')]) {
      const rid = sh.getAttribute('r:id') || sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'); let t = target[rid] || ''; t = t.replace(/^\/?xl\//, '').replace(/^\//, '');
      const doc = await text('xl/' + t); if (!doc) continue; const cells = {};
      [...xml(doc).getElementsByTagName('c')].forEach(c => { const r = c.getAttribute('r'), ty = c.getAttribute('t'), v = c.getElementsByTagName('v')[0], is = c.getElementsByTagName('is')[0];
        cells[r] = ty === 's' ? ss[+(v && v.textContent)] : ty === 'inlineStr' ? (is ? [...is.getElementsByTagName('t')].map(x => x.textContent).join('') : '') : ty === 'str' || ty === 'e' ? (v ? v.textContent : '') : ty === 'b' ? (v && v.textContent === '1') : v ? +v.textContent : null; });
      sheets[sh.getAttribute('name')] = cells;
    }
    const names = {}; [...wb.getElementsByTagName('definedName')].forEach(d => { const m = /^'?(.+?)'?!\$?([A-Z]+)\$?(\d+)$/.exec(d.textContent.trim()); if (m) names[d.getAttribute('name')] = { sheet: m[1], ref: m[2] + m[3], col: m[2], row: +m[3] }; });
    return { sheets, names };
  }
  return { book, ref, col, read };
})();


/* ---------- Client types and defaults ---------- */
const AS_PROFILES = {
  enterprise: { label: 'Enterprise', arch: 'large-ent' },
  ai: { label: 'AI platform', arch: 'ai-native' },
  infra: { label: 'Critical infrastructure', arch: 'crit-infra' },
  pe: { label: 'Private equity', arch: 'ent-software' },
  partner: { label: 'Commercial partner', arch: 'msp' }
};
// Values that move with the scenario: [conservative, base, upside]
const AS_CASE = {
  pq: [2.5, 3.75, 5], growth: [25, 50, 100], overhead: [10, 20, 40], prob: [2, 5, 10], riskred: [10, 25, 50],
  a0: [25, 50, 75], a1: [25, 50, 75], a2: [25, 50, 75], a3: [10, 25, 50], a4: [25, 50, 75]
};
const AS_CI = { conservative: 0, base: 1, upside: 2 };
const SCEN = { conservative: 'Conservative', base: 'Base', upside: 'Upside', custom: 'Custom' };
const SRC = { pub: 'Published', illus: 'Estimate', case: 'Scenario', client: 'Client figure' };

// Cost categories. Field: [key, label, min, max, step, unit, source, note]
const AS_SECTIONS = [
  { id: 'mig', title: 'Post-quantum migration', xl: 'Post-Quantum Migration',
    what: 'Replacing today’s encryption with quantum-safe cryptography across systems and devices. BCG puts the program at 2.5–5% of one year’s IT budget, spread over several years.',
    vx: 'Vorixs runs on compatible existing infrastructure, so less hardware is replaced and fewer applications are reworked.',
    fields: [['it', 'Annual IT budget', 1e6, 2e9, 1e6, '$', 'illus', 'Typical for this client type; use the client’s figure if you have it'],
      ['pq', 'Migration cost, % of one year’s IT budget', 0, 10, 0.25, '%', 'pub', 'BCG: 2.5–5% of annual IT spend'],
      ['start', 'Migration starts in year', 1, 5, 1, 'yr', 'illus', ''],
      ['spread', 'Years the migration takes', 1, 5, 1, 'yrs', 'illus', 'BCG: critical systems by 2030, most by 2032–33'],
      ['delayYrs', 'If delayed: years put off', 0, 4, 1, 'yrs', 'illus', 'Used only for the cost of waiting'],
      ['delayPct', 'If delayed: cost increase per year', 0, 50, 1, '%', 'illus', 'BCG: waiting until 2035 could double the cost, about 8% a year'],
      ['a0', 'Share of this cost Vorixs could save', 0, 100, 5, '%', 'case', '']] },
  { id: 'agents', title: 'AI agent security', xl: 'AI Agent Identity & Access',
    what: 'Each AI agent needs its own identity and access controls. Identity products charge per agent, so this cost grows with every agent added.',
    vx: 'Vorixs builds identity and permissions into each agent, so less is bought and run per agent.',
    fields: [['agents', 'AI agents today', 0, 100000, 100, '', 'illus', 'Typical for this client type'],
      ['growth', 'Growth in agents per year', 0, 200, 5, '%', 'case', ''],
      ['identity', 'Identity cost per agent, per month', 0, 30, 0.5, '$', 'pub', 'Published prices: Microsoft Entra $3, Aembit $20; $8 is the midpoint'],
      ['a1', 'Share of this cost Vorixs could save', 0, 100, 5, '%', 'case', '']] },
  { id: 'crypto', title: 'Keys and certificates', xl: 'Keys, Certificates & Vaults',
    what: 'Managing encryption keys, certificates, vaults and hardware security modules.',
    vx: 'Vorixs generates and checks keys locally, so fewer outside key, certificate and vault services are needed.',
    fields: [['keys', 'Managed keys', 0, 200000, 1000, '', 'illus', ''],
      ['keyprice', 'Cost per key, per month', 0, 5, 0.1, '$', 'pub', 'AWS KMS list price: $1'],
      ['certs', 'Managed certificates', 0, 20000, 50, '', 'illus', ''],
      ['certprice', 'Cost per certificate, per year', 0, 500, 5, '$', 'illus', 'Typical range $0–$100'],
      ['vault', 'Vaults and hardware security modules, per year', 0, 2e6, 10000, '$', 'illus', 'Cloud HSM $10K–$25K an instance; platforms $15K–$300K'],
      ['a2', 'Share of this cost Vorixs could save', 0, 100, 5, '%', 'case', '']] },
  { id: 'compute', title: 'Extra computing', xl: 'Extra Computing',
    what: 'Quantum-safe encryption takes more processing than today’s. The extra load grows with compute spend.',
    vx: 'Vorixs uses lighter cryptographic processing. The saving is measured on the client’s own workloads.',
    fields: [['compute', 'Annual compute spend', 0, 500e6, 1e6, '$', 'illus', 'Typical for this client type'],
      ['cg', 'Growth in compute spend per year', 0, 100, 5, '%', 'illus', ''],
      ['affected', 'Share of compute that encrypts data', 0, 100, 5, '%', 'illus', ''],
      ['overhead', 'Extra processing for quantum-safe encryption', 0, 60, 5, '%', 'case', 'Meta (2024): about 40% more CPU for an early hybrid key exchange'],
      ['a3', 'Share of this cost Vorixs could save', 0, 100, 5, '%', 'case', '']] },
  { id: 'eng', title: 'Security staff and integration', xl: 'Security Staff & Integration',
    what: 'New security tools need people to run them and engineering time to connect them.',
    vx: 'Vorixs is simpler to deploy and run, so fewer new hires and less integration work.',
    fields: [['fte', 'New security hires needed', 0, 50, 0.5, '', 'illus', 'Typical for this client type'],
      ['salary', 'Cost per hire, per year (salary and benefits)', 50000, 400000, 5000, '$', 'illus', 'Security analyst $150K–$225K; engineer $175K–$300K'],
      ['hours', 'One-time integration hours', 0, 20000, 100, '', 'illus', 'Outside the migration, so nothing is counted twice'],
      ['rate', 'Engineering rate, per hour', 0, 400, 5, '$', 'illus', ''],
      ['a4', 'Share of this cost Vorixs could save', 0, 100, 5, '%', 'case', '']] },
  { id: 'breach', title: 'Breach risk', xl: 'Breach Risk (Not Counted in Savings)', sep: true,
    what: 'A breach brings clean-up, downtime, fines and lost business. Shown for context only; it is not counted in savings.',
    fields: [['prob', 'Chance of a breach in a year', 0, 100, 1, '%', 'case', ''],
      ['loss', 'Cost of one breach', 0, 50e6, 100000, '$', 'pub', 'IBM Cost of a Data Breach 2025'],
      ['riskred', 'Reduction in breach risk with Vorixs', 0, 100, 5, '%', 'case', 'Needs independent evidence']] },
  { id: 'partner', title: 'Partner revenue', xl: 'Partner Revenue (Not Counted in Savings)', sep: true, only: 'partner',
    what: 'A partner can offer Vorixs protection to its own customers. This is new revenue for the partner, not a cost saving.',
    fields: [['customers', 'Customers the partner could sell to', 0, 10000, 50, '', 'illus', ''],
      ['adopt', 'Share that buy', 0, 100, 5, '%', 'case', ''],
      ['upsell', 'Partner’s annual price per customer', 0, 100000, 1000, '$', 'illus', ''],
      ['delivery', 'Partner’s annual cost to deliver, per customer', 0, 100000, 1000, '$', 'illus', '']] }
];
const AS_PE = [['portfolio', 'Portfolio companies', 1, 2000], ['adopting', 'Companies adopting Vorixs', 1, 2000]];
const AS_FIELDS = {}; AS_SECTIONS.forEach(s => s.fields.forEach(f => { AS_FIELDS[f[0]] = f; }));
AS_PE.forEach(([k, lab, min, max]) => { AS_FIELDS[k] = [k, lab, min, max, 1, '', 'illus', '']; });
const COST = AS_SECTIONS.filter(s => !s.sep);

function asDefaults(profile, scenario) {
  // Only the scenario values move with the scenario; everything else is the base case, so the app and the Excel model agree.
  const P = AS_PROFILES[profile] || AS_PROFILES.enterprise, A = L.archetypes[P.arch], ci = AS_CI[scenario] ?? 1, c = L.caseAssumptions.base;
  const ref = L.breachRefs.find(b => b.id === A.breach) || L.breachRefs.find(b => b.id === 'ibm-us') || {};
  // IT budget: the one that reproduces this client type's base-case migration budget at the base 3.75%
  const v = { it: Math.round(A.migration / (AS_CASE.pq[1] / 100) / 1e6) * 1e6, start: 1, spread: 3, delayYrs: 2, delayPct: 10, agents: A.agents, identity: 8,
    keys: 10000, keyprice: 1, certs: 250, certprice: 25, vault: 80000, compute: A.compute, cg: 20, affected: 20, fte: A.altFte, salary: c.secFte, hours: 1000, rate: c.extRate,
    loss: ref.value || 10220000, portfolio: 20, adopting: 5, customers: 400, adopt: Math.round(c.adoption * 100), upsell: 25000, delivery: 15000 };
  Object.entries(AS_CASE).forEach(([k, arr]) => { v[k] = arr[ci]; });
  return { profile: AS_PROFILES[profile] ? profile : 'enterprise', customer: '', years: 5, scenario: AS_CI[scenario] !== undefined ? scenario : 'base', lossRef: ref.id || 'ibm-us', v, src: {} };
}

/* ---------- State ---------- */
let S = { v: 1, as: null };
const KEY = 'vx-savings-' + BUILD;
function asState() {
  if (!S.as || !S.as.v || !AS_PROFILES[S.as.profile]) S.as = asDefaults('enterprise', 'base');
  const d = asDefaults(S.as.profile, S.as.scenario === 'custom' ? 'base' : S.as.scenario);
  Object.keys(d.v).forEach(k => { if (typeof S.as.v[k] !== 'number' || !isFinite(S.as.v[k])) S.as.v[k] = d.v[k]; });
  S.as.src = S.as.src || {};
  if (![1, 3, 5].includes(S.as.years)) S.as.years = 5;
  return S.as;
}
let pT = null;
window.addEventListener('pagehide', () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (_) { } });
function persist() {
  try { window.claude?.hot?.snapshot?.(() => S); } catch (_) { }
  clearTimeout(pT); pT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (_) { } }, 300);
}

/* ---------- The model ----------
   Per company, five years always, then cut to the horizon. Private equity multiplies by the companies adopting Vorixs. */
function asCalc(as = asState()) {
  const v = as.v, pe = as.profile === 'pe', Y = 5, y = as.years;
  const port = pe ? Math.max(1, Math.round(v.portfolio)) : 1, m = pe ? Math.min(port, Math.max(1, Math.round(v.adopting))) : 1;
  const M = v.it * v.pq / 100, spread = Math.max(1, Math.round(v.spread)), start = Math.max(1, Math.round(v.start));
  const migIn = (yr, s0, total) => (yr >= s0 && yr < s0 + spread ? total / spread : 0);
  const dY = Math.max(0, Math.round(v.delayYrs)), Md = M * Math.pow(1 + v.delayPct / 100, dY);
  const share = [v.a0, v.a1, v.a2, v.a3, v.a4].map(x => x / 100), years = [];
  for (let i = 0; i < Y; i++) {
    const yr = i + 1;
    const conv = [migIn(yr, start, M), v.agents * Math.pow(1 + v.growth / 100, i) * v.identity * 12, v.keys * v.keyprice * 12 + v.certs * v.certprice + v.vault,
      v.compute * Math.pow(1 + v.cg / 100, i) * v.affected / 100 * v.overhead / 100, v.fte * v.salary + (i === 0 ? v.hours * v.rate : 0)].map(x => x * m);
    const saved = conv.map((x, j) => x * share[j]), convT = conv.reduce((a, b) => a + b, 0), saveT = saved.reduce((a, b) => a + b, 0);
    years.push({ yr, conv, saved, convT, saveT, resT: convT - saveT, delayT: convT - conv[0] + migIn(yr, start + dY, Md) * m });
  }
  const sum = (n, f) => years.slice(0, n).reduce((a, r) => a + f(r), 0);
  const cost = sum(y, r => r.convT), saved = sum(y, r => r.saveT);
  return {
    pe, m, port, y, years: years.slice(0, y), all: years, share, cost, saved, withVx: cost - saved, pct: cost ? saved / cost : 0,
    catCost: COST.map((_, j) => sum(y, r => r.conv[j])), catSaved: COST.map((_, j) => sum(y, r => r.saved[j])),
    portCost: cost / m * port, portSaved: saved / m * port,
    delayCost: (Md - M) * m, delayed: dY, M: M * m,
    risk: v.prob / 100 * v.loss * v.riskred / 100 * m, partner: v.customers * v.adopt / 100 * (v.upsell - v.delivery)
  };
}

/* ---------- Formatting ---------- */
const asBox = (x, u) => u === '%' ? `${+(+x).toFixed(4)}%` : u === '$' ? '$' + (Math.round(x * 100) / 100).toLocaleString('en-US') : u === '' && x >= 1000 ? Math.round(x).toLocaleString('en-US') : String(+(+x).toFixed(4));
const asParse = t => { const s = String(t).trim().toUpperCase().replace(/[$,\s%]/g, ''); const k = /K$/.test(s) ? 1e3 : /M$/.test(s) ? 1e6 : /B$/.test(s) ? 1e9 : 1; return parseFloat(s.replace(/[KMB]$/, '')) * k; };
const asUnit = (x, u) => u === '$' ? money(x) : u === '%' ? `${+x.toFixed(2)}%` : u === 'yr' ? `Year ${x}` : u === 'yrs' ? `${x} year${x === 1 ? '' : 's'}` : int(x);
const pctTxt = x => `${Math.round(x * 100)}%`;
const yrsTxt = n => `${n} year${n === 1 ? '' : 's'}`;
const who = as => as.customer || 'Illustrative ' + AS_PROFILES[as.profile].label.toLowerCase();
function analysisId() { const s = JSON.stringify([S.as.profile, S.as.years, S.as.scenario, S.as.v]); let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return 'VX-' + h.toString(36).toUpperCase(); }
const today = () => new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

/* ---------- Page ---------- */
function asField(f, as) {
  const [k, lab, min, max, step, u, src, note] = f, val = as.v[k], mine = as.src[k] === 'client';
  const n = k === 'it' && as.profile === 'pe' ? 'Per portfolio company; typical for a software company' : note;
  return `<div class="f"><div class="fh"><label for="asr-${k}">${esc(lab)}</label><input class="asf asn" id="asn-${k}" data-k="${k}" type="text" inputmode="decimal" value="${esc(asBox(val, u))}" aria-label="${esc(lab)}, exact value"></div>
    <input class="asf" id="asr-${k}" data-k="${k}" type="range" min="${min}" max="${max}" step="${step}" value="${val}" aria-label="${esc(lab)}">
    ${k === 'identity' ? `<div class="pre" role="group" aria-label="Published prices">${[[3, 'Microsoft Entra $3'], [8, 'Midpoint $8'], [20, 'Aembit $20']].map(([x, l]) => `<button type="button" data-act="as-preset" data-k="identity" data-v="${x}" aria-pressed="${val === x}">${l}</button>`).join('')}</div>` : ''}
    <div class="fe"><span>${esc(asUnit(min, u))}</span><span class="src${mine ? ' mine' : ''}" id="ass-${k}">${esc(mine ? SRC.client : SRC[src])}${n && !mine ? ' · ' + esc(n) : ''}</span><span>${esc(asUnit(max, u))}</span></div></div>`;
}
function secTotals(s, r) {
  if (s.id === 'breach') return `<span class="sum"><b class="mut">${esc(money(r.risk))} a year</b><i>not counted</i></span>`;
  if (s.id === 'partner') return `<span class="sum"><b class="mut">${esc(money(r.partner))} a year</b><i>not counted</i></span>`;
  const j = COST.indexOf(s);
  return `<span class="sum"><b class="cost">${esc(money(r.catCost[j]))}</b><i>saves <b class="save">${esc(money(r.catSaved[j]))}</b></i></span>`;
}
function asSection(s, i, as, r) {
  const ref = s.id === 'breach' ? `<div class="f"><label for="as-loss">Breach benchmark</label><select class="asf" id="as-loss" data-k="lossRef">${L.breachRefs.map(b => `<option value="${b.id}"${as.lossRef === b.id ? ' selected' : ''}>${esc(b.label.replace('IBM Cost of a Data Breach 2025: ', 'IBM 2025, '))} · ${esc(money(b.value))}</option>`).join('')}${as.lossRef === 'custom' ? '<option value="custom" selected>Client figure</option>' : ''}</select></div>` : '';
  return `<details class="sec${s.sep ? ' sep' : ''}"${i < 2 ? ' open' : ''}><summary><span class="no">${String(i + 1).padStart(2, '0')}</span><span class="t">${esc(s.title)}</span><span id="ast-${s.id}">${secTotals(s, r)}</span></summary>
    <p class="what">${esc(s.what)}</p>${ref}${s.fields.map(f => asField(f, as)).join('')}${s.vx ? `<p class="vx"><b>How Vorixs helps.</b> ${esc(s.vx)}</p>` : ''}</details>`;
}
function asChart(r, o = {}) {
  const cum = k => [0].concat(r.years.map((_, i) => r.years.slice(0, i + 1).reduce((a, x) => a + x[k], 0)));
  const p = cum('convT'), w = cum('resT'), n = r.y, max = Math.max(1, ...p) * 1.06;
  const sm = !o.print && window.innerWidth < 600, fs = o.print ? 8.5 : sm ? 18 : 11, W = o.print ? 400 : 560, H = o.print ? 196 : sm ? 300 : 236;
  const x0 = o.print ? 44 : sm ? 92 : 64, x1 = W - (o.print ? 64 : sm ? 118 : 78), X = i => x0 + i * (x1 - x0) / n, Yp = x => (H - (o.print ? 20 : sm ? 34 : 26)) - x / max * (H - (o.print ? 30 : sm ? 48 : 38));
  let g = `<polygon points="${p.map((x, i) => X(i) + ',' + Yp(x)).join(' ')} ${w.map((x, i) => X(i) + ',' + Yp(x)).reverse().join(' ')}" fill="#1B7F3B" fill-opacity=".12"/>`;
  for (let i = 0; i <= 3; i++) { const val = max / 1.06 * i / 3; g += `<line x1="${x0}" x2="${x1}" y1="${Yp(val)}" y2="${Yp(val)}" stroke="#E3E8F1"/><text x="${x0 - 7}" y="${Yp(val) + fs / 3}" text-anchor="end" font-size="${fs}" fill="#5E6B85">${esc(money(val))}</text>`; }
  for (let i = 0; i <= n; i++) g += `<text x="${X(i)}" y="${H - 6}" text-anchor="middle" font-size="${fs}" fill="#5E6B85">${i ? (sm ? 'Yr ' : 'Year ') + i : 'Today'}</text>`;
  const ends = [{ a: p, c: '#C62828' }, { a: w, c: '#1B7F3B' }].map(e => Object.assign(e, { y: Yp(e.a[n]) }));
  ends.forEach(e => { g += `<polyline points="${e.a.map((x, i) => X(i) + ',' + Yp(x)).join(' ')}" fill="none" stroke="${e.c}" stroke-width="${o.print ? 2.4 : 3}" stroke-linejoin="round"/><circle cx="${X(n)}" cy="${e.y}" r="${o.print ? 3.2 : 4}" fill="${e.c}"/>`; });
  if (ends[1].y - ends[0].y < fs + 2) ends[1].y = ends[0].y + fs + 2;
  ends.forEach(e => { g += `<text x="${X(n) + 8}" y="${e.y + fs / 3}" font-size="${fs + 1}" font-weight="700" fill="${e.c}">${esc(money(e.a[n]))}</text>`; });
  const gapY = (Yp(p[n]) + Yp(w[n])) / 2;
  if (Yp(w[n]) - Yp(p[n]) > fs * 2.2) g += `<text x="${X(n) - 8}" y="${gapY + fs / 3}" text-anchor="end" font-size="${fs}" font-weight="700" fill="#1B7F3B">Savings</text>`;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Cumulative cost over ${n} years: ${esc(money(p[n]))} without Vorixs, ${esc(money(w[n]))} with Vorixs">${g}</svg>`;
}
function asLeft() {
  const as = asState(), r = asCalc(as), shown = AS_SECTIONS.filter(s => !s.only || s.only === as.profile);
  return `<section class="pan inp"><div class="inh"><h2>Inputs</h2><button type="button" class="lnk" data-act="as-reset">Reset to defaults</button></div>
    <p class="note">Defaults are typical for this client type. Type the client’s own figures where you have them.</p>${shown.map((s, i) => asSection(s, i, as, r)).join('')}</section>`;
}
function asRight() {
  const as = asState(), r = asCalc(as), N = r.y, P = AS_PROFILES[as.profile];
  const ctx = `${yrsTxt(N)} · ${P.label}${r.pe ? ` · ${int(r.m)} of ${int(r.port)} companies adopting` : ''} · ${SCEN[as.scenario].toLowerCase()} case`;
  const rows = COST.map((s, j) => `<tr><td>${esc(s.title)}</td><td class="cost">${esc(money(r.catCost[j]))}</td><td class="save">${esc(money(r.catSaved[j]))}</td><td>${r.catCost[j] ? pctTxt(r.catSaved[j] / r.catCost[j]) : '–'}</td></tr>`).join('');
  return `<section class="out">
    <div class="hero"><div class="h-cost"><small>Cost without Vorixs</small><b>${esc(money(r.cost))}</b><span>${esc(ctx)}</span></div>
      <div class="h-save"><small>Savings with Vorixs</small><b>${esc(money(r.saved))}</b><span>${pctTxt(r.pct)} of that cost · before Vorixs licensing</span></div></div>
    ${r.pe ? `<p class="port">Whole portfolio of ${int(r.port)} companies: <b class="cost">${esc(money(r.portCost))}</b> cost without Vorixs, and <b class="save">${esc(money(r.portSaved))}</b> savings if every company adopts.</p>` : ''}
    <h3>Cost over time</h3>
    <div class="leg"><span><i style="background:#C62828"></i>Without Vorixs</span><span><i style="background:#1B7F3B"></i>With Vorixs</span><span><i class="gap"></i>Savings</span></div>
    ${asChart(r)}
    <h3>Where the savings come from</h3>
    <div class="scroll"><table class="tbl"><thead><tr><th>Cost</th><th>Without Vorixs</th><th>Saved</th><th>% saved</th></tr></thead><tbody>${rows}</tbody>
      <tfoot><tr><td>Total</td><td class="cost">${esc(money(r.cost))}</td><td class="save">${esc(money(r.saved))}</td><td>${pctTxt(r.pct)}</td></tr></tfoot></table></div>
    ${r.delayed > 0 && r.delayCost > 0 ? `<p class="wait">Putting the migration off ${yrsTxt(r.delayed)} adds <b class="cost">${esc(money(r.delayCost))}</b> to its cost.</p>` : ''}
    <div class="notc"><b>Not counted in savings</b><span>Lower breach risk: about ${esc(money(r.risk))} a year (${as.v.prob}% yearly chance × ${esc(money(as.v.loss))} per breach × ${as.v.riskred}% less risk${r.m > 1 ? ` × ${int(r.m)} companies` : ''}).</span>${as.profile === 'partner' ? `<span>Partner revenue: ${esc(money(r.partner))} a year.</span>` : ''}</div>
    <div class="acts"><button type="button" class="btn pri" data-act="as-one">Download one-pager</button><button type="button" class="btn" data-act="as-xlsx">Download Excel model</button><button type="button" class="btn ghost" data-act="as-upload">Upload Excel model</button></div>
    <p class="fine">Savings exclude Vorixs licensing. Defaults are estimates for this client type; each saving is confirmed in a technical evaluation on the client’s systems.</p>
  </section>`;
}
function asTop() {
  const as = asState();
  const pe = as.profile === 'pe' ? AS_PE.map(([k, l, min, max]) => `<div><label for="asn-${k}">${l}</label><input class="asf asn" id="asn-${k}" data-k="${k}" type="text" inputmode="numeric" value="${esc(asBox(as.v[k], ''))}"></div>`).join('') : '';
  return `<section class="top"><div class="top-in"><h1>The cost of doing nothing.</h1><p>What securing the business will cost over the next few years without Vorixs, and how much of it Vorixs could save.</p>
    <div class="tool${pe ? ' pe' : ''}"><div><label for="as-cust">Client</label><input class="asf" id="as-cust" data-k="customer" type="text" placeholder="Client name" value="${esc(as.customer)}" maxlength="120"></div>
    <div><label for="as-prof">Client type</label><select class="asf" id="as-prof" data-k="profile">${Object.entries(AS_PROFILES).map(([k, p]) => `<option value="${k}"${as.profile === k ? ' selected' : ''}>${esc(p.label)}</option>`).join('')}</select></div>
    <div><label for="as-yrs">Years</label><select class="asf" id="as-yrs" data-k="years">${[1, 3, 5].map(n => `<option value="${n}"${as.years === n ? ' selected' : ''}>${yrsTxt(n)}</option>`).join('')}</select></div>
    <div><label for="as-scn">Scenario</label><select class="asf" id="as-scn" data-k="scenario">${['conservative', 'base', 'upside', 'custom'].map(s => `<option value="${s}"${as.scenario === s ? ' selected' : ''}${s === 'custom' && as.scenario !== 'custom' ? ' disabled' : ''}>${SCEN[s]}</option>`).join('')}</select></div>${pe}</div>${teamBar() + ''}</div></section>
  <div class="mini" id="asMini" aria-live="polite"></div>`;
}
function renderMain() {
  $('main').innerHTML = asTop() + `<div class="work"><div id="L">${asLeft()}</div><div id="RR">${asRight()}</div></div>`;
  draw(); persist(); watchHero();
}
// Phones: the bar with the two numbers shows once the headline numbers scroll out of view
let HO = null;
function watchHero() {
  const h = document.querySelector('.hero'), mini = $('asMini'); if (!h || !mini || !('IntersectionObserver' in window)) return;
  if (HO) HO.disconnect(); HO = new IntersectionObserver(es => es.forEach(e => mini.classList.toggle('on', !e.isIntersecting && e.boundingClientRect.top < 0)), { threshold: 0 }); HO.observe(h);
}
function refresh() {
  const rr = $('RR'); if (rr) { const y = window.scrollY, st = rr.scrollTop; rr.innerHTML = asRight(); rr.scrollTop = st; window.scrollTo(0, y); }
  draw(); persist(); watchHero();
}
function draw() {
  const as = asState(), r = asCalc(as), mini = $('asMini');
  if (mini) mini.innerHTML = `<span>Without Vorixs <b class="cost">${esc(money(r.cost))}</b></span><span>Savings <b class="save">${esc(money(r.saved))}</b></span>`;
  AS_SECTIONS.forEach(s => { const el = $('ast-' + s.id); if (el) el.innerHTML = secTotals(s, r); });
}

/* ---------- Inputs: sliders and boxes stay in step; results redraw as you move ---------- */
function asSet(k, raw, from) {
  const as = asState(), f = AS_FIELDS[k]; if (!f) return;
  let x = asParse(raw);
  if (!isFinite(x)) { const n = $('asn-' + k); if (n) n.value = asBox(as.v[k], f[5]); return; }
  x = Math.min(f[3], Math.max(f[2], x)); if (k === 'portfolio' || k === 'adopting') x = Math.round(x);
  as.v[k] = x; as.src[k] = 'client';
  if (k === 'portfolio' && as.v.adopting > x) as.v.adopting = x;
  if (k === 'adopting' && x > as.v.portfolio) as.v.adopting = x = Math.round(as.v.portfolio);
  if (k === 'loss') { as.lossRef = 'custom'; }
  if (AS_CASE[k] && as.scenario !== 'custom') { as.scenario = 'custom'; const s = $('as-scn'); if (s) { s.querySelector('[value=custom]').disabled = false; s.value = 'custom'; } }
  const n = $('asn-' + k), sl = $('asr-' + k), t = $('ass-' + k);
  if (n) n.value = asBox(x, f[5]); if (sl && from !== 'r') sl.value = x;
  if (k === 'portfolio' || k === 'adopting') { const a = $('asn-adopting'); if (a) a.value = asBox(as.v.adopting, ''); }
  if (t) { t.textContent = SRC.client; t.classList.add('mine'); }
  if (k === 'identity') document.querySelectorAll('[data-act=as-preset]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.v === x)));
  refresh();
}
document.addEventListener('input', e => {
  const el = e.target; if (!el.classList || !el.classList.contains('asf')) return;
  if (el.dataset.k === 'customer') { asState().customer = el.value.slice(0, 120); persist(); return; }
  if (el.type === 'range') asSet(el.dataset.k, el.value, 'r');
});
document.addEventListener('change', e => {
  const el = e.target; if (!el.classList || !el.classList.contains('asf')) return;
  const as = asState(), k = el.dataset.k;
  if (k === 'customer') { as.customer = el.value.slice(0, 120); persist(); return; }
  if (k === 'profile') { S.as = Object.assign(asDefaults(el.value, as.scenario === 'custom' ? 'base' : as.scenario), { customer: as.customer, years: as.years }); toast(AS_PROFILES[el.value].label + ' defaults loaded'); renderMain(); return; }
  if (k === 'years') { as.years = +el.value || 5; refresh(); return; }
  if (k === 'scenario') { if (AS_CI[el.value] === undefined) return; as.scenario = el.value; Object.entries(AS_CASE).forEach(([key, arr]) => { as.v[key] = arr[AS_CI[el.value]]; delete as.src[key]; }); renderMain(); return; }
  if (k === 'lossRef') { const b = L.breachRefs.find(x => x.id === el.value); if (!b) return; as.lossRef = el.value; as.v.loss = b.value; delete as.src.loss; renderMain(); return; }
  if (el.classList.contains('asn')) asSet(k, el.value, 'n');
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.classList && e.target.classList.contains('asn')) e.target.blur(); });
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act, as = asState();
  if (a === 'as-preset') { asSet(b.dataset.k, b.dataset.v, 'p'); return; }
  if (a === 'as-reset') { S.as = Object.assign(asDefaults(as.profile, 'base'), { customer: as.customer, years: as.years }); toast('Defaults restored'); renderMain(); return; }
  if (a === 'as-one') { await download('Vorixs-one-pager-' + analysisId() + '.html', asOnePager()); await autoKeep('One-pager downloaded'); return; }
  if (a === 'as-xlsx') { let file; try { file = asXlsx(); } catch (err) { console.error(err); toast('The Excel model could not be built.'); return; } await download('Vorixs-economic-model-' + analysisId() + '.xlsx', file); await autoKeep('Excel model downloaded'); return; }
  if (a === 'as-upload') {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'; inp.style.display = 'none';
    inp.addEventListener('change', () => { const f = inp.files && inp.files[0]; inp.remove(); if (f) asUpload(f); });
    document.body.appendChild(inp); inp.click(); return;
  }
});


/* ---------- Client versions (deal desk only) ----------
   Anyone on the team can save the assessment for a client. Every save is a new, dated version with who saved it;
   nothing is overwritten. Kept in the deal desk's team database (collection "assessments"); the retired pricing app's
   "scenarios" are left untouched. Downloading a one-pager or Excel model for a named client keeps a version too. */
let DB = null, USER = null, ME = null, SAVED = [], SAVED_OK = false, SESSIONV = {};
// The retired full pricing app as it stood on 17 Dec (frozen copy); linked from the deal desk only
const FULL_APP = 'https://claude.ai/artifact/KF1YNMETEtgcXFDR2P1QM9';
const asJSON = () => JSON.stringify(S.as);
function teamBar() {
  const cur = SAVED.find(x => x.id === S.curId);
  return `<div class="team"><span class="cur" id="teamCur">${cur ? `Saved as <b>${esc(cur.name)}</b> · version ${esc(String(cur.versions || 1))}` : 'Not saved yet'}</span>
    <button type="button" class="btn" data-act="sv-save">Save version</button><button type="button" class="btn" data-act="sv-open">Saved clients</button>
    <a class="alt" href="${FULL_APP}" target="_blank" rel="noopener" title="Opens the archived pricing app in a new tab">Full pricing app ↗</a></div>`;
}
function updateTeam() { const el = $('teamCur'); if (!el) return; const cur = SAVED.find(x => x.id === S.curId); if (cur) { el.textContent = ''; el.append('Saved as ', Object.assign(document.createElement('b'), { textContent: cur.name }), ` · version ${cur.versions || 1}`); } else el.textContent = 'Not saved yet'; }
function dlg(html) { $('dlg-in').innerHTML = html; const d = $('dlg'); try { d.showModal(); } catch (_) { d.setAttribute('open', ''); } }
function dlgClose() { const d = $('dlg'); try { d.close(); } catch (_) { d.removeAttribute('open'); } }
async function namesOf(ids) {
  const out = {}, u = [...new Set(ids.filter(Boolean))];
  if (USER && u.length) { try { const ps = await USER.profiles(u); u.forEach(k => { out[k] = (ps[k] && ps[k].name) || ''; }); } catch (_) { } }
  return k => (k && (out[k] || (k === ME ? 'You' : 'A teammate'))) || 'Unknown';
}
const when = t => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
async function saveVersion({ name, note, separate, auto }) {
  const head0 = !separate && SAVED.find(x => x.id === S.curId), now = Date.now(), as = asState();
  const id = head0 ? head0.id : 'a-' + now.toString(36) + Math.random().toString(36).slice(2, 6), vid = 'v-' + now.toString(36) + Math.random().toString(36).slice(2, 6);
  const data = asJSON(), client = (as.customer || '').trim();
  const head = { name, client, profile: as.profile, data, updatedAt: now, by: ME || '', createdAt: head0 ? head0.createdAt || now : now, createdBy: head0 ? head0.createdBy || '' : ME || '',
    versions: (head0 ? head0.versions || 1 : 0) + 1, lastNote: note || '', lastVersion: vid };
  const ver = { at: now, by: ME || '', note: note || '', name, client, profile: as.profile, data, auto: !!auto };
  if (DB) { try { await DB.doc('assessments/' + id + '/versions/' + vid).set(ver); await DB.doc('assessments/' + id).set(head); } catch (err) { console.error(err); toast(auto ? 'The automatic client copy could not be saved' : 'Save failed; nothing was changed'); return false; } }
  else (SESSIONV[id] = SESSIONV[id] || []).push(Object.assign({ id: vid }, ver));
  SAVED = SAVED.filter(x => x.id !== id).concat([Object.assign({ id }, head)]);
  S.curId = id; S.curVer = vid; persist(); updateTeam();
  toast(auto ? `${note}: kept as version ${head.versions} of ${name}` : DB ? `Saved version ${head.versions} of ${name}` : 'Saved for this session only (team storage is not available here)');
  return true;
}
async function autoKeep(what) {
  const client = (asState().customer || '').trim(); if (!client || /^(sample|illustrative)\b/i.test(client)) return;
  const head = SAVED.find(x => x.id === S.curId); if (head && head.data === asJSON()) return;
  await saveVersion({ name: head ? head.name : client, note: what, auto: true });
}
async function versionsOf(id) {
  let list = (SESSIONV[id] || []).slice();
  if (DB) { try { const snap = await DB.collection('assessments/' + id + '/versions').get(); list = snap.docs.map(d => Object.assign({ id: d.id }, d.data())); } catch (err) { console.error(err); } }
  return list.sort((a, b) => b.at - a.at);
}
function openData(json, id, vid) {
  let as; try { as = JSON.parse(json); } catch (_) { as = null; }
  if (!as || !as.v || !AS_PROFILES[as.profile]) { toast('That version could not be opened'); return; }
  S.as = as; S.curId = id; S.curVer = vid || ''; asState(); dlgClose(); renderMain(); window.scrollTo(0, 0);
}
async function openSaved() {
  if (DB && !SAVED_OK) { dlg('<h3>Saved clients</h3><p class="note">Loading the team’s saved clients…</p>'); const t0 = Date.now(); while (!SAVED_OK && Date.now() - t0 < 10000) await new Promise(r => setTimeout(r, 200)); }
  const list = SAVED.slice().sort((a, b) => b.updatedAt - a.updatedAt), who = await namesOf(list.map(x => x.by));
  const groups = {}; list.forEach(x => { const k = x.client || x.name; (groups[k] = groups[k] || []).push(x); });
  const rows = Object.entries(groups).map(([c, xs]) => `<tr class="grp"><td colspan="2">${esc(c)}</td></tr>` + xs.map(x => `<tr><td><b>${esc(x.name)}</b><small>${esc((AS_PROFILES[x.profile] || {}).label || '')} · ${esc(String(x.versions || 1))} version${(x.versions || 1) > 1 ? 's' : ''} · last saved ${esc(when(x.updatedAt))} by ${esc(who(x.by))}</small></td>
    <td class="r"><button type="button" class="btn" data-act="sv-hist" data-v="${esc(x.id)}">History</button><button type="button" class="btn pri" data-act="sv-load" data-v="${esc(x.id)}">Open</button></td></tr>`).join('')).join('');
  dlg(`<h3>Saved clients</h3><p class="note">Every save by anyone on the team is kept as a dated version. Open the latest, or open History for earlier versions.</p>
    ${list.length ? `<div class="dscroll"><table class="dt"><tbody>${rows}</tbody></table></div>` : `<p class="empty">${DB && !SAVED_OK ? 'The team’s saved clients could not be loaded. Try again in a moment.' : 'Nothing saved yet. Use Save version to keep one for the team.'}</p>`}
    <div class="dacts"><button type="button" class="btn" data-act="dlg-x">Close</button></div>`);
}
async function openHistory(id) {
  const x = SAVED.find(y => y.id === id); if (!x) return;
  const vs = await versionsOf(id), who = await namesOf(vs.map(v => v.by));
  dlg(`<h3>History · ${esc(x.name)}</h3><p class="note">Newest first. Opening a version makes it your working copy; saving again adds a new version and keeps this one.</p>
    <div class="dscroll"><table class="dt"><tbody>${vs.map((v, k) => `<tr><td><b>${esc(when(v.at))}</b>${k === 0 ? ' <span class="tag">Latest</span>' : ''}<small>${esc(who(v.by))}${v.note ? ' · ' + esc(v.note) : ''}${v.auto ? ' · kept automatically' : ''}</small></td>
      <td class="r"><button type="button" class="btn" data-act="sv-load-ver" data-v="${esc(id)}" data-w="${esc(v.id)}">Open</button></td></tr>`).join('') || '<tr><td>No versions found.</td></tr>'}</tbody></table></div>
    <div class="dacts"><button type="button" class="btn" data-act="sv-open">Back</button><button type="button" class="btn" data-act="dlg-x">Close</button></div>`);
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act;
  if (a === 'dlg-x') { dlgClose(); return; }
  if (a === 'sv-open') { openSaved(); return; }
  if (a === 'sv-hist') { openHistory(b.dataset.v); return; }
  if (a === 'sv-load') { const x = SAVED.find(y => y.id === b.dataset.v); if (x) { openData(x.data, x.id, x.lastVersion); toast('Opened ' + x.name); } return; }
  if (a === 'sv-load-ver') { const vs = await versionsOf(b.dataset.v), v = vs.find(y => y.id === b.dataset.w); if (v) { openData(v.data, b.dataset.v, v.id); toast('Opened the version from ' + when(v.at)); } else toast('That version could not be found'); return; }
  if (a === 'sv-save') {
    const cur = SAVED.find(x => x.id === S.curId), nm = cur ? cur.name : (asState().customer || '');
    dlg(`<h3>Save version</h3><p class="note">${cur ? `Adds a new version to <b>${esc(cur.name)}</b>. Earlier versions are kept.` : 'Saves this assessment for the team as a new client.'}</p>
      <label class="dl" for="sv-name">Name</label><input id="sv-name" type="text" maxlength="120" value="${esc(nm)}" placeholder="Client name">
      <label class="dl" for="sv-note">What changed (optional)</label><input id="sv-note" type="text" maxlength="200" placeholder="e.g. client’s own IT budget and agent count">
      ${cur ? '<label class="chk"><input id="sv-new" type="checkbox"> Save as a separate client instead</label>' : ''}
      <div class="dacts"><button type="button" class="btn" data-act="dlg-x">Cancel</button><button type="button" class="btn pri" data-act="sv-save-ok">Save</button></div>`);
    setTimeout(() => { const n = $('sv-name'); if (n) n.focus(); }, 30); return;
  }
  if (a === 'sv-save-ok') {
    const name = ($('sv-name').value || '').trim().slice(0, 120); if (!name) { toast('Add a name first'); $('sv-name').focus(); return; }
    const note = ($('sv-note').value || '').trim().slice(0, 200), sep = !!($('sv-new') && $('sv-new').checked);
    b.disabled = true; const ok = await saveVersion({ name, note, separate: sep }); b.disabled = false; if (ok) dlgClose(); return;
  }
});
async function connectTeam() {
  try { USER = await window.claude?.use?.('user'); if (USER) ME = await USER.id().catch(() => null); } catch (_) { USER = null; }
  try { DB = await window.claude?.use?.('db'); } catch (_) { DB = null; }
  if (!DB) return;
  try { DB.collection('assessments').onSnapshot(snap => { SAVED = snap.docs.map(d => Object.assign({ id: d.id }, d.data())); SAVED_OK = true; updateTeam(); }, err => { console.error(err); }); } catch (err) { console.error(err); }
}

/* ---------- Downloads ---------- */
let DL = null;
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 2200); }
async function download(filename, data) {
  if (DL) { try { await DL.save({ filename, data }); } catch (_) { toast('Download was not completed.'); } return; }
  try {
    const type = /\.xlsx$/.test(filename) ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'text/html;charset=utf-8';
    const url = URL.createObjectURL(new Blob([data], { type }));
    const a = document.createElement('a'); a.href = url; a.download = filename; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000); toast('Downloaded ' + filename);
  } catch (_) { toast('Download was blocked by the browser.'); }
}

/* ---------- One-pager: one Letter page, print-ready ---------- */
function sheetCss() {
  return `@page{size:letter;margin:0}*{box-sizing:border-box}
body{margin:0;background:#E7EBF3;color:#101B30;font:12px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.sheet{width:8.5in;height:11in;margin:28px auto;background:#fff;box-shadow:0 18px 50px rgba(23,28,89,.18);display:flex;flex-direction:column;overflow:hidden}
.band{position:relative;background:linear-gradient(115deg,#2943C4 0%,#202E94 52%,#171C59 100%);color:#fff;padding:22px 44px 20px}
.band:before{content:'';position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.055) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.055) 1px,transparent 1px);background-size:30px 30px}
.band>*{position:relative}.tp{display:flex;justify-content:space-between;align-items:baseline}.brand{font-weight:700;font-size:15px;letter-spacing:.42em}
.kick{font-size:9.5px;font-weight:700;letter-spacing:.2em;text-transform:uppercase;color:#B8CEF5}
h1{font:400 31px/1.08 Georgia,"Times New Roman",serif;margin:12px 0 5px}.meta{font-size:11.5px;color:#DCE5FF}
.hero{display:grid;grid-template-columns:1fr 1fr;gap:18px;padding:18px 44px 4px}.hero>div{border-top:4px solid;padding-top:10px}.hero .c{border-color:#C62828}.hero .s{border-color:#1B7F3B}
.hero small{display:block;font-size:9.5px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:#5E6B85}
.hero b{display:block;font:600 44px/1 Georgia,"Times New Roman",serif;margin:8px 0 6px;font-variant-numeric:tabular-nums}.hero .c b{color:#C62828}.hero .s b{color:#1B7F3B}.hero span{font-size:11px;color:#3C4A63}
.port{margin:8px 44px 0;font-size:11px;color:#3C4A63}
.grid{display:grid;grid-template-columns:1.05fr 1fr;gap:26px;padding:14px 44px 0}h2{font:400 16px/1.2 Georgia,"Times New Roman",serif;margin:0 0 8px}
.leg{display:flex;gap:14px;font-size:9.5px;color:#5E6B85;margin:0 0 2px}.leg i{display:inline-block;width:14px;height:3px;margin-right:5px;vertical-align:middle}.leg i.g{height:9px;background:rgba(27,127,59,.16)}
table{width:100%;border-collapse:collapse;font-size:10.5px}th{font-size:8.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#5E6B85;text-align:right;padding:0 0 5px;border-bottom:1px solid #C9D2E0}th:first-child{text-align:left}
td{padding:5px 0;border-bottom:1px solid #E3E8F1;font-variant-numeric:tabular-nums;text-align:right}td:first-child{text-align:left}tfoot td{font-weight:700;border-bottom:0;border-top:1.5px solid #101B30}
.r{color:#C62828}.g{color:#1B7F3B}
.thr{display:grid;gap:6px}.thr>div{border-left:2px solid #2943C4;padding:1px 0 1px 10px}.thr b{display:block;font-size:9px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#2943C4}.thr span{font-size:10.5px;color:#3C4A63}
.box{background:#F7F9FD;border:1px solid #E3E8F1;padding:9px 12px;font-size:10.5px;color:#3C4A63;margin-bottom:8px}.box b{color:#101B30}
.val{display:grid;grid-template-columns:repeat(3,1fr);gap:18px;margin:14px 44px 0;padding-top:10px;border-top:1px solid #DCE4EF}.val b{display:block;font:400 22px/1 Georgia,serif;color:#B8CEF5}.val h3{font-size:9.5px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#2943C4;margin:6px 0 3px}.val span{font-size:10.5px;color:#3C4A63}
.foot{margin-top:auto;padding:12px 44px 16px;border-top:1px solid #DCE4EF;font-size:8.5px;line-height:1.5;color:#5E6B85;display:flex;justify-content:space-between;gap:20px}.foot b{color:#101B30}
.noprint{position:fixed;top:14px;right:16px;background:#2943C4;color:#fff;border:0;padding:10px 16px;font:600 13px/1 -apple-system,"Segoe UI",Helvetica,Arial,sans-serif;cursor:pointer;box-shadow:0 6px 18px rgba(23,28,89,.25)}
@media print{body{background:#fff}.sheet{margin:0;box-shadow:none}.noprint{display:none}}
@media screen and (max-width:860px){.sheet{width:auto;height:auto;margin:0}.tp{flex-direction:column;gap:6px}.band,.hero,.grid,.foot{padding-left:20px;padding-right:20px}.port,.val{margin-left:20px;margin-right:20px}.grid,.hero,.val{grid-template-columns:1fr}.hero b{font-size:38px}.foot{flex-direction:column}.noprint{position:static;margin:12px 20px;width:calc(100% - 40px)}}`;
}
function asOnePager() {
  const as = asState(), r = asCalc(as), P = AS_PROFILES[as.profile], N = r.y, name = who(as);
  const meta = `${P.label}${r.pe ? ` · ${int(r.m)} of ${int(r.port)} portfolio companies adopting` : ''} · ${yrsTxt(N)} · ${SCEN[as.scenario]} case`;
  const rows = COST.map((s, j) => `<tr><td>${esc(s.title)}</td><td class="r">${esc(money(r.catCost[j]))}</td><td class="g">${esc(money(r.catSaved[j]))}</td></tr>`).join('');
  const bref = ((L.breachRefs.find(b => b.id === as.lossRef) || {}).label || 'client figure').replace('IBM Cost of a Data Breach 2025: ', 'IBM 2025, ');
  const body = `<div class="band"><div class="tp"><span class="brand">VORIXS</span><span class="kick">Economic assessment · ${esc(today())}</span></div><h1>${esc(name)}</h1><div class="meta">${esc(meta)}</div></div>
<div class="hero"><div class="c"><small>Cost without Vorixs · ${esc(yrsTxt(N))}</small><b>${esc(money(r.cost))}</b><span>What securing the business costs on the current path.</span></div>
<div class="s"><small>Savings with Vorixs</small><b>${esc(money(r.saved))}</b><span>${pctTxt(r.pct)} of that cost, before Vorixs licensing.</span></div></div>
${r.pe ? `<p class="port">Whole portfolio of ${int(r.port)} companies: <b class="r">${esc(money(r.portCost))}</b> cost without Vorixs; <b class="g">${esc(money(r.portSaved))}</b> savings if every company adopts.</p>` : ''}
<div class="grid"><div><h2>Cost over time</h2><div class="leg"><span><i style="background:#C62828"></i>Without Vorixs</span><span><i style="background:#1B7F3B"></i>With Vorixs</span><span><i class="g"></i>Savings</span></div>${asChart(r, { print: true })}</div>
<div><h2>Where the savings come from</h2><table><thead><tr><th>Cost</th><th>Without Vorixs</th><th>Saved</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><td>Total</td><td class="r">${esc(money(r.cost))}</td><td class="g">${esc(money(r.saved))}</td></tr></tfoot></table></div></div>
<div class="grid"><div><h2>Why the cost is rising</h2><div class="thr"><div><b>Quantum decryption</b><span>Moving to quantum-safe encryption costs 2.5–5% of a year’s IT budget (BCG), with critical systems due by 2030.</span></div>
<div><b>AI agents</b><span>Every agent needs its own identity and access controls, and identity products charge per agent.</span></div>
<div><b>Data breaches</b><span>One breach averages ${esc(money(as.v.loss))} (${esc(bref)}).</span></div></div></div>
<div>${r.delayed > 0 && r.delayCost > 0 ? `<h2>The cost of waiting</h2><div class="box">Putting the migration off ${esc(yrsTxt(r.delayed))} adds <b class="r">${esc(money(r.delayCost))}</b> to its cost.</div>` : ''}
<h2>Not counted in savings</h2><div class="box">Lower breach risk: about <b>${esc(money(r.risk))}</b> a year (${as.v.prob}% yearly chance × ${esc(money(as.v.loss))} × ${as.v.riskred}% less risk${r.m > 1 ? ` × ${int(r.m)} companies` : ''}).${as.profile === 'partner' ? ` Partner revenue: <b>${esc(money(r.partner))}</b> a year.` : ''}</div></div></div>
<div class="val"><div><b>01</b><h3>Confirm the figures</h3><span>Replace estimates with the client’s own spend, agents, keys and staffing.</span></div>
<div><b>02</b><h3>Validate on their systems</h3><span>Test each Vorixs capability on the client’s systems; only measured savings count.</span></div>
<div><b>03</b><h3>Choose where to start</h3><span>Pick the systems and teams to cover first, based on where the savings are largest.</span></div></div>
<div class="foot"><div><b>Estimates for discussion. Savings exclude Vorixs licensing.</b> Sources: BCG (Oct 2025; Dec 2026); IBM Cost of a Data Breach 2025; AWS, Microsoft and Aembit list prices (Dec 2026). Analysis ${esc(analysisId())}.</div><div style="text-align:right;white-space:nowrap"><b style="letter-spacing:.3em">VORIXS</b></div></div>`;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Vorixs · ${esc(name)}</title><style>${sheetCss()}</style></head>
<body><button class="noprint" onclick="window.print()">Print or save as PDF</button><main class="sheet">${body}</main></body></html>`;
}

/* ---------- Excel model: laid out like a bank model, every line a live formula ---------- */
const AS_XL_NAMES = { it: 'IT_Budget', pq: 'Migration_Pct', start: 'Migration_Start', spread: 'Migration_Years', delayYrs: 'Delay_Years', delayPct: 'Delay_Increase', a0: 'Save_Migration',
  agents: 'Agents_Today', growth: 'Agent_Growth', identity: 'Identity_Price', a1: 'Save_Agents', keys: 'Managed_Keys', keyprice: 'Key_Price', certs: 'Certificates', certprice: 'Cert_Price', vault: 'Vault_HSM', a2: 'Save_Keys',
  compute: 'Compute_Spend', cg: 'Compute_Growth', affected: 'Compute_Affected', overhead: 'PQ_Overhead', a3: 'Save_Compute', fte: 'New_Hires', salary: 'Hire_Cost', hours: 'Integration_Hours', rate: 'Eng_Rate', a4: 'Save_Staff',
  prob: 'Breach_Prob', loss: 'Breach_Cost', riskred: 'Risk_Reduction', customers: 'Partner_Customers', adopt: 'Partner_Adoption', upsell: 'Partner_Price', delivery: 'Partner_Delivery' };
const XI = 'Inputs', XHR = 14;   // Inputs header row
function asXlsx() {
  const as = asState(), r = asCalc(as), Y = r.all, v = as.v, ci = AS_CI[as.scenario] ?? 1, P = AS_PROFILES[as.profile], name = who(as);
  const B = XL.book(), C = XL.col, yrs = [0, 1, 2, 3, 4], cols = yrs.map(i => C(2 + i)), scen = ['Conservative', 'Base', 'Upside'][ci];
  const cover = B.sheet('Cover', { widths: [3, 24, 78] }), sum = B.sheet('Summary', { widths: [52, 16, 16, 12, 4] , freeze: [3, 0] });
  const inp = B.sheet(XI, { widths: [46, 9, 13, 13, 13, 13, 13, 14, 62], freeze: [XHR, 1], landscape: true }), mod = B.sheet('Model', { widths: [44, 2, 13, 13, 13, 13, 13, 14, 14], freeze: [5, 2], landscape: true });
  const NUMH = /^(Conservative|Base|Upside|Override|Live|Year \d|Total|Horizon|Without Vorixs|Saved|% Saved|Value)$/;
  const hdr = (sh, r1, labels) => labels.forEach((l, i) => sh.set(r1 - 1, i, l, { font: 'band', fill: 'band', align: NUMH.test(l) ? 'right' : '', indent: i && !NUMH.test(l) ? 1 : 0 }));
  const sec = (sh, r1, text, n) => { for (let i = 0; i < n; i++) sh.set(r1 - 1, i, i ? '' : text, { font: 'head', fill: 'soft' }); };
  const head = (sh, t, sub) => { sh.set(0, 0, 'Vorixs', { font: 'brand' }); sh.set(1, 0, t, { font: 'title' }); sh.set(2, 0, sub, { font: 'sub' }); };

  // Inputs
  head(inp, 'Inputs', `${name} | Blue = input; yellow = key driver; percentages stored as decimals`);
  inp.set(4, 0, 'Client', { font: 'bold' }); inp.set(4, 2, name, { font: 'input' }); inp.merge('C5', 'E5');
  inp.set(5, 0, 'Client Type', { font: 'bold' }); const pRef = inp.set(5, 2, P.label, { font: 'input', fill: 'key', border: 'box' }); inp.list(pRef, Object.values(AS_PROFILES).map(x => x.label)); B.name('Profile', XI, pRef);
  inp.set(6, 0, 'Scenario', { font: 'bold' }); const sRef = inp.set(6, 2, scen, { font: 'input', fill: 'key', border: 'box' }); inp.list(sRef, ['Conservative', 'Base', 'Upside']); B.name('Scenario', XI, sRef);
  inp.set(7, 0, 'Horizon (Years)', { font: 'bold' }); const hRef = inp.set(7, 2, as.years, { font: 'input', fill: 'key', border: 'box', fmt: 'num', align: 'right' }); inp.list(hRef, ['1', '3', '5']); B.name('Horizon', XI, hRef);
  inp.set(8, 0, 'Scenario Index', {}); B.name('Scenario_No', XI, inp.set(8, 2, ci + 1, { f: `MATCH(C7,$C$${XHR}:$E$${XHR},0)`, fmt: 'num', align: 'right' }));
  inp.set(9, 0, 'Portfolio Companies (Private Equity Only)', { font: 'bold' }); B.name('Portfolio_Companies', XI, inp.set(9, 2, Math.round(v.portfolio), { font: 'input', fmt: 'num', align: 'right' }));
  inp.set(10, 0, 'Companies Adopting Vorixs (Private Equity Only)', { font: 'bold' }); B.name('Adopting_Companies', XI, inp.set(10, 2, Math.round(v.adopting), { font: 'input', fmt: 'num', align: 'right' }));
  inp.set(11, 0, 'Companies Modeled', {}); B.name('Companies_Modeled', XI, inp.set(11, 2, r.m, { f: 'IF(Profile="Private equity",MAX(1,MIN(ROUND(Adopting_Companies,0),ROUND(Portfolio_Companies,0))),1)', fmt: 'num', align: 'right' }));
  inp.set(9, 3, 'Per-company inputs below are multiplied by the companies adopting.', { font: 'note' });
  hdr(inp, XHR, ['Assumption', 'Unit', 'Conservative', 'Base', 'Upside', 'Override', 'Live', 'Source', 'Comment']);
  let row = XHR + 1;
  AS_SECTIONS.forEach(s => {
    sec(inp, row, s.xl + (s.only ? ' (Partner Only)' : ''), 9); row++;
    s.fields.forEach(f => {
      const [k, lab, , max, step, u, src, note] = f, sc = u === '%' ? 0.01 : 1, val = v[k] * sc, cs = AS_CASE[k], rr = row - 1;
      const fmt = u === '$' ? (max <= 1000 ? 'usd2' : 'usd') : u === '%' ? (k === 'pq' ? 'pct2' : 'pct') : u === 'yr' ? 'year' : u === 'yrs' ? 'yrs' : step < 1 ? 'num1' : 'num';
      inp.set(rr, 0, lab, { indent: 1 }); inp.set(rr, 1, { '$': '$', '%': '%', yr: 'Year', yrs: 'Years' }[u] || '#', { font: 'sub', align: 'center' });
      if (cs) {
        cs.forEach((x, i) => inp.set(rr, 2 + i, x * sc, { font: 'input', fmt }));
        const over = Math.abs(val - cs[ci] * sc) > 1e-9;
        inp.set(rr, 5, over ? val : '', { font: 'input', fmt, fill: over ? 'key' : 'none' });
        inp.set(rr, 6, val, { f: `IF(F${row}="",INDEX(C${row}:E${row},1,Scenario_No),F${row})`, fmt });
      } else { inp.set(rr, 5, val, { font: 'input', fmt }); inp.set(rr, 6, val, { f: `F${row}`, fmt }); }
      inp.set(rr, 7, as.src[k] === 'client' ? SRC.client : SRC[src], { font: 'sub', indent: 1 }); inp.set(rr, 8, (k === 'it' && as.profile === 'pe' ? 'Per portfolio company' : note) || '', { font: 'note' });
      B.name(AS_XL_NAMES[k], XI, 'G' + row); row++;
    });
    row++;
  });
  inp.set(row - 1, 0, 'A blank Override uses the selected scenario. Enter a value in Override to replace it.', { font: 'note' });

  // Model ($ in thousands via number format; every cell a formula off Inputs)
  head(mod, 'Model', `${name} | ${P.label} | ${scen} case | $ in thousands`);
  hdr(mod, 5, ['($ in thousands)', '', ...yrs.map(i => 'Year ' + (i + 1)), 'Total', 'Horizon']);
  mod.set(5, 0, 'Year', { font: 'sub' }); yrs.forEach(i => mod.set(5, 2 + i, i + 1, { font: 'sub', fmt: 'num', align: 'right' }));
  mod.set(6, 0, 'Horizon Flag', { font: 'sub' }); yrs.forEach(i => mod.set(6, 2 + i, i + 1 <= as.years ? 1 : 0, { f: `IF(${cols[i]}$6<=Horizon,1,0)`, fmt: 'num', font: 'sub', align: 'right' }));
  let R = 7; const rows = {};
  const line = (key, label, fn, vals, o = {}) => {
    R++; const rr = R - 1; rows[key] = R; const fmt = o.total || o.key ? 'usdk' : 'k', bd = o.total ? 'sub' : o.key ? 'total' : 'none', font = o.key || o.total ? 'bold' : 'base';
    mod.set(rr, 0, label, { font, indent: o.total || o.key ? 0 : 1, border: bd }); mod.set(rr, 1, '', { border: bd });
    yrs.forEach(i => mod.set(rr, 2 + i, vals[i], { f: fn(cols[i], i), fmt, font, border: bd }));
    if (!o.noTotal) { mod.set(rr, 7, vals.reduce((a, b) => a + b, 0), { f: `SUM(C${R}:G${R})`, fmt, font: 'bold', border: bd }); mod.set(rr, 8, vals.slice(0, as.years).reduce((a, b) => a + b, 0), { f: `SUMPRODUCT(C${R}:G${R},$C$7:$G$7)`, fmt, font: 'bold', border: bd, fill: 'soft' }); }
    return R;
  };
  const section = text => { R += 2; sec(mod, R, text, 9); };
  const convF = [
    c => `IF(AND(${c}$6>=Migration_Start,${c}$6<Migration_Start+Migration_Years),IT_Budget*Migration_Pct/Migration_Years,0)*Companies_Modeled`,
    c => `Agents_Today*(1+Agent_Growth)^(${c}$6-1)*Identity_Price*12*Companies_Modeled`,
    () => `(Managed_Keys*Key_Price*12+Certificates*Cert_Price+Vault_HSM)*Companies_Modeled`,
    c => `Compute_Spend*(1+Compute_Growth)^(${c}$6-1)*Compute_Affected*PQ_Overhead*Companies_Modeled`,
    c => `(New_Hires*Hire_Cost+IF(${c}$6=1,Integration_Hours*Eng_Rate,0))*Companies_Modeled`];
  const shareN = ['Save_Migration', 'Save_Agents', 'Save_Keys', 'Save_Compute', 'Save_Staff'];
  R = 7; section('Cost Without Vorixs');
  COST.forEach((s, j) => line('conv' + j, s.xl, convF[j], Y.map(y => y.conv[j])));
  line('convT', 'Total Cost Without Vorixs', c => `SUM(${c}${rows.conv0}:${c}${rows.conv4})`, Y.map(y => y.convT), { key: true });
  section('Savings with Vorixs (Before Vorixs Licensing)');
  COST.forEach((s, j) => line('sv' + j, s.xl, c => `${c}${rows['conv' + j]}*${shareN[j]}`, Y.map(y => y.saved[j])));
  line('svT', 'Total Savings with Vorixs', c => `SUM(${c}${rows.sv0}:${c}${rows.sv4})`, Y.map(y => y.saveT), { key: true });
  section('Cost with Vorixs (Before Vorixs Licensing)');
  COST.forEach((s, j) => line('re' + j, s.xl, c => `${c}${rows['conv' + j]}-${c}${rows['sv' + j]}`, Y.map(y => y.conv[j] - y.saved[j])));
  line('reT', 'Total Cost with Vorixs', c => `SUM(${c}${rows.re0}:${c}${rows.re4})`, Y.map(y => y.resT), { total: true });
  section('If the Migration Is Delayed (Without Vorixs)');
  line('delMig', 'Post-Quantum Migration (Delayed)', c => `IF(AND(${c}$6>=Migration_Start+Delay_Years,${c}$6<Migration_Start+Delay_Years+Migration_Years),IT_Budget*Migration_Pct*(1+Delay_Increase)^Delay_Years/Migration_Years,0)*Companies_Modeled`, Y.map(y => y.delayT - (y.convT - y.conv[0])));
  line('delT', 'Total Cost (Migration Delayed)', c => `${c}${rows.convT}-${c}${rows.conv0}+${c}${rows.delMig}`, Y.map(y => y.delayT), { total: true });
  section('Cumulative');
  const cum = k => { const out = []; Y.forEach((y, i) => out.push((i ? out[i - 1] : 0) + y[k])); return out; };
  [['cumConv', 'Cost Without Vorixs', 'convT', 'convT'], ['cumVx', 'Cost with Vorixs', 'reT', 'resT'], ['cumSv', 'Savings with Vorixs', 'svT', 'saveT']].forEach(([key, l, src, yk]) => line(key, l, (c, i) => i ? `${cols[i - 1]}${R}+${c}${rows[src]}` : `${c}${rows[src]}`, cum(yk), { noTotal: true }));

  // Summary
  head(sum, 'Summary', '');
  sum.set(2, 0, `${name} | ${P.label} | ${scen} case | ${as.years}-year horizon | $ in thousands unless noted`, { f: `Inputs!C5&" | "&Profile&" | "&Scenario&" case | "&Horizon&"-year horizon | $ in thousands unless noted"`, font: 'sub' });
  const g = (rr, label, val, f, o = {}) => { sum.set(rr - 1, 0, label, { font: o.font ? 'bold' : o.bold ? 'bold' : 'base', border: o.border || 'none', indent: o.indent ? 1 : 0 }); sum.set(rr - 1, 1, val, { f, fmt: o.fmt || 'usdk', font: o.font || (o.bold ? (/!/.test(f) ? 'linkB' : 'bold') : (/!/.test(f) ? 'link' : 'base')), border: o.border || 'none', align: 'right' }); };
  hdr(sum, 5, ['Key Outputs', 'Value']);
  g(6, 'Cost Without Vorixs (Horizon)', r.cost, `Model!I${rows.convT}`, { font: 'cost', border: 'box' });
  g(7, 'Savings with Vorixs, Before Vorixs Licensing (Horizon) (1)', r.saved, `Model!I${rows.svT}`, { font: 'save', border: 'box' });
  g(8, 'Savings as % of Cost Without Vorixs', r.pct, 'IF(B6=0,0,B7/B6)', { fmt: 'pct' });
  g(9, 'Cost with Vorixs, Before Vorixs Licensing (Horizon)', r.withVx, `Model!I${rows.reT}`);
  g(10, 'Added Cost if the Migration Is Delayed (2)', r.delayCost, 'IT_Budget*Migration_Pct*((1+Delay_Increase)^Delay_Years-1)*Companies_Modeled');
  hdr(sum, 12, ['Whole Portfolio (Private Equity Only)', '']);
  const isPE = 'Profile="Private equity"';
  g(13, 'Portfolio Companies', r.pe ? r.port : 'n/a', `IF(${isPE},Portfolio_Companies,"n/a")`, { fmt: 'num' });
  g(14, 'Companies Adopting Vorixs', r.pe ? r.m : 'n/a', `IF(${isPE},Companies_Modeled,"n/a")`, { fmt: 'num' });
  g(15, 'Cost Without Vorixs, Whole Portfolio (Horizon)', r.pe ? r.portCost : 'n/a', `IF(${isPE},B6/Companies_Modeled*Portfolio_Companies,"n/a")`);
  g(16, 'Savings if Every Company Adopts (Horizon)', r.pe ? r.portSaved : 'n/a', `IF(${isPE},B7/Companies_Modeled*Portfolio_Companies,"n/a")`);
  hdr(sum, 18, ['Not Counted in Savings (Annual)', '']);
  g(19, 'Lower Breach Risk, Risk-Adjusted (3)', r.risk, 'Breach_Prob*Breach_Cost*Risk_Reduction*Companies_Modeled');
  g(20, 'Partner Revenue (4)', as.profile === 'partner' ? r.partner : 0, 'IF(Profile="Commercial partner",Partner_Customers*Partner_Adoption*(Partner_Price-Partner_Delivery),0)');
  hdr(sum, 22, ['Savings by Category (Horizon)', 'Without Vorixs', 'Saved', '% Saved']);
  COST.forEach((s, j) => { const rr = 22 + j, Rr = rr + 1;
    sum.set(rr, 0, s.xl, { indent: 1 }); sum.set(rr, 1, r.catCost[j], { f: `Model!I${rows['conv' + j]}`, fmt: 'k', font: 'link' });
    sum.set(rr, 2, r.catSaved[j], { f: `Model!I${rows['sv' + j]}`, fmt: 'k', font: 'link' });
    sum.set(rr, 3, r.catCost[j] ? r.catSaved[j] / r.catCost[j] : 0, { f: `IF(B${Rr}=0,0,C${Rr}/B${Rr})`, fmt: 'pct' }); });
  const tr = 22 + COST.length, Tr = tr + 1;
  sum.set(tr, 0, 'Total', { font: 'bold', border: 'sub' });
  sum.set(tr, 1, r.cost, { f: `SUM(B23:B${Tr - 1})`, fmt: 'usdk', font: 'bold', border: 'sub' }); sum.set(tr, 2, r.saved, { f: `SUM(C23:C${Tr - 1})`, fmt: 'usdk', font: 'bold', border: 'sub' });
  sum.set(tr, 3, r.pct, { f: `IF(B${Tr}=0,0,C${Tr}/B${Tr})`, fmt: 'pct', font: 'bold', border: 'sub' });
  sum.set(tr + 1, 0, 'Check: category totals tie to the key outputs', { font: 'sub' }); sum.set(tr + 1, 1, 'OK', { f: `IF(AND(ABS(B${Tr}-B6)<1,ABS(C${Tr}-B7)<1),"OK","ERROR")`, font: 'ok', align: 'right' });
  ['(1) Avoided spend only. Vorixs licensing is not included.', '(2) Extra migration cost from putting it off by the delay years on Inputs (without Vorixs).', '(3) Breach probability x cost of a breach x assumed risk reduction; needs independent evidence.', '(4) New revenue for a commercial partner; not a cost saving.', 'Each saving is an estimate to be confirmed in a technical evaluation on the client\u2019s systems.', 'Sources: BCG (Oct 2025; Dec 2026); IBM Cost of a Data Breach 2025; AWS, Microsoft and Aembit list prices (Dec 2026).']
    .forEach((t, i) => sum.set(tr + 3 + i, 0, t, { font: 'note' }));

  // Cover
  cover.set(1, 1, 'Vorixs', { font: 'brand' }); cover.set(2, 1, 'Economic Assessment Model', { font: 'title' });
  cover.set(3, 1, name, { font: 'bold' }); cover.set(4, 1, `${P.label} | ${scen} case | ${as.years}-year horizon`, { font: 'sub' });
  cover.set(5, 1, `Prepared ${today()} | Analysis ${analysisId()} | Confidential`, { font: 'sub' });
  hdr(cover, 8, ['', 'Tab', 'Description']);
  [['Summary', 'Cost without Vorixs, savings with Vorixs, savings by category'], ['Inputs', 'Every assumption with its source; client type, scenario and horizon selectors'], ['Model', 'Five-year build: cost without Vorixs, savings, cost with Vorixs, delayed migration']]
    .forEach(([a, b], i) => { cover.set(8 + i, 1, a, { font: 'bold' }); cover.set(8 + i, 2, b, {}); });
  hdr(cover, 13, ['', 'Format', 'Meaning']);
  cover.set(13, 1, '1,000', { font: 'input' }); cover.set(13, 2, 'Input', {});
  cover.set(14, 1, '1,000', { font: 'base' }); cover.set(14, 2, 'Formula', {});
  cover.set(15, 1, '1,000', { font: 'link' }); cover.set(15, 2, 'Link to another tab', {});
  cover.set(16, 1, '1,000', { fill: 'key', font: 'input' }); cover.set(16, 2, 'Key driver or override', {});
  cover.set(18, 1, 'Estimates for discussion. Savings exclude Vorixs licensing, breach risk and partner revenue.', { font: 'note' });
  return B.build();
}

// Upload: read an edited Excel model back into the page
async function asUpload(file) {
  let wbk; try { wbk = await XL.read(await file.arrayBuffer()); } catch (err) { console.error(err); toast('That file could not be read. Upload a Vorixs Excel model (.xlsx).'); return; }
  const inp = wbk.sheets[XI], N = wbk.names;
  if (!inp || !N.Scenario || !N.Adopting_Companies || !Object.values(AS_XL_NAMES).every(k => N[k])) { toast('This is not a Vorixs economic model. Download one with Download Excel model first.'); return; }
  const cell = n => (wbk.sheets[N[n].sheet] || {})[N[n].ref], num = x => typeof x === 'number' && isFinite(x) ? x : null;
  const prof = Object.entries(AS_PROFILES).find(([, p]) => p.label === cell('Profile'));
  const scen = ['Conservative', 'Base', 'Upside'].indexOf(cell('Scenario')), ci = scen < 0 ? 1 : scen;
  const as = asDefaults(prof ? prof[0] : 'enterprise', ['conservative', 'base', 'upside'][ci]);
  as.customer = String(inp.C5 ?? '').slice(0, 120); if (/^Illustrative /.test(as.customer)) as.customer = '';
  const yrs = +cell('Horizon'); as.years = [1, 3, 5].includes(yrs) ? yrs : 5;
  let custom = false;
  [['portfolio', 'Portfolio_Companies'], ['adopting', 'Adopting_Companies']].forEach(([k, nm]) => { const x = num(cell(nm)); if (x !== null) { as.v[k] = Math.min(2000, Math.max(1, Math.round(x))); if (as.v[k] !== asDefaults(as.profile).v[k]) as.src[k] = 'client'; } });
  if (as.v.adopting > as.v.portfolio) as.v.adopting = as.v.portfolio;
  Object.entries(AS_XL_NAMES).forEach(([k, nm]) => {
    const f = AS_FIELDS[k], row = N[nm].row, sc = f[5] === '%' ? 100 : 1;
    const over = num(inp['F' + row]), caseVal = AS_CASE[k] ? num(inp[['C', 'D', 'E'][ci] + row]) : null;
    let x = over !== null ? over : caseVal !== null ? caseVal : num(inp['G' + row]); if (x === null) return;
    x = Math.min(f[3], Math.max(f[2], x * sc)); x = Math.round(x * 1e6) / 1e6;
    const base = AS_CASE[k] ? AS_CASE[k][ci] : as.v[k];
    if (Math.abs(x - base) > 1e-9) { as.src[k] = 'client'; if (AS_CASE[k]) custom = true; if (k === 'loss') as.lossRef = 'custom'; }
    as.v[k] = x;
  });
  if (custom) as.scenario = 'custom';
  S.as = as; renderMain(); window.scrollTo(0, 0); toast(`Loaded ${file.name}`);
}

/* ---------- Start ---------- */
function start(saved) {
  let st = saved && saved.as ? saved : null;
  if (!st) { try { st = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) { st = null; } }
  if (st && st.v === 1 && st.as && AS_PROFILES[st.as.profile]) S = Object.assign({ v: 1, as: null, curId: '', curVer: '' }, st);
  try { renderMain(); } catch (err) { console.error(err); S = { v: 1, as: null }; try { localStorage.removeItem(KEY); } catch (_) { } renderMain(); }
  (async () => { try { DL = await window.claude?.use?.('downloads'); } catch (_) { DL = null; } })();
  connectTeam();
}
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}
