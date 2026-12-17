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
