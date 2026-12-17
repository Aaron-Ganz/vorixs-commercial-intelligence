/* ---------- Customer view: internal preview and customer "About" ---------- */
/*@internal*/
// The preview loads the real customer build (bundled under customer/) and hands it this scenario.
// Only customer-safe state is passed: no deal terms, pricing settings, approvals or internal notes.
function customerPayload() {
  const pf = clone(S.pf); delete pf.approval; delete pf.note; pf.sponsor = '';
  const P0 = D.portfolios.find(x => x.id === pf.id); if (P0 && (!pf.label || pf.label === P0.label)) pf.label = P0.neutral;   // never a sponsor name
  pf.unlocked = false; delete pf.proposal;
  const ent = clone(S.ent); delete ent.proposal; ent.investmentUnlocked = false; delete ent.showEvEarly;
  if (S.ent.showEvEarly) ent.budgetConfirmed = true;   // the deal team chose to show EV early
  if (S.pf.showEvEarly) pf.budgetConfirmed = true; delete pf.showEvEarly;
  const inf = clone(S.inf); inf.unlocked = false; const ch = clone(S.ch); ch.unlocked = false;
  const C0 = D.channel.find(x => x.id === ch.demo); if (C0 && C0.neutral && (!ch.label || ch.label === C0.label)) ch.label = C0.neutral;
  return { meta: propMeta(), ui: S.ui, as: S.as, simpleN: S.simpleN, v: STATE_V, mode: S.mode, aud: audOf(), view: S.view === 'audit' ? 'overview' : S.view, display: S.display, ent, pf, inf, ch, pres: 0, draft: isDraft() };
}
function openPreview() {
  const old = $('pv'); if (old) old.remove();
  const ov = document.createElement('div'); ov.id = 'pv'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Customer view preview');
  ov.innerHTML = `<div class="pv-bar"><div><b>Customer view</b><span>Exactly what the customer sees for this scenario. Pricing settings, approvals, commissions and internal notes are not loaded here.${isDraft() ? ' Pricing is pending approval, so the customer view is marked DRAFT.' : ''}</span></div><button class="btn" id="pv-x">Close</button></div><iframe src="customer/index.html#preview" title="Customer view"></iframe>`;
  document.body.appendChild(ov);
  const fr = ov.querySelector('iframe'), send = () => { try { fr.contentWindow.postMessage({ type: 'vx-preview', state: customerPayload() }, '*'); } catch (_) { } };
  fr.addEventListener('load', () => { send(); setTimeout(send, 400); });
  $('pv-x').onclick = () => ov.remove(); $('pv-x').focus();
  audit('Customer view previewed', scenarioName());
}
/*@/internal*/
/*@customer*/
const FRAMED = location.hash === '#preview';
let SHOWN_DRAFT = false;
if (FRAMED) window.addEventListener('message', e => {
  if (e.source !== window.parent || !e.data || e.data.type !== 'vx-preview') return;
  const st = e.data.state; if (!st || !st.ent) return;
  if (!st.inf) st.inf = newInf('demo-campus'); if (!st.ch) st.ch = newCh('demo-msp');
  SHOWN_DRAFT = !!st.draft; delete st.draft;
  if (sane(st)) { S = Object.assign(S, st); safeRender(); }
});
/*@/customer*/
function aboutDlg() {
  dlg(`<h3>About this analysis</h3>
  <p>This is Vorixs’s economic model of what embedding post-quantum and agentic cryptography is worth to ${esc(scenarioName())}. Choose the audience that fits (SMB, Enterprise, PE company, PE sponsor, Infrastructure or Channel); every figure updates as you change an assumption.</p>
  <ul class="note" style="padding-left:18px">
    <li><b>Modeled, not measured.</b> Values marked Illustrative are template defaults. A 30-day technical evaluation replaces them with measured or customer-confirmed values.</li>
    <li><b>Savings are avoided incremental spend</b> versus the security architecture you would otherwise build, not cuts to today’s budget. One-time savings and risk reduction are kept separate.</li>
    <li><b>The investment is Vorixs’s proposal.</b> You can adjust it to test scenarios; outputs are then marked as not a Vorixs proposal.</li>
    <li><b>Your data stays with you.</b> Figures are calculated in your browser; the calculator does not send your inputs to Vorixs.</li>
    <li><b>Present</b> opens a proposal you can walk through, print or download.</li>
  </ul>
  <p class="note">Analysis ${esc(analysisId())} · Assumptions library ${esc(L.version)}</p><div class="acts"><button class="btn pri" data-act="dlg-x">Close</button></div>`);
}
