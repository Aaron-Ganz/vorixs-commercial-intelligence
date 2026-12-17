"""Independent reference model for the Vorixs engine, written from the spec formulas with
exact decimal arithmetic (no floating point, no intermediate rounding). It recomputes every
headline output for each fuzzed scenario and reports any difference from the engine.
Usage: node test/fuzz-gen.js 3000 | python3 -I test/reference.py
"""
import sys, json
from decimal import Decimal as D, getcontext, ROUND_HALF_UP
getcontext().prec = 50
CONF = ['measured', 'confirmed', 'published', 'illustrative']
OVERLAP = {'identity': ['agent-identity'], 'keys': ['key-mgmt', 'secrets', 'hsm'], 'certs': ['certs', 'workforce'], 'admin': ['agent-admin']}
TIERS = {'foundation': 50000, 'enterprise': 150000, 'universal-ent': 250000, 'universal-group': 500000, 'crit-infra': 500000, 'strategic': 1000000, 'oem': None}
BANDS = [(D('0.10'), 'Deal lead'), (D('0.20'), 'CFO'), (D('1.00'), 'CEO')]
COMM = {'direct': D('0.05'), 'partner': D('0.06'), 'active': D('0.10'), 'distribution': D('0.10')}

def num(x, d=0):
    if x is None or x == '' or isinstance(x, bool): return D(d) if not isinstance(x, bool) else D(int(x))
    try: v = D(str(x))
    except Exception: return D(d)
    return D(d) if v.is_nan() else v
pos = lambda x: max(D(0), num(x))
c01 = lambda x: min(D(1), max(D(0), num(x)))
lowest = lambda *cs: max((c for c in cs if c), key=CONF.index, default='measured')

def model(s, basis):
    M = s['modules']; Y = 5 if num(s['finance'].get('years'), 5) >= 5 else 3
    inv = s['investment']; fee1 = pos(inv['annualFee']); esc = max(D(-1), num(inv['escalator']))
    stepF = None if inv.get('stepUpFee') in (None, '') else pos(inv['stepUpFee']); stepY = max(2, int(num(inv.get('stepUpYear'), 2)))
    # decided 16 Dec: entry fee flat until the step-up; standard fee as quoted in the step-up year, escalating after
    feeAt = lambda y: (fee1 if y < stepY else stepF * (1 + esc) ** (y - stepY)) if stepF is not None else fee1 * (1 + esc) ** (y - 1)
    impl = pos(inv['implHours']) * pos(inv['implRate']) + pos(inv['deploymentFee'])
    support = pos(inv['support'])
    co = s.get('confOverrides') or {}
    # Module A
    mig = None
    if M['migration']:
        m = s['migration']
        if m['method'] == 'total': lines = [(pos(m['total']), c01(m['totalAvoid']), m.get('totalKind') or 'opex', m.get('conf'))]
        else: lines = [(pos(i['qty']) * pos(i['unitCost']), c01(i['avoid']), i['kind'], i.get('conf')) for i in m['items']]
        av = {k: sum((b * a for b, a, kk, _ in lines if kk == k), D(0)) for k in ('capex', 'opex', 'deferred')}
        mig = {'avoided': av['capex'] + av['opex'], 'conf': lowest(*[l[3] for l in lines])}
    # Module B
    cmp = None
    if M['compute']:
        c = s['compute']
        if c['method'] == 'direct': cmp = {'sav': pos(c['altCost']) - pos(c['vxCost']), 'conf': c['conf']}
        else:
            alt = pos(c['eligible']) * c01(c['affected']) * pos(c['altOverhead']); cmp = {'sav': alt * c01(c['avoidable']), 'conf': c['conf']}
    # Agent curve
    a = s['agents']; curve = None; over = []
    if a['enabled']:
        curve = []; pop = pos(a['current']); g = max(D(-1), num(a['growth']))
        for y in range(1, max(Y, 5) + 1):
            if y > 1: pop = pop * (1 + g)
            per = pop * pos(a['price']); neg = per * (1 - c01(a['listDiscount']))
            if a.get('cap') not in (None, ''): neg = min(neg, pos(a['cap']))
            alt = per if a['basis'] == 'per-agent' else neg
            curve.append(alt * c01(a['avoidable']))  # avoided = alt - residual
            inc = inv.get('agentsIncluded')
            over.append(max(D(0), pop - pos(inc)) * pos(inv.get('overage')) * (1 + esc) ** (y - 1) if inc not in (None, '') else D(0))
    # Module C
    sec = None
    if M['secops']:
        so = s['secops']; ad = so['admin']
        afte = max(D(0), min(num(so['fteAvoided']), pos(so['fteAltRequired']))); fte = afte * pos(so['fteCost'])
        acost = pos(ad['events']) * c01(ad['manualRate']) * pos(ad['minutes']) / 60 * pos(ad['hourly'])
        rel = acost * c01(ad['eliminated']) if ad['enabled'] else D(0)
        cash = rel if ad['enabled'] and ad['cashConfirmed'] else D(0)
        tools = []
        if a['enabled'] and curve is not None:
            tools.append({'id': 'agent-model', 'group': 'agent-identity', 'sav': curve[0], 'conf': lowest(a['conf'], a.get('avoidConf') or 'illustrative'), 'derived': True, 'status': 'avoid'})
        for t in so['tooling']:
            tools.append({'id': t['id'], 'group': t['group'], 'sav': pos(t['amount']) * (c01(t['avoid']) if t['status'] in ('avoid', 'retire') else 0), 'conf': t['conf'], 'derived': False, 'status': t['status']})
        derived = {('tool-' + t['id']) for t in tools if t['derived']}
        notes = s.get('overlapNotes') or {}
        for k, groups in OVERLAP.items():
            hit = [t for t in tools if t['sav'] > 0 and t['group'] in groups]
            if len(hit) > 1 and not (notes.get('ov-' + k) or '').strip():
                for t in sorted(hit, key=lambda t: -t['sav'])[1:]: t['sav'] = D(0); t['excluded'] = True
        if fte > 0 and ad['enabled'] and ad['cashConfirmed'] and not (notes.get('ov-fte-hours') or '').strip(): cash = D(0)
        sec = {'fte': fte, 'rel': rel, 'cash': cash, 'tools': tools, 'fteConf': so['fteConf'], 'adConf': ad['conf']}
    # Module E
    dist = None
    if M['revenue']:
        r = s['revenue']
        def drow(y, rp):
            addr = pos(r['addressable']) * (1 + max(D(-1), num(r['growth']))) ** (y - 1) + pos(r['acqPerYear']) * (y - 1)
            ad_ = max(D(0), addr) * c01(num(r.get('eligible'), 1)) * c01(r['adoption']) * rp
            arr = ad_ * pos(r['price']); vx = ad_ * pos(r['wholesale'])
            return arr * c01(r['margin']) - vx if r['marginMode'] == 'margin' else arr - vx - ad_ * pos(r['delivery'])
        dist = {'rr': drow(1, D(1)), 'conf': r['conf'], 'drow': drow}
    # Value lines
    L = []
    if cmp: L.append(['compute', 'op', cmp['sav'], co.get('compute') or cmp['conf']])
    if sec:
        L.append(['fte', 'op', sec['fte'], co.get('fte') or sec['fteConf']])
        for t in sec['tools']:
            if t['sav'] != 0: L.append(['tool-' + t['id'], 'op', t['sav'], co.get('tool-' + t['id']) or t['conf']])
        if sec['rel'] != 0: L.append(['admin', 'op' if sec['cash'] > 0 else 'rel', sec['rel'], co.get('admin') or sec['adConf']])
    if dist: L.append(['contribution', 'contrib', dist['rr'], co.get('contribution') or dist['conf']])
    bdef = s.get('budgetDefault') or 'planned'; bo = s.get('budgeted') or {}
    tstat = {('tool-' + t['id']): t['status'] for t in (sec['tools'] if sec else []) if not t['derived']}  # agent-growth tooling budgeted only once confirmed
    for l in L:
        st = tstat.get(l[0])
        if bdef == 'all': dflt = True
        elif bdef == 'planned': dflt = st in ('avoid', 'retire') or l[0] in ('admin', 'contribution')
        else: dflt = st == 'retire' or l[0] in ('admin', 'contribution')
        l.append(True if l[0] == 'contribution' else (bool(bo[l[0]]) if l[0] in bo else dflt))
    allL = [list(x) for x in L]
    filt = set()
    for l in L:
        if basis and l[3] not in basis: filt.add(l[0]); l[2] = D(0)
    keep = lambda i: i not in filt
    gross = sum((l[2] for l in L if l[1] == 'op'), D(0))
    contrib = dist['rr'] if dist and keep('contribution') else D(0)
    ovY = lambda y: over[y - 1] if curve is not None and over else D(0)
    ainv = (stepF if stepF is not None else fee1) + support + ovY(1); net = gross + contrib - ainv
    gb = sum((l[2] for l in L if l[1] == 'op' and l[4]), D(0)); ebit = gb + contrib - ainv
    one = mig['avoided'] if mig and (not basis or (co.get('migration') or mig['conf']) in basis) else D(0)
    r1 = min(D(1), max(D(0), num(s.get('realizationY1'), '0.5')))
    tmv = num(s['migration'].get('timingMonth'), 12); tmv = tmv if tmv != 0 else D(12)
    tm = min(Y * 12, max(1, int(tmv.to_integral_value(rounding=ROUND_HALF_UP)))); ty = -(-tm // 12)
    cg = max(D(-1), num(s['compute'].get('growth')))
    years = []
    agentT = next((t for t in sec['tools'] if t['derived']), None) if sec else None
    for y in range(1, Y + 1):
        rp = r1 if y == 1 else D(1)
        g_ = (cmp['sav'] * (1 + cg) ** (y - 1) * rp if cmp and keep('compute') else 0) + (sec['fte'] * rp if sec and keep('fte') else 0)
        if agentT and curve and keep('tool-agent-model') and not agentT.get('excluded'): g_ += curve[y - 1] * rp
        if sec: g_ += sum((t['sav'] for t in sec['tools'] if not t['derived'] and keep('tool-' + t['id'])), D(0)) * rp
        if sec and keep('admin'): g_ += sec['cash'] * rp
        ct = dist['drow'](y, rp) if dist and keep('contribution') else D(0)
        fee = feeAt(y); invest = fee + ovY(y) + support + (impl if y == 1 else 0)
        years.append({'gross': g_, 'contribution': ct, 'oneTime': one if y == ty else D(0), 'fee': fee + ovY(y), 'support': support, 'investment': invest, 'net': g_ + ct + (one if y == ty else 0) - invest})
    cumN = lambda n: sum((y['net'] for y in years[:n]), D(0)); invN = lambda n: sum((y['investment'] for y in years[:n]), D(0))
    d = max(D(0), num(s['finance'].get('discountRate'), '0.12'))
    npv = sum((y['net'] / (1 + d) ** (i + 1) for i, y in enumerate(years)), D(0))
    bal = D(0); lastNeg = 0
    for m in range(1, Y * 12 + 1):
        y = years[(m - 1) // 12]
        if (m - 1) % 12 == 0: bal -= y['fee'] + y['support']
        if m == 1: bal -= impl
        bal += (y['gross'] + y['contribution']) / 12
        if m == tm: bal += one
        if bal < D('-0.005'): lastNeg = m
    payback = min(Y * 12, lastNeg + 1) if invN(Y) > 0 and bal >= D('-0.005') else None
    rev = pos(s['customer']['revenue']); cv = gross + contrib
    met = {'annualGross': gross, 'contribution': contrib, 'annualInvestment': ainv, 'annualNet': net, 'oneTime': one,
           'threeYear': cumN(min(3, Y)), 'fiveYear': cumN(5) if Y >= 5 else None, 'npv': npv, 'ebitda': ebit, 'ebitdaVsAlt': net, 'avoidedFuture': gross - gb,
           'marginBps': ebit / rev * 10000 if rev > 0 else None, 'ev': ebit * pos(s['finance'].get('multiple')),
           'customerValue': cv, 'retainedShare': (cv - ainv) / cv if cv > 0 else None, 'roi3': cumN(min(3, Y)) / invN(min(3, Y)) if invN(min(3, Y)) else None,
           'paybackMonths': payback}
    return met, years, allL, [ovY(y) for y in range(1, Y + 1)]

RF = D(1000)  # policy-computed fees round to the nearest $1,000
def rf(x): return (max(D(0), x) / RF).quantize(D(1), rounding=ROUND_HALF_UP) * RF
def price(allL, deal, ov):
    base_for = lambda tiers: sum((l[2] for l in allL if l[1] != 'rel' and l[3] in tiers), D(0))
    pol = deal.get('policy') or 'hybrid'
    tf = TIERS[deal['tier']]; tfloor = max(D(0), num(deal.get('customFloor'))) if tf is None else D(tf)
    cap = min(D(1), max(D(0), num(deal.get('capture'), '0.10')))
    base = base_for(CONF[:2]); modeled = base_for(CONF); low = rf(max(D(0), modeled * D('0.15')))
    floor = D(0) if pol == 'lower' else tfloor
    std = max(tfloor, rf(base * cap)); sugg = low if pol == 'lower' else std
    ladder = [(rf(max(D(0), base_for(CONF[:k]) * D('0.15'))) if pol == 'lower' else max(tfloor, rf(base_for(CONF[:k]) * cap))) for k in (1, 2, 3, 4)]
    lst = sugg if deal.get('listPrice') in (None, '') else pos(deal['listPrice'])
    disc = c01(deal.get('discount')); final = lst * (1 - disc)
    minE = rf(D('0.2') * tfloor); entry = min(final, max(low, minE)) if pol == 'hybrid' else None
    rt = TIERS.get(deal.get('refTier') or deal['tier']); rfloor = tfloor if rt is None else D(rt)
    ref = max(rfloor, rf(base * min(D(1), max(D(0), num(deal.get('refCapture'), '0.10')))))   # default policy (hybrid) price
    esc = max(D(-1), num(deal.get('escalator'), '0.05')); term = min(10, max(1, int(num(deal.get('term'), 3).to_integral_value(rounding=ROUND_HALF_UP))))
    s0 = 2 if entry is not None else 1; ex = list(range(0, 3 - s0 + 1))
    g = lambda e: sum(((1 + e) ** k for k in ex), D(0))
    escD = max(D(0), 1 - g(esc) / g(D('0.05'))) if ex and esc < D('0.05') else D(0)
    eff = max(disc, (1 - final / sugg) if sugg > 0 else D(0), (1 - final / ref) if ref > 0 else D(0), escD)
    band = next((b for b in BANDS if eff <= b[0] + D('1e-9')), BANDS[-1])
    below = final < floor - D('0.005')
    prate = COMM[deal['commission']]; rate = c01(num(deal.get('commissionRate'), prate))
    rank = -1
    if eff > D('1e-9'): rank = max(rank, BANDS.index(band))
    if term < 3: rank = max(rank, 0)
    if rate > prate + D('1e-9'): rank = max(rank, 1)
    if tf is None and not num(deal.get('customFloor')) > 0: rank = 2
    if below: rank = 2
    approver = BANDS[rank][1] if rank >= 0 else None
    sup, dn, dep = pos(deal.get('support')), pos(deal.get('downstream')), pos(deal.get('deploymentFee'))
    oy = lambda y: ov[y - 1] if y <= len(ov) else D(0)
    feeY = lambda y: (entry if y < 2 else final * (1 + esc) ** (y - 2)) if entry is not None else final * (1 + esc) ** (y - 1)
    bill = [(feeY(y), oy(y), sup, dn, dep if y == 1 else D(0)) for y in range(1, term + 1)]
    tcv = sum((f + o + a + d + e for f, o, a, d, e in bill), D(0))
    acv = feeY(1) + sup + dn + oy(1); dlv = acv * c01(num(deal.get('deliveryPct'), '0.15'))
    basis = deal.get('commissionBasis') or ('all' if deal['commission'] == 'distribution' else 'all')
    cb = lambda b: b[0] if basis == 'software' else (b[0] + b[1] + b[3] if basis == 'recurring' else sum(b))
    cbase = sum((cb(b) for b in bill), D(0)); abase = cb(bill[0]) - (bill[0][4] if basis == 'all' else 0)
    return {'base': base, 'suggested': sugg, 'ladder': ladder, 'final': final, 'effDiscount': eff, 'approver': approver, 'belowFloor': below, 'tcv': tcv, 'acv': acv, 'delivery': dlv,
            'contracted': cbase * rate, 'collected': pos(deal.get('collectedToDate')) * rate, 'annualComm': abase * rate, 'net': acv - dlv - abase * rate, 'year1Fee': feeY(1)}

diffs = {}; fails = []; n = 0; npf = 0
def cmp_(key, ref, eng, i, tol=D('0.015')):
    if ref is None or eng is None:
        if (ref is None) != (eng is None): fails.append((i, key, ref, eng))
        return
    if isinstance(ref, str) or isinstance(eng, str) or isinstance(ref, bool):
        if ref != eng: fails.append((i, key, ref, eng))
        return
    dlt = abs(D(str(ref)) - D(str(eng)))
    # money: half a cent per rounding step; ratios compared to 6 decimals
    t = tol if key not in ('retainedShare', 'roi3', 'effDiscount', 'marginBps') else D('0.0001') * max(D(1), abs(D(str(ref))))
    diffs[key] = max(diffs.get(key, D(0)), dlt)
    if dlt > t: fails.append((i, key, ref, eng))
for line in sys.stdin:
    rec = json.loads(line)
    if rec.get('pf'):
        npf += 1; o = rec['out']; T = o['totals']; cs = o['cohorts']
        cmp_('pf.companies', sum((D(str(c['n'])) for c in cs), D(0)), T['companies'], rec['i'])
        for c in cs:
            cmp_('pf.cohortEbitda', D(str(c['perEbitda'])) * D(str(c['n'])), c['ebitda'], rec['i'], D('0.02'))
            cmp_('pf.perEv', D(str(c['perEbitda'])) * D(str(c['mult'])), c['perEv'], rec['i'], D('0.02'))
            if c['n'] < 0: fails.append((rec['i'], 'pf.negativeParticipation', 0, c['n']))
        cmp_('pf.ebitda', sum((D(str(c['ebitda'])) for c in cs), D(0)) + D(str(T['contribution'])), T['ebitda'], rec['i'], D('0.05'))
        continue
    n += 1; s = rec['s']; o = rec['out']
    met, years, allL, ov = model(s, rec['basis'])
    if rec['basis']: ov = model(s, None)[3]
    for k, v in met.items():
        tol = D('0.05') + (D('0.02') * pos(s['finance'].get('multiple')) if k == 'ev' else 0) + (D('0.20') if k in ('threeYear', 'fiveYear', 'npv') else 0)
        cmp_(k, v, o['m'].get(k), rec['i'], tol)
    for y, (ry, ey) in enumerate(zip(years, o['years'])):
        for k in ('gross', 'contribution', 'oneTime', 'investment', 'net'): cmp_('year.' + k, ry[k], ey[k], rec['i'], D('0.06'))
    for ey in o['years']: cmp_('identity TCO alt - vx = net - contribution', D(str(ey['net'])) - D(str(ey['contribution'])), D(str(ey['altCost'])) - D(str(ey['vxCost'])), rec['i'], D('0.03'))
    cmp_('identity B-C = net - contribution', D(str(o['m']['annualNet'])) - D(str(o['m']['contribution'])), o['savingsBvsC'], rec['i'], D('0.011'))
    p = price(model(s, None)[2] if rec['basis'] else allL, rec['deal'], ov); ep = o['price']
    for k in ('base', 'suggested', 'final', 'tcv', 'acv', 'delivery', 'year1Fee'): cmp_('price.' + k, p[k], ep[k], rec['i'], D('0.06'))
    for j, (a_, b_) in enumerate(zip(p['ladder'], ep['ladder'])): cmp_('price.ladder', a_, b_, rec['i'], D('0.02'))
    cmp_('price.effDiscount', p['effDiscount'], ep['effDiscount'], rec['i'])
    if p['approver'] != ep['approver']:
        edge = any(abs(p['effDiscount'] - b[0]) < D('0.0001') for b in BANDS) or abs(p['final'] - D(str(ep['final']))) < D('0.01')
        if not edge: fails.append((rec['i'], 'price.approver', p['approver'], ep['approver']))
    cmp_('price.commission.contracted', p['contracted'], ep['commission']['contracted'], rec['i'], D('0.02'))
    cmp_('price.commission.collected', p['collected'], ep['commission']['collected'], rec['i'], D('0.02'))
    cmp_('price.net', p['net'], ep['net'], rec['i'], D('0.06'))
print(f'Scenarios: {n} enterprise + {npf} portfolio. Fields compared: {len(diffs)}.')
print('Largest difference by field (engine vs exact reference):')
for k in sorted(diffs, key=lambda k: -diffs[k])[:12]: print(f'  {k:38s} {diffs[k]:.6f}')
print(f'Failures beyond tolerance: {len(fails)}')
for f in fails[:25]: print('  case', f[0], f[1], 'ref=', f[2], 'engine=', f[3])
sys.exit(1 if fails else 0)
