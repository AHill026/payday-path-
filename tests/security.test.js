'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Security = require('../security.js');

function fixture() {
  return {
    income: 2400,
    frequency: 'Biweekly',
    alloc: { bills: 900, essentials: 400, savings: 150 },
    transactions: [{
      id: 'untrusted-transaction-id',
      name: 'Paycheck',
      type: 'Income',
      amount: 1200,
      category: 'Paycheck',
      date: '2026-12-01'
    }],
    bills: [{
      id: 'untrusted-bill-id',
      name: 'Electricity',
      amount: 90,
      date: '2026-12-15',
      paid: false
    }],
    goals: [{
      id: 'untrusted-goal-id',
      name: 'Emergency fund',
      target: 2000,
      saved: 350
    }],
    credit: [{
      id: 'untrusted-credit-id',
      name: 'Secured card',
      kind: 'Secured card',
      balance: 80,
      limit: 500,
      due: '2026-12-20',
      paid: false
    }],
    habits: [true, false, true, false]
  };
}

function versionOne(data) {
  return JSON.stringify({
    format: 'payday-path-backup',
    version: 1,
    exportedAt: '2026-12-08T12:00:00.000Z',
    data: data
  });
}

test('PP-SEC-T01: Version 1 backup imports and regenerates IDs', function () {
  const restored = Security.parseBackupText(versionOne(fixture()));
  assert.equal(restored.transactions.length, 1);
  assert.equal(restored.transactions[0].name, 'Paycheck');
  assert.match(restored.transactions[0].id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.notEqual(restored.transactions[0].id, 'untrusted-transaction-id');
});

test('PP-SEC-T02: legacy raw JSON backup imports', function () {
  const restored = Security.parseBackupText(JSON.stringify(fixture()));
  assert.equal(restored.frequency, 'Biweekly');
  assert.equal(restored.bills[0].name, 'Electricity');
  assert.match(restored.bills[0].id, /^[0-9a-f-]{36}$/);
});

test('PP-SEC-T03: malicious transaction ID is discarded', function () {
  const raw = fixture();
  raw.transactions[0].id = 'x" onmouseover="alert(1)';
  const restored = Security.parseBackupText(JSON.stringify(raw));
  assert.notEqual(restored.transactions[0].id, raw.transactions[0].id);
  assert.equal(Security.isCanonicalUuidV4(restored.transactions[0].id), true);
});

test('PP-SEC-T04: malicious bill ID is discarded', function () {
  const raw = fixture();
  raw.bills[0].id = '"><svg onload=alert(1)>';
  const restored = Security.parseBackupText(JSON.stringify(raw));
  assert.notEqual(restored.bills[0].id, raw.bills[0].id);
  assert.equal(Security.isCanonicalUuidV4(restored.bills[0].id), true);
});

test('PP-SEC-T05: malicious savings goal ID is discarded', function () {
  const raw = fixture();
  raw.goals[0].id = '" autofocus onfocus="alert(1)';
  const restored = Security.parseBackupText(JSON.stringify(raw));
  assert.notEqual(restored.goals[0].id, raw.goals[0].id);
  assert.equal(Security.isCanonicalUuidV4(restored.goals[0].id), true);
});

test('PP-SEC-T06: malicious credit-account ID is discarded', function () {
  const raw = fixture();
  raw.credit[0].id = '</button><script>alert(1)</script>';
  const restored = Security.parseBackupText(JSON.stringify(raw));
  assert.notEqual(restored.credit[0].id, raw.credit[0].id);
  assert.equal(Security.isCanonicalUuidV4(restored.credit[0].id), true);
});

test('PP-SEC-T07: duplicate imported IDs are replaced with unique IDs per collection', function () {
  const raw = fixture();
  raw.transactions.push({ ...raw.transactions[0], name: 'Second transaction' });
  raw.bills.push({ ...raw.bills[0], name: 'Second bill' });
  raw.goals.push({ ...raw.goals[0], name: 'Second goal' });
  raw.credit.push({ ...raw.credit[0], name: 'Second credit account' });
  const restored = Security.parseBackupText(JSON.stringify(raw));
  for (const collection of ['transactions', 'bills', 'goals', 'credit']) {
    const ids = restored[collection].map(function (record) { return record.id; });
    assert.equal(new Set(ids).size, ids.length, collection + ' IDs must be unique');
    assert.ok(ids.every(Security.isCanonicalUuidV4));
  }
});

test('PP-SEC-T08: deleting one record leaves other collection records unchanged', function () {
  const records = [{ id: 'a', value: 1 }, { id: 'b', value: 2 }, { id: 'c', value: 3 }];
  const result = Security.removeRecordById(records, 'b');
  assert.deepEqual(result, [{ id: 'a', value: 1 }, { id: 'c', value: 3 }]);
  assert.equal(records.length, 3);
});

test('PP-SEC-T09: malformed JSON is rejected without mutating existing data', function () {
  const existing = { marker: 'preserve-me' };
  const before = JSON.stringify(existing);
  assert.throws(function () { Security.parseBackupText('{"transactions":['); });
  assert.equal(JSON.stringify(existing), before);
});

test('PP-SEC-T10: storage write failure returns the previous in-memory state', function () {
  const previous = { transactions: [{ id: 'old' }] };
  const next = { transactions: [{ id: 'new' }] };
  const storage = {
    setItem: function () { throw new Error('synthetic storage failure'); }
  };
  const result = Security.persistData(storage, 'paydayPathData', next, previous);
  assert.equal(result.ok, false);
  assert.deepEqual(result.data, previous);
  assert.notEqual(result.data, previous);
});

test('PP-SEC-T11: unusual text is escaped in text and attribute contexts', function () {
  const payload = '\"><img src=x onerror=alert(1)>&';
  const expected = '&quot;&gt;&lt;img src=x onerror=alert(1)&gt;&amp;';
  assert.equal(Security.escapeHtmlText(payload), expected);
  assert.equal(Security.escapeHtmlAttribute(payload), expected);
});

test('PP-SEC-T12: valid backup restore preserves supported financial values', function () {
  const raw = fixture();
  const restored = Security.parseBackupText(versionOne(raw));
  assert.equal(restored.income, 2400);
  assert.equal(restored.frequency, 'Biweekly');
  assert.deepEqual(restored.alloc, { bills: 900, essentials: 400, savings: 150 });
  assert.equal(restored.transactions[0].amount, 1200);
  assert.equal(restored.transactions[0].date, '2026-12-01');
  assert.equal(restored.bills[0].paid, false);
  assert.equal(restored.goals[0].saved, 350);
  assert.equal(restored.credit[0].kind, 'Secured card');
  assert.equal(restored.credit[0].balance, 80);
  assert.equal(restored.habits[0], true);
});

test('UUID generation uses crypto.randomUUID when available', function () {
  const id = '123e4567-e89b-42d3-a456-426614174000';
  assert.equal(Security.generateUuidV4(new Set(), { randomUUID: function () { return id; } }), id);
});

test('UUID fallback uses getRandomValues and sets v4 version and variant bits', function () {
  const provider = {
    getRandomValues: function (bytes) {
      bytes.fill(0);
      return bytes;
    }
  };
  assert.equal(Security.generateUuidV4(new Set(), provider), '00000000-0000-4000-8000-000000000000');
});

test('secure UUID generation fails closed when no cryptographic provider exists', function () {
  assert.throws(function () { Security.generateUuidV4(new Set(), null); }, /Secure UUID generation is unavailable/);
});

test('backup validation rejects invalid record structures', function () {
  const raw = fixture();
  raw.transactions[0].date = '2026-02-31';
  assert.throws(function () { Security.parseBackupText(JSON.stringify(raw)); }, /transactions collection is invalid/);
});

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('Payday Path inline application script parses without syntax errors', function () {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const externalTag = '<script src="./security.js"></script>';
  const start = html.indexOf('<script>', html.indexOf(externalTag) + externalTag.length);
  const end = html.indexOf('</script>', start);
  assert.ok(start >= 0 && end > start, 'expected an inline application script');
  const source = html.slice(start + '<script>'.length, end);
  assert.ok(source.includes('const $=s=>document.querySelector(s)'));
  assert.doesNotThrow(function () { new vm.Script(source); });
});

test('approved page views expose their primary controls and do not claim external credit verification', function () {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  for (const marker of ['function dashboard()', 'function transactions()', 'function bills()', 'function savings()', 'function credit()']) {
    assert.ok(html.includes(marker), 'missing page implementation: ' + marker);
  }
  assert.ok(html.includes('id="tx-filter"'));
  assert.ok(html.includes('data-bill-filter'));
  assert.ok(html.includes('data-goal-move'));
  assert.ok(html.includes('does not contact lenders or credit bureaus'));
});

test('manual credit score snapshots and payment records survive validated backups', function () {
  const raw = fixture();
  raw.scoreNotes = [{ id: 'untrusted-score-id', score: 640, target: 760, date: '2026-12-08' }];
  raw.creditPayments = [{ id: 'untrusted-payment-id', accountName: 'Secured card', amount: 35, date: '2026-12-07', status: 'Paid', note: 'Synthetic test note' }];
  const restored = Security.parseBackupText(JSON.stringify(raw));
  assert.equal(restored.scoreNotes[0].score, 640);
  assert.equal(restored.scoreNotes[0].target, 760);
  assert.ok(Security.isCanonicalUuidV4(restored.scoreNotes[0].id));
  assert.equal(restored.creditPayments[0].accountName, 'Secured card');
  assert.equal(restored.creditPayments[0].amount, 35);
  assert.equal(restored.creditPayments[0].status, 'Paid');
  assert.ok(Security.isCanonicalUuidV4(restored.creditPayments[0].id));
});

test('credit score and payment backup records reject invalid ranges and statuses', function () {
  const raw = fixture();
  raw.scoreNotes = [{ score: 900, target: 760, date: '2026-12-08' }];
  assert.throws(function () { Security.parseBackupText(JSON.stringify(raw)); }, /scoreNotes collection is invalid/);
  raw.scoreNotes = [{ score: 640, target: 760, date: '2026-12-08' }];
  raw.creditPayments = [{ accountName: 'Card', amount: 35, date: '2026-12-07', status: 'Guaranteed' }];
  assert.throws(function () { Security.parseBackupText(JSON.stringify(raw)); }, /creditPayments collection is invalid/);
});


test('phone OTP sign-in permits account creation on the test branch and phone linking preserves the signed-in account', function () {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.includes('id="auth-phone-toggle"'), 'phone sign-in option should be available');
  assert.ok(html.includes('signInWithOtp({ phone: pendingPhone, options: { shouldCreateUser: true } })'), 'phone sign-in must permit account creation on the test branch');
  assert.ok(html.includes('verifyOtp({ phone: pendingPhone, token: token, type: "sms" })'), 'phone sign-in must verify the SMS OTP');
  assert.ok(html.includes('updateUser({ phone: phone })'), 'phone linking must require an authenticated account');
  assert.ok(html.includes('type: "phone_change"'), 'phone linking must verify the phone-change OTP');
  assert.ok(html.includes('signInWithPassword({ email: values.email.trim(), password: values.password })'), 'email/password fallback must remain available');
});


test('baseline browser security headers are configured for the Pages deployment', function () {
  const headers = fs.readFileSync(path.join(__dirname, '..', '_headers'), 'utf8');
  for (const directive of [
    'X-Content-Type-Options: nosniff',
    'Referrer-Policy: strict-origin-when-cross-origin',
    'Strict-Transport-Security: max-age=31536000; includeSubDomains',
    'X-Frame-Options: DENY',
    'Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()',
    'Cache-Control: no-store'
  ]) assert.ok(headers.includes(directive), 'missing security header: ' + directive);
});


test('password recovery is driven by the early Supabase PASSWORD_RECOVERY event, not URL markers', function () {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const clientInit = html.indexOf('const supabaseClient = window.supabase.createClient');
  const recoveryListener = html.indexOf('supabaseClient.auth.onAuthStateChange((event, session) =>');
  const sessionRead = html.indexOf('await supabaseClient.auth.getSession()');
  assert.ok(clientInit >= 0 && recoveryListener > clientInit, 'recovery listener must be registered after client creation');
  assert.ok(sessionRead > recoveryListener, 'recovery listener must be registered before session initialization is awaited');
  assert.ok(html.includes('if (event === "PASSWORD_RECOVERY")'), 'recovery event must be captured');
  assert.ok(html.includes('recoverySession = session'), 'the verified recovery session must be retained');
  assert.ok(html.includes('if (recoveryScreenReady) renderRecovery(recoverySession)'), 'late recovery events must render the recovery screen');
  assert.ok(html.includes('if (recoverySession) { renderRecovery(recoverySession); return; }'), 'early recovery events must render after initialization');
  assert.ok(html.includes('auth.updateUser({ password: values.password })'), 'password update must use the recovery session');
  assert.ok(!html.includes('const recoveryRequested ='), 'recovery rendering must not depend on URL markers that PKCE may remove');
});

test('optional passkey registration and sign-in are distinct, guarded flows with recovery guidance', function () {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.includes('@supabase/supabase-js@2.120.0'));
  assert.ok(html.includes('experimental: { passkey: true }'));
  assert.ok(html.includes('auth.registerPasskey()'));
  assert.ok(html.includes('auth.signInWithPasskey()'));
  assert.ok(html.includes('auth.passkey.list()'));
  assert.ok(html.includes('auth.passkey.delete({passkeyId:'));
  assert.ok(html.includes('await supabaseClient.auth.getSession()'));
  assert.ok(html.includes('Passkey sign-in works only after you register one while signed in'));
  assert.ok(html.includes('webauthn_credential_not_found'));
  assert.ok(html.includes('passkey_disabled'));
  assert.ok(html.includes('Sign in with phone'));
  assert.ok(html.includes('signInWithPassword({ email: values.email.trim(), password: values.password })'));
  assert.ok(html.includes('No facial images collected'));
  assert.ok(html.includes('id="auth-submit" type="button"'), 'login must not expose a native submit button to autofill-triggered form submission');
  assert.ok(html.includes('$("#auth-form").onsubmit = (event) => {'), 'native form submission must always be cancelled');
  assert.ok(html.includes('$("#auth-submit").onclick = async () => {'), 'authentication must run only from the explicit button click');
  assert.ok(html.includes('Your saved password is filled in. Tap Sign in to continue.'));
  assert.ok(html.includes('if (event === "SIGNED_OUT") location.reload()'), 'signed-in state listener must not force a page refresh');
});


test('phone authentication is the default and email remains the backup while Apple is deferred', function () {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.includes('function renderAuth(mode = "signin", message = "", method = "phone")'), 'phone authentication must be the default sign-in screen');
  assert.ok(html.includes('id="auth-email-toggle"'), 'phone screen must offer email/password as a backup');
  assert.ok(html.includes('id="auth-phone-toggle"'), 'email screen must retain a route back to phone sign-in');
  assert.ok(html.includes('Apple sign-in is deferred until developer setup is available.'), 'Apple must be clearly marked as pending');
  assert.ok(!html.includes('id="auth-apple"'), 'no active Apple sign-in control may be shown before provider setup');
  assert.ok(!html.includes('signInWithOAuth({'), 'deferred Apple OAuth must not be callable from the sign-in UI');
  assert.ok(html.includes('signInWithPassword({ email: values.email.trim(), password: values.password })'), 'email/password backup must remain functional');
  assert.ok(html.includes('renderAuth(mode === "signup" ? "signin" : "signup", "", "email")'), 'email signup/sign-in toggle must stay on the email method');
});


test('PP-CLOUD-T01: private financial data migration enforces per-user RLS and versioned writes', function () {
  const migration = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261211000100_user_financial_data.sql'), 'utf8');
  assert.ok(migration.includes('references auth.users(id) on delete cascade'));
  assert.ok(migration.includes('enable row level security'));
  assert.ok(migration.includes('using (auth.uid() = user_id)'));
  assert.ok(migration.includes('with check (auth.uid() = user_id)'));
  assert.ok(migration.includes('security invoker'));
  assert.ok(migration.includes('stored.version = p_expected_version'));
  assert.ok(migration.includes('DATA_VERSION_CONFLICT'));
  assert.ok(migration.includes('octet_length(p_data::text) > 1048576'));
  assert.ok(migration.includes('grant execute on function public.save_my_financial_data(jsonb, bigint) to authenticated'));
  assert.ok(!migration.includes('service_role'));
});
test('PP-CLOUD-T02: browser cloud sync uses authenticated Supabase APIs and never embeds database URLs', function () {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.includes("from('user_financial_data').select('data,version')"));
  assert.ok(html.includes("rpc('save_my_financial_data'"));
  assert.ok(html.includes('p_expected_version:cloudVersion'));
  assert.ok(html.includes('cloudSyncBlocked=true'));
  assert.match(html, /localStorage/);
  assert.ok(!html.toLowerCase().includes('postgresql://'));
  assert.ok(!html.includes('DATABASE_URL') && !html.includes('DIRECT_URL'));
});
