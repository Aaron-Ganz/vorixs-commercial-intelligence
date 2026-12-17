"""Checks the Supabase setup script's access rules on a local Postgres with a mocked auth schema.
Usage: python3 supabase/test/policy_test.py <psql connection args...>"""
import json, subprocess, sys, uuid

CONN = sys.argv[1:] or ['-h', '/tmp/pg', '-p', '54329', '-U', 'postgres', '-d', 'vx']
U = {k: str(uuid.uuid4()) for k in ['admin', 'cfo', 'ceo', 'lead', 'lead2', 'viewer', 'outsider']}
fails = []

def psql(sql, role=None, user=None):
    pre = ''
    if role == 'authenticated' and user is None:
        role = None  # no user given: run as the database owner (what the SQL editor does)
    if role:
        claims = json.dumps({'sub': U[user]} if user else {})
        pre = f"set local role {role}; set local request.jwt.claims = '{claims}';"
    r = subprocess.run(['psql', *CONN, '-qAtX', '-v', 'ON_ERROR_STOP=1', '-c', f'begin; {pre} {sql}; commit;'], capture_output=True, text=True)
    return r.returncode == 0, (r.stdout + r.stderr).strip()

def ok(name, sql, user=None, role='authenticated', expect=None):
    good, out = psql(sql, role, user)
    if not good or (expect is not None and expect not in out):
        fails.append(f'SHOULD PASS: {name}\n    {out[:300]}')

def no(name, sql, user=None, role='authenticated', expect=None):
    good, out = psql(sql, role, user)
    if good and (expect is None or expect in out):
        fails.append(f'SHOULD FAIL: {name}\n    {out[:300]}')

def val(sql):
    return psql(sql)[1].splitlines()[-1] if psql(sql)[1] else ''

# Setup as the database owner (what the SQL editor does)
roles = {'admin': 'admin', 'cfo': 'cfo', 'ceo': 'ceo', 'lead': 'deal_lead', 'lead2': 'deal_lead', 'viewer': 'viewer'}
import os
HERE = os.path.dirname(os.path.abspath(__file__))
base = [a for a in CONN if a != 'vx' and a != '-d']
subprocess.run(['psql', *base, '-qX', '-c', 'drop database if exists vx', '-c', 'create database vx'], check=True, capture_output=True)
HARDEN = os.environ.get('VX_HARDENING') == '1'   # also apply the prepared hardening migration (not yet live)
MIG = ['mock_supabase.sql', '../migrations/20261216000000_vorixs_core.sql', '../migrations/20261216000000_vorixs_core.sql']
if HARDEN: MIG += ['../migrations/20261217000000_vorixs_hardening.sql', '../migrations/20261217000000_vorixs_hardening.sql']
for f in MIG:  # each twice: the scripts must be safe to re-run
    r = subprocess.run(['psql', *CONN, '-qX', '-v', 'ON_ERROR_STOP=1', '-f', os.path.join(HERE, f)], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
for k, v in U.items():
    if k != 'outsider':
        psql(f"insert into auth.users (id, email) values ('{v}', '{k}@vorixs.test')")
for k, r in roles.items():
    psql(f"update public.team_members set role = '{r}' where user_id = '{U[k]}'")
psql(f"insert into auth.users (id, email) values ('{U['outsider']}', 'outsider@x.test')")
psql(f"update public.team_members set active = false where user_id = '{U['outsider']}'")

assert val("select count(*) from public.team_members") == '7', 'invited users should join as members'

# Anonymous visitors see nothing and change nothing
for t in ['team_members', 'scenarios', 'deal_terms', 'pricing_config_versions', 'benchmark_versions', 'approvals', 'customer_shares', 'audit_log']:
    no(f'anon reads {t}', f'select * from public.{t}', role='anon')
no('anon writes audit', "insert into public.audit_log (action) values ('x')", role='anon')
no('anon calls decide_approval', f"select public.decide_approval('{uuid.uuid4()}', true)", role='anon')

# Viewers: read customer-safe things only
ok('viewer reads team', 'select count(*) from public.team_members', 'viewer', expect='7')
ok('viewer reads benchmarks', 'select count(*) from public.benchmark_versions', 'viewer')
ok('viewer sees no deal terms', 'select count(*) from public.deal_terms', 'viewer', expect='0')
ok('viewer sees no pricing config', 'select count(*) from public.pricing_config_versions', 'viewer', expect='0')
ok('viewer sees no audit', 'select count(*) from public.audit_log', 'viewer', expect='0')
no('viewer creates scenario', "insert into public.scenarios (name, audience, inputs) values ('v', 'smb', '{}')", 'viewer')
no('viewer promotes self', f"update public.team_members set role = 'admin' where user_id = '{U['viewer']}' returning 'changed'", 'viewer', expect='changed')
ok('viewer self-promotion changed nothing', f"select role from public.team_members where user_id = '{U['viewer']}'", expect='viewer')
ok('deactivated user sees nothing', 'select count(*) from public.scenarios', 'outsider', expect='0')
no('deactivated user writes audit', "insert into public.audit_log (action) values ('x')", 'outsider')

# Deal lead: scenarios, terms, approvals
SID = str(uuid.uuid4())
ok('lead creates scenario', f"insert into public.scenarios (id, name, audience, inputs) values ('{SID}', 'Acme', 'enterprise', '{{\"ent\":{{}}}}')", 'lead')
ok('lead writes terms', f"insert into public.deal_terms (scenario_id, terms) values ('{SID}', '{{\"policy\":\"hybrid\"}}')", 'lead')
ok('terms stamped with editor', f"select updated_by from public.deal_terms where scenario_id = '{SID}'", expect=U['lead'])
no('lead publishes pricing config', "insert into public.pricing_config_versions (config) values ('{}')", 'lead')
ok('cfo publishes pricing config', "insert into public.pricing_config_versions (config, note) values ('{\"v\":1}', 'first')", 'cfo')
ok('admin publishes benchmarks', "insert into public.benchmark_versions (version_label, library) values ('2026.12', '{}')", 'admin')
no('ceo publishes pricing config', "insert into public.pricing_config_versions (config) values ('{}')", 'ceo')
no('pricing versions are immutable', "update public.pricing_config_versions set note = 'x'", 'cfo')
no('pricing versions immutable for owner too', 'update public.pricing_config_versions set note = \'x\'')

# Approvals
A1 = str(uuid.uuid4()); A2 = str(uuid.uuid4()); A3 = str(uuid.uuid4())
ok('lead requests CFO approval', f"insert into public.approvals (id, scenario_id, approval_key, required_role, summary) values ('{A1}', '{SID}', 'k1', 'cfo', '20% discount')", 'lead')
no('lead cannot pre-approve on insert', f"insert into public.approvals (scenario_id, approval_key, required_role, summary, status) values ('{SID}', 'k0', 'cfo', 'x', 'approved')", 'lead')
no('lead cannot update approval directly', f"update public.approvals set status = 'approved' where id = '{A1}'", 'lead')
no('other deal lead lacks authority for CFO level', f"select public.decide_approval('{A1}', true)", 'lead2', expect='approved')
no('requester cannot self-approve', f"select public.decide_approval('{A1}', true)", 'lead', expect='approved')
ok('ceo approves CFO-level request', f"select (public.decide_approval('{A1}', true, 'ok')).status", 'ceo', expect='approved')
no('decided approval cannot be re-decided', f"select public.decide_approval('{A1}', false)", 'cfo', expect='rejected')
ok('admin requests', f"insert into public.approvals (id, scenario_id, approval_key, required_role, summary) values ('{A2}', '{SID}', 'k2', 'ceo', 'below floor')", 'admin')
ok('admin self-approves, flagged', f"select (public.decide_approval('{A2}', true)).self_approved", 'admin', expect='t')
ok('lead requests again', f"insert into public.approvals (id, scenario_id, approval_key, required_role, summary) values ('{A3}', '{SID}', 'k3', 'deal_lead', '5% discount')", 'lead')
ok('lead2 approves deal-lead level', f"select (public.decide_approval('{A3}', true)).status", 'lead2', expect='approved')
A4, A5 = str(uuid.uuid4()), str(uuid.uuid4())
ok('pending request', f"insert into public.approvals (id, scenario_id, approval_key, required_role, summary) values ('{A4}', '{SID}', 'k4', 'cfo', 'x')", 'lead')
ok('newer request', f"insert into public.approvals (id, scenario_id, approval_key, required_role, summary) values ('{A5}', '{SID}', 'k5', 'cfo', 'y')", 'lead')
ok('older pending is superseded', f"select status from public.approvals where id = '{A4}'", expect='superseded')
no('viewer cannot decide', f"select public.decide_approval('{A5}', true)", 'viewer', expect='approved')
no('other user cannot withdraw', f"select public.withdraw_approval('{A5}')", 'lead2', expect='withdrawn')
ok('requester withdraws', f"select (public.withdraw_approval('{A5}')).status", 'lead', expect='withdrawn')

# Customer links
ok('lead creates customer link', f"insert into public.customer_shares (scenario_id, snapshot) values ('{SID}', '{{\"headline\":{{\"net\":80000}}}}')", 'lead')
no('link with internal fields is rejected', f"insert into public.customer_shares (scenario_id, snapshot) values ('{SID}', '{{\"deal\":{{\"floor\":250000}}}}')", 'lead')
no('link with capture % is rejected', f"insert into public.customer_shares (scenario_id, snapshot) values ('{SID}', '{{\"x\":{{\"capture\":0.1}}}}')", 'lead')
no('viewer cannot create link', f"insert into public.customer_shares (scenario_id, snapshot) values ('{SID}', '{{}}')", 'viewer')
TOK = val("select token from public.customer_shares limit 1")
ok('anonymous customer opens link', f"select public.get_customer_share('{TOK}')", role='anon', expect='80000')
ok('wrong token returns nothing', f"select coalesce(public.get_customer_share('{'0' * 64}')::text, 'none')", role='anon', expect='none')
no('lead cannot change snapshot', f"update public.customer_shares set snapshot = '{{}}' where token = '{TOK}'", 'lead')
no('viewer cannot revoke link', f"update public.customer_shares set revoked_at = now() where token = '{TOK}' returning 'changed'", 'viewer', expect='changed')
ok('lead revokes link', f"update public.customer_shares set revoked_at = now() where token = '{TOK}'", 'lead')
ok('revoked link returns nothing', f"select coalesce(public.get_customer_share('{TOK}')::text, 'none')", role='anon', expect='none')

# Audit log: append-only, server-stamped
ok('member writes audit', "insert into public.audit_log (action, actor, source, at) values ('Export', '00000000-0000-0000-0000-000000000000', 'database', '2000-01-01')", 'viewer')
ok('client cannot forge actor/source/time', "select concat_ws('|', actor_email, source, (at > now() - interval '1 hour')::text) from public.audit_log where action = 'Export'", expect='viewer@vorixs.test|app|true')
no('lead cannot edit audit', "update public.audit_log set detail = 'x' returning 'changed'", 'lead', expect='changed')
no('admin cannot delete audit', "delete from public.audit_log returning 'changed'", 'admin', expect='changed')
no('owner cannot edit audit', "update public.audit_log set detail = 'x'")
no('owner cannot delete audit', 'delete from public.audit_log')
no('owner cannot truncate audit', 'truncate public.audit_log')
ok('database logged approvals', "select count(*) > 0 from public.audit_log where action like 'approvals%' and source = 'database'", expect='t')
ok('database logged the CEO decision', f"select count(*) from public.audit_log where action = 'approvals update' and actor = '{U['ceo']}'", expect='1')
ok('share token never stored in log', f"select count(*) from public.audit_log where coalesce(before::text,'') || coalesce(after::text,'') like '%{TOK}%'", expect='0')
ok('link view logged', "select count(*) from public.audit_log where action = 'customer link viewed'", expect='1')
ok('lead reads audit', 'select count(*) > 5 from public.audit_log', 'lead', expect='t')

# Team management
ok('admin promotes viewer', f"update public.team_members set role = 'deal_lead' where user_id = '{U['viewer']}'", 'admin')
no('last admin cannot be removed', f"update public.team_members set role = 'cfo' where user_id = '{U['admin']}'", 'admin')
no('cfo cannot change roles', f"update public.team_members set role = 'ceo' where user_id = '{U['lead']}' returning 'changed'", 'cfo', expect='changed')

if HARDEN:
    # 1. scenario inputs never carry deal terms or pricing settings
    no('inputs with deal terms rejected', "insert into public.scenarios (name, audience, inputs) values ('h', 'enterprise', '{\"ent\":{},\"deal\":{\"discount\":0.3}}')", 'lead')
    no('inputs with pricing settings rejected', "insert into public.scenarios (name, audience, inputs) values ('h', 'enterprise', '{\"ent\":{},\"cfg\":{}}')", 'lead')
    H = str(uuid.uuid4())
    ok('clean inputs accepted', f"insert into public.scenarios (id, name, audience, inputs) values ('{H}', 'h', 'enterprise', '{{\"ent\":{{\"agents\":{{\"current\":10}}}}}}')", 'lead')
    # 2. approvals need saved terms and are bound to them
    no('approval without saved terms rejected', f"insert into public.approvals (scenario_id, approval_key, required_role, summary) values ('{H}', 'h1', 'cfo', 'x')", 'lead')
    ok('terms saved', f"insert into public.deal_terms (scenario_id, terms) values ('{H}', '{{\"discount\":0.15}}')", 'lead')
    HA = str(uuid.uuid4())
    ok('approval requested', f"insert into public.approvals (id, scenario_id, approval_key, required_role, summary, terms_hash) values ('{HA}', '{H}', 'h1', 'cfo', '15% discount', 'forged')", 'lead')
    ok('terms hash set by the server, not the client', f"select terms_hash = md5(terms::text) from public.approvals a join public.deal_terms d using (scenario_id) where a.id = '{HA}'", expect='t')
    ok('terms changed', f"update public.deal_terms set terms = '{{\"discount\":0.25}}' where scenario_id = '{H}'", 'lead')
    ok('request superseded when terms change', f"select status from public.approvals where id = '{HA}'", expect='superseded')
    no('decision on superseded request refused', f"select public.decide_approval('{HA}', true)", 'cfo')
    HB = str(uuid.uuid4())
    ok('new request on new terms', f"insert into public.approvals (id, scenario_id, approval_key, required_role, summary) values ('{HB}', '{H}', 'h2', 'ceo', '25% discount')", 'lead')
    ok('ceo approves current terms', f"select status from public.decide_approval('{HB}', true)", 'ceo', expect='approved')
    ok('terms changed after approval', f"update public.deal_terms set terms = '{{\"discount\":0.35}}' where scenario_id = '{H}'", 'lead')
    ok('approval superseded after terms change', f"select status from public.approvals where id = '{HB}'", expect='superseded')
    # 3. wider snapshot guard
    # 4. client versions are append-only, readable by deal lead and above
    psql(f"update public.team_members set role = 'viewer' where user_id = '{U['viewer']}'")   # promoted earlier in this script
    ok('lead saves a client version', f"insert into public.scenario_versions (scenario_id, client, inputs, terms, note) values ('{H}', 'Acme', '{{\"ent\":{{}}}}', '{{\"discount\":0.1}}', 'first cut')", 'lead')
    ok('second version', f"insert into public.scenario_versions (scenario_id, client, inputs, note) values ('{H}', 'Acme', '{{\"ent\":{{\"x\":1}}}}', 'after call')", 'lead2')
    ok('versions stamped with their author', f"select count(distinct created_by) from public.scenario_versions where scenario_id = '{H}'", 'admin', expect='2')
    no('author cannot be forged', f"insert into public.scenario_versions (scenario_id, inputs, created_by) values ('{H}', '{{}}', '{U['ceo']}') returning created_by = '{U['ceo']}'", 'lead', expect='t')
    no('version with deal terms in inputs rejected', f"insert into public.scenario_versions (scenario_id, inputs) values ('{H}', '{{\"deal\":{{}}}}')", 'lead')
    no('viewer saves a version', f"insert into public.scenario_versions (scenario_id, inputs) values ('{H}', '{{}}')", 'viewer')
    ok('viewer sees no versions', 'select count(*) from public.scenario_versions', 'viewer', expect='0')
    no('lead edits a version', f"update public.scenario_versions set note = 'x' where scenario_id = '{H}' returning 'changed'", 'lead', expect='changed')
    no('owner edits a version', f"update public.scenario_versions set note = 'x' where scenario_id = '{H}'")
    no('owner deletes a version', f"delete from public.scenario_versions where scenario_id = '{H}'")
    no('admin deletes a version', f"delete from public.scenario_versions where scenario_id = '{H}' returning 'gone'", 'admin', expect='gone')
    ok('clean snapshot accepted (control)', f"insert into public.customer_shares (scenario_id, snapshot) values ('{H}', '{{\"pf\":{{\"label\":\"Portfolio A\"}}}}')", 'lead')
    no('snapshot with sponsor name rejected', f"insert into public.customer_shares (scenario_id, snapshot) values ('{H}', '{{\"pf\":{{\"sponsor\":\"X\"}}}}')", 'lead', expect=None)
    _, why = psql(f"insert into public.customer_shares (scenario_id, snapshot) values ('{H}', '{{\"pf\":{{\"sponsor\":\"X\"}}}}')", 'authenticated', 'lead')
    if 'internal commercial fields' not in why: fails.append('sponsor snapshot rejected for the wrong reason: ' + why[:200])
    _, why = psql("insert into public.scenarios (name, audience, inputs) values ('h', 'enterprise', '{\"ent\":{},\"deal\":{}}')", 'authenticated', 'lead')
    if 'deal terms or pricing settings' not in why: fails.append('deal-terms inputs rejected for the wrong reason: ' + why[:200])

print('\n'.join(fails) if fails else 'All access checks passed')
sys.exit(1 if fails else 0)
