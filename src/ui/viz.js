/* Formatting + SVG/HTML charts in the Vorixs palette. No dependencies. */
(function (root) {
  const esc = s => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n = x => (x === null || x === undefined || x === '' || isNaN(Number(x))) ? null : Number(x);
  function money(x, o = {}) {
    x = n(x); if (x === null || !isFinite(x)) return '—';
    const neg = x < 0, a = Math.abs(x);
    let s;
    if (o.full) s = '$' + a.toLocaleString('en-US', { maximumFractionDigits: a < 100 ? 2 : 0 });
    else if (a >= 1e9) s = '$' + (a / 1e9).toFixed(a >= 1e10 ? 1 : 2) + 'B';
    else if (a >= 1e6) s = '$' + (a / 1e6).toFixed(a >= 1e8 ? 0 : a >= 1e7 ? 1 : 2) + 'M';
    else if (a >= 1e4) s = '$' + Math.round(a / 1e3) + 'K';
    else s = '$' + a.toLocaleString('en-US', { maximumFractionDigits: a < 100 ? 2 : 0 });
    return neg ? '(' + s + ')' : s;
  }
  const pct = (x, d = 0) => n(x) === null ? '—' : (Number(x) * 100).toFixed(d) + '%';
  const int = x => n(x) === null ? '—' : Math.round(x).toLocaleString('en-US');
  const bps = x => n(x) === null ? '—' : (Math.round(x * 10) / 10).toLocaleString('en-US') + ' bp';
  function parseMoney(v) {
    if (typeof v === 'number') return v;
    let s = String(v).trim().replace(/[$,\s]/g, '').toUpperCase();
    if (!s) return null;
    const neg = /^\(.*\)$/.test(s) || s.startsWith('-'); s = s.replace(/[()\-]/g, '');
    let m = 1; if (s.endsWith('B')) { m = 1e9; s = s.slice(0, -1); } else if (s.endsWith('M') || s.endsWith('MM')) { m = 1e6; s = s.replace(/M+$/, ''); } else if (s.endsWith('K')) { m = 1e3; s = s.slice(0, -1); }
    const x = parseFloat(s); return isNaN(x) ? null : (neg ? -1 : 1) * x * m;
  }

  const COL = { cobalt: '#2338B5', royal: '#202E94', midnight: '#171C59', interactive: '#344BD0', light: '#B8CEF5', gray: '#94A3B8', grid: '#DCE4EF', ink: '#101B30', ink2: '#586378', burgundy: '#853447' };

  // Line chart: {labels:[], series:[{name,values,color,dash,width}], fmt}
  function line(el, cfg) {
    const draw = () => {
      const W = Math.max(240, el.clientWidth || 600), narrow = W < 460, H = cfg.height || (narrow ? 240 : 300), P = { l: narrow ? 52 : 64, r: narrow ? 10 : 16, t: 18, b: 34 };
      const all = cfg.series.flatMap(s => s.values).filter(v => v !== null && isFinite(v));
      const tk = ticks(Math.min(0, ...all), Math.max(1, ...all)), max = tk.hi, min = tk.lo;
      const x = i => P.l + (W - P.l - P.r) * (cfg.labels.length === 1 ? 0.5 : i / (cfg.labels.length - 1));
      const y = v => P.t + (H - P.t - P.b) * (1 - (v - min) / (max - min || 1));
      let g = '';
      tk.out.forEach(v => { g += `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 0 ? '#94A3B8' : COL.grid}"/><text x="${P.l - 8}" y="${y(v) + 4}" text-anchor="end" class="ax">${esc(money(v))}</text>`; });
      cfg.labels.forEach((l, i) => g += `<text x="${x(i)}" y="${H - 10}" text-anchor="${i === 0 ? 'start' : i === cfg.labels.length - 1 ? 'end' : 'middle'}" class="ax">${esc(narrow ? String(l).replace('Year ', 'Y') : l)}</text>`);
      cfg.series.forEach(s => {
        const pts = s.values.map((v, i) => v === null || !isFinite(v) ? null : [x(i), y(v)]).filter(Boolean);
        g += `<polyline fill="none" stroke="${s.color}" stroke-width="${s.width || 2.25}" ${s.dash ? `stroke-dasharray="${s.dash === true ? '6 4' : s.dash}"` : ''} points="${pts.map(p => p.join(',')).join(' ')}"/>`;
        pts.forEach(p => g += s.marker === 'square' ? `<rect x="${p[0] - 3}" y="${p[1] - 3}" width="6" height="6" fill="#fff" stroke="${s.color}" stroke-width="2"/>` : `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="#fff" stroke="${s.color}" stroke-width="2"/>`);
        const last = pts[pts.length - 1];
        if (last && s.endLabel !== false) g += `<text x="${Math.min(last[0], W - P.r)}" y="${last[1] - 9}" text-anchor="end" class="lbl" fill="${s.color}">${esc(money(s.values[s.values.length - 1]))}</text>`;
      });
      el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(cfg.aria || 'Line chart')}">${g}</svg>` + legend(cfg.series);
    };
    observe(el, draw);
  }

  // Stacked columns by period with an optional overlay line: cfg {labels, stacks:[{name,color,values}], line:{name,color,values}}
  function cols(el, cfg) {
    const draw = () => {
      const W = Math.max(240, el.clientWidth || 600), narrow = W < 460, H = cfg.height || (narrow ? 240 : 290), P = { l: narrow ? 52 : 64, r: narrow ? 8 : 14, t: 18, b: 34 };
      const n = cfg.labels.length, tot = cfg.labels.map((_, i) => cfg.stacks.reduce((a, s) => a + Math.max(0, s.values[i] || 0), 0));
      const all = tot.concat(cfg.line ? cfg.line.values : []);
      const tk = ticks(0, Math.max(1, ...all)), max = tk.hi;
      const bw = (W - P.l - P.r) / n, x = i => P.l + bw * i + bw * 0.18, w = bw * 0.64, y = v => P.t + (H - P.t - P.b) * (1 - v / (max || 1));
      let g = '';
      tk.out.forEach(v => { g += `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 0 ? '#94A3B8' : COL.grid}"/><text x="${P.l - 8}" y="${y(v) + 4}" text-anchor="end" class="ax">${esc(money(v))}</text>`; });
      cfg.labels.forEach((l, i) => {
        let base = 0;
        cfg.stacks.forEach(s => { const v = Math.max(0, s.values[i] || 0); if (v > 0) g += `<rect x="${x(i)}" y="${y(base + v)}" width="${w}" height="${Math.max(0, y(base) - y(base + v))}" fill="${s.color}"><title>${esc(s.name + ' · ' + l + ': ' + money(v))}</title></rect>`; base += v; });
        if (!narrow || n <= 5) g += `<text x="${x(i) + w / 2}" y="${y(tot[i]) - 6}" text-anchor="middle" class="lbl" fill="${COL.ink}">${esc(money(tot[i]))}</text>`;
        g += `<text x="${x(i) + w / 2}" y="${H - 10}" text-anchor="middle" class="ax">${esc(narrow ? String(l).replace('Year ', 'Y') : l)}</text>`;
      });
      if (cfg.line) {
        const pts = cfg.line.values.map((v, i) => [x(i) + w / 2, y(Math.max(0, v || 0))]);
        g += `<polyline fill="none" stroke="${cfg.line.color}" stroke-width="3" stroke-dasharray="7 4" points="${pts.map(p => p.join(',')).join(' ')}"/>` + pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="#fff" stroke="${cfg.line.color}" stroke-width="2.5"/>`).join('');
      }
      el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(cfg.aria || 'Stacked columns')}">${g}</svg>` + legend(cfg.stacks.concat(cfg.line ? [Object.assign({ dash: true }, cfg.line)] : []));
    };
    observe(el, draw);
  }

  // Waterfall: items [{label, value, kind:'pos'|'neg'|'total'}]
  function waterfall(el, items, cfg = {}) {
    const draw = () => {
      const W = Math.max(240, el.clientWidth || 600), narrow = W < 520, H = cfg.height || 280, P = { l: narrow ? 50 : 64, r: 8, t: 22, b: 54 };
      let run = 0; const bars = items.map(it => {
        let a, b; if (it.kind === 'total') { a = 0; b = it.value; run = it.value; } else { a = run; b = run + it.value; run = b; }
        return Object.assign({}, it, { a, b });
      });
      const vals = bars.flatMap(b => [b.a, b.b]);
      const tk = ticks(Math.min(0, ...vals), Math.max(1, ...vals)), max = tk.hi, min = tk.lo;
      const y = v => P.t + (H - P.t - P.b) * (1 - (v - min) / (max - min || 1));
      const bw = (W - P.l - P.r) / bars.length;
      let g = '';
      tk.out.forEach(v => { g += `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 0 ? '#94A3B8' : COL.grid}"/><text x="${P.l - 8}" y="${y(v) + 4}" text-anchor="end" class="ax">${esc(money(v))}</text>`; });
      bars.forEach((b, i) => {
        const x0 = P.l + i * bw + bw * 0.16, w = bw * 0.68, top = y(Math.max(b.a, b.b)), h = Math.max(1, Math.abs(y(b.a) - y(b.b)));
        const fill = b.kind === 'total' ? (b.value < 0 ? COL.burgundy : COL.midnight) : b.value < 0 ? COL.burgundy : COL.cobalt;
        g += `<rect x="${x0}" y="${top}" width="${w}" height="${h}" fill="${fill}"/>`;
        g += `<text x="${x0 + w / 2}" y="${top - 6}" text-anchor="middle" class="lbl"${narrow ? ' style="font-size:10px"' : ''}>${esc(money(b.value))}</text>`;
        const words = String(narrow && b.short ? b.short : b.label).split(' '); const mid = Math.ceil(words.length / 2);
        g += `<text x="${x0 + w / 2}" y="${H - 34}" text-anchor="middle" class="ax">${esc(words.slice(0, mid).join(' '))}</text><text x="${x0 + w / 2}" y="${H - 20}" text-anchor="middle" class="ax">${esc(words.slice(mid).join(' '))}</text>`;
        if (i < bars.length - 1 && bars[i + 1].kind !== 'total') g += `<line x1="${x0 + w}" x2="${x0 + bw}" y1="${y(b.b)}" y2="${y(b.b)}" stroke="${COL.gray}" stroke-dasharray="2 2"/>`;
      });
      el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(cfg.aria || 'Waterfall chart')}">${g}</svg>`;
    };
    observe(el, draw);
  }

  // Horizontal bar rows (HTML): rows [{label, value, color, note}]
  function hbars(rows, o = {}) {
    const max = Math.max(1, ...rows.map(r => Math.abs(r.value || 0))); const div = rows.some(r => r.value < 0);
    const bar = r => { const w = Math.abs(r.value || 0) / max * (div ? 50 : 100); const c = r.value < 0 ? COL.burgundy : (r.color || COL.cobalt); return div ? `<i style="position:absolute;top:0;bottom:0;${r.value < 0 ? `right:50%` : `left:50%`};width:${w.toFixed(2)}%;background:${c}"></i><b style="position:absolute;left:50%;top:-3px;bottom:-3px;width:1px;background:#94A3B8"></b>` : `<i style="width:${w.toFixed(2)}%;background:${c}"></i>`; };
    return `<div class="hb">${rows.map(r => `<div class="hb-r"><div class="hb-l">${esc(r.label)}${r.note ? `<span>${esc(r.note)}</span>` : ''}</div><div class="hb-t"${div ? ' style="position:relative"' : ''}>${bar(r)}</div><div class="hb-v${r.value < 0 ? ' neg' : ''}">${esc(o.fmt ? o.fmt(r.value) : money(r.value))}</div></div>`).join('')}</div>`;
  }

  // Stacked horizontal (allocation / three-path): segs [{label, value, color}]
  function stack(segs, total) {
    const t = total || segs.reduce((s, x) => s + Math.max(0, x.value), 0) || 1;
    return `<div class="stk">${segs.map(s => `<i title="${esc(s.label + ': ' + money(s.value))}" style="width:${(Math.max(0, s.value) / t * 100).toFixed(2)}%;background:${s.color}"></i>`).join('')}</div>`;
  }

  // Tornado: rows [{label, lo, hi, base}]
  function tornado(rows) {
    const ext = Math.max(1, ...rows.flatMap(r => [Math.abs(r.lo - r.base), Math.abs(r.hi - r.base)]));
    return `<div class="tor">${rows.map(r => {
      const l = Math.min(r.lo, r.hi) - r.base, h = Math.max(r.lo, r.hi) - r.base;
      const left = 50 + (l / ext) * 50, width = ((h - l) / ext) * 50;
      return `<div class="tor-r"><div class="tor-l">${esc(r.label)}</div><div class="tor-t"><b></b><i style="left:${left.toFixed(2)}%;width:${Math.max(0.5, width).toFixed(2)}%"></i></div><div class="tor-v">${esc(money(Math.min(r.lo, r.hi)))} to ${esc(money(Math.max(r.lo, r.hi)))}</div></div>`;
    }).join('')}</div>`;
  }

  function ticks(min, max, n = 4) {
    const span = (max - min) || Math.abs(max) || 1; const raw = span / n; const p = Math.pow(10, Math.floor(Math.log10(raw))); const m = raw / p;
    const step = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
    const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step; const out = []; for (let v = lo; v <= hi + step / 2; v += step) out.push(Math.abs(v) < step / 1e6 ? 0 : v); return { lo, hi, out };
  }
  function legend(series) { return `<div class="lg">${series.map(s => `<span><i style="background:${s.color}${s.dash ? ';opacity:.6' : ''}"></i>${esc(s.name)}</span>`).join('')}</div>`; }
  function niceMax(v) { const p = Math.pow(10, Math.floor(Math.log10(v))); const m = v / p; const st = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]; return st.find(x => m <= x) * p; }
  const observers = new WeakMap();
  function observe(el, draw) {
    const old = observers.get(el); if (old) old.disconnect();
    draw();
    if (typeof ResizeObserver !== 'undefined') { let w = el.clientWidth; const ro = new ResizeObserver(() => { if (Math.abs(el.clientWidth - w) > 4) { w = el.clientWidth; draw(); } }); ro.observe(el); observers.set(el, ro); }
  }

  root.VXViz = { esc, money, pct, int, bps, parseMoney, line, cols, waterfall, hbars, stack, tornado, COL };
})(this);
