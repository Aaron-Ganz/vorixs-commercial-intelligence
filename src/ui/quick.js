/* ---------- Quick price: the landing page (decided 16 Dec 2026) ----------
   One screen for sales. Pick the client profile, answer one or two questions, read three numbers.
   Every answer writes into the same model that the Simple view and Full analysis use, so the detail
   always matches. On the public site the detail views stay out of sight unless opened from a private link. */
const QPROF = [['smb', 'Growth company'], ['enterprise', 'Enterprise'], ['pe_company', 'PE-backed company'], ['pe_sponsor', 'PE firm'], ['infrastructure', 'Data center'], ['channel', 'Partner or MSP']];
/*@customer*/
// Hidden, not secured: the public build carries no internal data, so a private link (#detail) is enough to keep the detail out of view.
function detailOk() {
  if (FRAMED) return true;
  try { if (/(^|[#&])detail\b/.test(location.hash)) sessionStorage.setItem('vx-detail', '1'); return sessionStorage.getItem('vx-detail') === '1'; } catch (_) { return /(^|[#&])detail\b/.test(location.hash); }
}
window.addEventListener('hashchange', () => { if (detailOk()) safeRender(); });
/*@/customer*/
/*@internal*/function detailOk() { return true; }/*@/internal*/

function quickCompanies(n) {
  const cs = S.pf.cohorts.filter(c => c.participating !== false), tot = cs.reduce((a, c) => a + C.num(c.count), 0);
  n = Math.max(1, Math.round(C.num(n))); if (!cs.length) return;
  if (!tot) { cs[0].count = n; return; }
  const raw = cs.map(c => C.num(c.count) * n / tot), fl = raw.map(Math.floor); let left = n - fl.reduce((a, b) => a + b, 0);
  raw.map((r, i) => [r - fl[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { fl[i]++; left--; } });
  cs.forEach((c, i) => { c.count = fl[i]; });
}

// The three numbers and the one line under them, shared by the page and the one-pager
function quickLines() {
  const sm = simpleModel(), por = porOf(), N = sm.N, b = IBM_US();
  if (sm.pe) {
    const n = int(sm.pe.companies);
    return {
      lines: [[`Doing nothing, all ${n} companies, ${N} years`, money(sm.altN)], ['One breach at one company', money(b.value)], [`Vorixs for all ${n} companies, a year`, por ? 'Ask us for pricing' : money(sm.pe.feeAll), 'pos']],
      note: (!por && sm.pe.feeAll < b.value ? `Protecting all ${n} companies costs less than one breach. ` : '') + `One post-quantum migration averages ${money(sm.pe.migAvg)} per company.`
    };
  }
  if (sm.infra) return { lines: [[`Savings and new revenue, ${N} years`, money(sm.altN)], [`Vorixs, ${N} years`, money(sm.feeN)], ['Left to you', money(sm.altN - sm.feeN), 'pos']], note: 'Waiting leaves this on the table every year.' };
  if (sm.channel) {
    const arr = R.rows.slice(0, N).reduce((a, r) => a + C.num(r.arr), 0);
    return { lines: [[`Customers pay the partner, ${N} years`, money(arr)], [`Vorixs share, ${N} years`, money(sm.feeN)], ['Partner keeps after delivery', money(sm.altN), 'pos']], note: 'Every year without Vorixs in the bundle is revenue the partner does not earn.' };
  }
  const mig = sm.rows.find(r => r.id === 'migration'), wait = mig ? mig.base * mig.delay : 0;
  const lines = por
    ? [[`Doing nothing, ${N} years`, money(sm.altN)], ['One breach', money(b.value)], ['Vorixs', 'Ask us for pricing', 'pos']]
    : [[`Doing nothing, ${N} years`, money(sm.altN)], ['With Vorixs', money(sm.vxN)], ['You keep', money(sm.saveN), 'pos']];
  return { lines, note: (wait > 0 ? `Every year you wait adds about ${money(wait)} to the migration. ` : '') + (por ? '' : `One breach costs ${money(b.value)}.`) };
}

function quickQuestions() {
  if (S.mode === 'enterprise') {
    const opts = Object.entries(L.archetypes).filter(([, x]) => !x.custom || INTERNAL).map(([k, x]) => [k, x.label]);
    return fld('Type of company', 'ent.archetype', { t: 'sel', re: 1, opts }) + fld('AI agents they run today', 'ent.agents.current', { t: 'int' }) + fld('Client name', 'ent.customer.name', { t: 'text', ph: 'Optional' });
  }
  if (S.mode === 'pe') { S.quick = { companies: R.totals.companies }; return fld('Portfolio companies', 'quick.companies', { t: 'int', re: 1 }) + fld('Firm name', 'pf.label', { t: 'text', ph: 'Optional' }); }
  if (S.mode === 'infra') return fld('IT load (MW)', 'inf.s.itLoadMW', { t: 'num' }) + fld('Operator name', 'inf.customer.name', { t: 'text', ph: 'Optional' });
  return fld('Customers they could sell to', 'ch.c.addressable', { t: 'int' }) + fld('Partner name', 'ch.customer.name', { t: 'text', ph: 'Optional' });
}

VIEWS.quick = {
  left() {
    const a = audOf();
    return `<section class="pan qp-in"><h1 class="qp-h">What waiting costs</h1><p class="note" style="margin:6px 0 16px">Pick the client, answer two questions, read the numbers.</p>
      <div class="qp-prof" role="group" aria-label="Client profile">${QPROF.map(([k, l]) => `<button data-act="quick-prof" data-v="${k}" aria-pressed="${a === k}">${esc(l)}</button>`).join('')}</div>${quickQuestions()}</section>`;
  },
  right() {
    const q = quickLines();
    return `<section class="pan qp-out">${isDraft() ? '<p class="qp-draft">Draft · pricing pending internal approval</p>' : ''}
      ${q.lines.map(([l, v, c]) => `<div class="qp-row${c ? ' ' + c : ''}"><span>${esc(l)}</span><b>${esc(v)}</b></div>`).join('')}
      ${q.note ? `<p class="qp-note">${esc(q.note)}</p>` : ''}
      <div class="qp-acts"><button class="btn pri" data-act="quick-one">Send one-pager</button>${detailOk() ? '<button class="btn" data-act="ui" data-v="simple">See the detail</button>' : ''}</div>
      <p class="note" style="margin:10px 0 0">Modeled from Vorixs templates; illustrative until the client confirms their own figures.</p></section>`;
  }
};

function quickOnePager() {
  const q = quickLines(), m = propMeta(), who = scenarioName(), date = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Vorixs · ${esc(who)}</title>
<style>body{margin:0;background:#F5F6FA;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;color:#101B30}
.pg{max-width:720px;margin:0 auto;background:#fff;min-height:100vh}.top{background:#2338B5;color:#fff;padding:22px 36px;display:flex;justify-content:space-between;align-items:center}
.top b{letter-spacing:.32em;font-size:18px}.top span{font-size:13px;opacity:.85}.in{padding:34px 36px 28px}.k{font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:#2338B5;font-weight:600;margin:0 0 8px}
h1{font:600 30px/1.15 Georgia,serif;margin:0 0 26px}.r{display:flex;justify-content:space-between;align-items:baseline;gap:16px;padding:16px 0;border-bottom:1px solid #DCE4EF;font-size:17px}
.r b{font-size:30px;font-weight:600;white-space:nowrap}.r.pos,.r.pos b{color:#2338B5}.n{background:#FFF6E0;color:#6B4A00;padding:12px 14px;font-size:15px;margin:22px 0 0}
.d{color:#853447;font-weight:600;font-size:13px;letter-spacing:.08em;text-transform:uppercase;margin:0 0 14px}.f{padding:18px 36px;border-top:1px solid #DCE4EF;font-size:12px;color:#586378;line-height:1.5}
@media print{body{background:#fff}.pg{min-height:0}}@media(max-width:520px){.top,.in,.f{padding-left:20px;padding-right:20px}.r b{font-size:24px}}</style></head>
<body><main class="pg"><div class="top"><b>VORIXS</b><span>${esc(date)}</span></div><div class="in">
${isDraft() ? '<p class="d">Draft · pricing pending internal approval</p>' : ''}<p class="k">The cost of waiting · ${esc(AUD[audOf()].name)}</p><h1>${esc(who)}</h1>
${q.lines.map(([l, v, c]) => `<div class="r${c ? ' ' + c : ''}"><span>${esc(l)}</span><b>${esc(v)}</b></div>`).join('')}
${q.note ? `<p class="n">${esc(q.note)}</p>` : ''}</div>
<div class="f">${m.contact ? 'Your Vorixs contact: ' + esc(m.contact) + '<br>' : ''}Modeled economics from Vorixs templates over ${simpleN()} years; illustrative until confirmed with your own figures. One breach: ${esc(IBM_US().label || 'IBM Cost of a Data Breach 2025, US average')}. Analysis ${esc(analysisId())}.</div></main></body></html>`;
}
