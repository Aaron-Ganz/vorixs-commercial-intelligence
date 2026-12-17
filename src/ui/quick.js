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
  const q = quickLines(), m = propMeta(), who = scenarioName(), N = simpleN(), [a, , c] = q.lines;
  const body = sheetBand('The cost of waiting', who, `${AUD[audOf()].name} · ${N}-year view${isDraft() ? ' · Draft, pricing pending internal approval' : ''}`, [[a[0], a[1], 'What waiting costs on the current path'], [c[0], c[1], q.lines[1][0] + ': ' + q.lines[1][1]]]) +
    `<div class="grid" style="grid-template-columns:1fr"><div><h2>At a glance</h2><table><tbody>${q.lines.map(([l, v, k]) => `<tr${k ? ' class="n"' : ''}><td>${esc(l)}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table></div></div>
${q.note ? `<p class="sep">${esc(q.note)}</p>` : ''}
<div class="grid"><div><h2>Why act now</h2><div class="thr"><div><b>Quantum decryption</b><span>Migration runs 2.5–5% of a year’s IT spend (BCG), with critical systems due by 2030.</span></div>
<div><b>Rogue AI agents</b><span>Identity and authorization are priced per agent, so costs climb with every agent added.</span></div></div></div>
<div><h2>&nbsp;</h2><div class="thr"><div><b>Data breaches</b><span>One breach averages ${esc(money(IBM_US().value))} (IBM 2025, US average).</span></div><div><b>Every year counts</b><span>Each year of waiting adds to the migration and to the agents that need protecting.</span></div></div></div></div>
${sheetVal()}${sheetFoot(m, 'Vorixs templates over ' + N + ' years; BCG (Oct 2025; Dec 2026); IBM Cost of a Data Breach 2025')}`;
  return sheetDoc('Vorixs · ' + who, body);
}
