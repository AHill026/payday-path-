'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const source = fs.readFileSync(path.join(__dirname, '..', 'cloudflare-worker.js'), 'utf8');
const transformed = source.replace('export default {', 'globalThis.__worker = {');
assert.notEqual(transformed, source, 'worker module entrypoint must exist');

function b64url(bytes) {
  return Buffer.from(bytes).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}
async function makeAuth() {
  const pair = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await webcrypto.subtle.exportKey('jwk', pair.publicKey);
  Object.assign(jwk, { kid: 'test-key', alg: 'ES256', key_ops: ['verify'] });
  const enc = new TextEncoder();
  const header = b64url(enc.encode(JSON.stringify({ alg: 'ES256', kid: 'test-key', typ: 'JWT' })));
  const claims = b64url(enc.encode(JSON.stringify({
    iss: 'https://dvqxaiatokaaxczprhim.supabase.co/auth/v1',
    aud: 'authenticated',
    sub: '123e4567-e89b-42d3-a456-426614174000',
    exp: Math.floor(Date.now() / 1000) + 3600,
    role: 'authenticated'
  })));
  const input = header + '.' + claims;
  const signature = await webcrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, enc.encode(input));
  return { token: input + '.' + b64url(signature), jwks: { keys: [jwk] } };
}
async function encryptAccessToken(token, secret) {
  const digest = await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  const key = await webcrypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, ['encrypt']);
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await webcrypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(token));
  return { access_token_ciphertext: Buffer.from(ciphertext).toString('base64'), access_token_iv: Buffer.from(iv).toString('base64') };
}
function makeDb(items) {
  const rows = items.map(item => ({ ...item }));
  return {
    rows,
    prepare(sql) {
      let params = [];
      return {
        bind(...args) { params = args; return this; },
        async all() {
          if (sql.includes('SELECT id, access_token_ciphertext')) return { results: rows.filter(r => r.user_id === params[0]).map(r => ({ ...r })) };
          throw new Error('Unexpected all query: ' + sql);
        },
        async first() {
          if (sql.includes('SELECT cursor FROM plaid_items')) return rows.find(r => r.id === params[0] && r.user_id === params[1]) || null;
          throw new Error('Unexpected first query: ' + sql);
        },
        async run() {
          if (sql.includes('UPDATE plaid_items SET cursor')) {
            const row = rows.find(r => r.id === params[1] && r.user_id === params[2]);
            if (!row || row.cursor !== params[3]) return { meta: { changes: 0 } };
            row.cursor = params[0];
            return { meta: { changes: 1 } };
          }
          throw new Error('Unexpected run query: ' + sql);
        }
      };
    }
  };
}
async function setup({ items, plaidHandler }) {
  const auth = await makeAuth();
  const secret = 'test-plaid-secret';
  const encryptedItems = [];
  for (const item of items) {
    const encrypted = await encryptAccessToken(item.access_token, secret);
    encryptedItems.push({
      id: item.id,
      item_id: item.id,
      user_id: '123e4567-e89b-42d3-a456-426614174000',
      cursor: item.cursor || null,
      ...encrypted
    });
  }
  const db = makeDb(encryptedItems);
  const context = {
    crypto: webcrypto,
    atob: value => Buffer.from(value, 'base64').toString('binary'),
    btoa: value => Buffer.from(value, 'binary').toString('base64'),
    TextDecoder, TextEncoder, URL, Request, Response, Headers, Date,
    fetch: async (url, options) => {
      if (String(url).includes('/.well-known/jwks.json')) return new Response(JSON.stringify(auth.jwks), { status: 200 });
      if (String(url).startsWith('https://sandbox.plaid.com')) return plaidHandler(new URL(url).pathname, JSON.parse(options.body));
      throw new Error('Unexpected fetch: ' + url);
    }
  };
  vm.runInNewContext(transformed, context);
  const env = { PLAID_CLIENT_ID: 'test-client', PLAID_SECRET: secret, PLAID_DB: db };
  const call = async (route, body, origin = 'https://payday-path-iphone-test.payday-path-sandbox-preview.pages.dev') => {
    const request = new Request('https://worker.test' + route, {
      method: 'POST',
      headers: {
        Origin: origin,
        Authorization: 'Bearer ' + auth.token,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body || {})
    });
    const response = await context.__worker.fetch(request, env);
    return { status: response.status, body: await response.json(), headers: response.headers };
  };
  return { call, db };
}

test('Link token creation includes the registered Sandbox OAuth redirect URI', async () => {
  let capturedPath = null;
  let capturedPayload = null;
  const state = await setup({
    items: [],
    plaidHandler: async (path, payload) => {
      capturedPath = path;
      capturedPayload = payload;
      return new Response(JSON.stringify({
        link_token: 'link-sandbox-test',
        expiration: '2026-12-10T21:00:00Z'
      }), { status: 200 });
    }
  });
  const result = await state.call('/api/create_link_token');
  assert.equal(result.status, 200);
  assert.equal(capturedPath, '/link/token/create');
  assert.equal(capturedPayload.redirect_uri, 'https://payday-path-iphone-test.payday-path-sandbox-preview.pages.dev/');
  assert.equal(capturedPayload.user.client_user_id, '123e4567-e89b-42d3-a456-426614174000');
  assert.equal(result.body.link_token, 'link-sandbox-test');
});

test('sync stages cursor until browser persistence acknowledgment', async () => {
  const state = await setup({
    items: [{ id: 'item-a', access_token: 'access-a', cursor: null }],
    plaidHandler: async () => new Response(JSON.stringify({
      added: [{ transaction_id: 'tx-1', amount: 12, date: '2026-12-01', name: 'Coffee' }],
      modified: [], removed: [], has_more: false, next_cursor: 'cursor-a'
    }), { status: 200 })
  });
  const first = await state.call('/api/transactions/sync');
  assert.equal(first.status, 200);
  assert.equal(first.body.added.length, 1);
  assert.deepEqual(first.body.cursor_updates, [{ item_id: 'item-a', previous_cursor: null, next_cursor: 'cursor-a' }]);
  assert.equal(state.db.rows[0].cursor, null, 'cursor must not advance before local persistence');
  const ack = await state.call('/api/transactions/ack', { cursor_updates: first.body.cursor_updates });
  assert.equal(ack.status, 200);
  assert.equal(ack.body.acknowledged, 1);
  assert.equal(state.db.rows[0].cursor, 'cursor-a');
});

test('partial pagination returns a checkpoint for retrieved pages without committing it', async () => {
  let calls = 0;
  const state = await setup({
    items: [{ id: 'item-page', access_token: 'access-page', cursor: 'cursor-start' }],
    plaidHandler: async () => {
      calls += 1;
      return new Response(JSON.stringify({
        added: [{ transaction_id: 'tx-' + calls, amount: calls, date: '2026-12-01', name: 'Test' }],
        modified: [], removed: [], has_more: calls < 6, next_cursor: 'cursor-' + calls
      }), { status: 200 });
    }
  });
  const result = await state.call('/api/transactions/sync');
  assert.equal(result.status, 200);
  assert.equal(calls, 5, 'one request should be capped at five pages');
  assert.equal(result.body.added.length, 5);
  assert.equal(result.body.has_more, true);
  assert.equal(result.body.cursor_updates[0].previous_cursor, 'cursor-start');
  assert.equal(result.body.cursor_updates[0].next_cursor, 'cursor-5');
  assert.equal(state.db.rows[0].cursor, 'cursor-start');
});

test('multiple bank connections stage and acknowledge independent cursors', async () => {
  const state = await setup({
    items: [
      { id: 'item-one', access_token: 'access-one', cursor: null },
      { id: 'item-two', access_token: 'access-two', cursor: 'cursor-old' }
    ],
    plaidHandler: async (path, payload) => new Response(JSON.stringify({
      added: [{ transaction_id: payload.access_token, amount: 10, date: '2026-12-01', name: 'Test' }],
      modified: [], removed: [], has_more: false, next_cursor: payload.access_token + '-next'
    }), { status: 200 })
  });
  const result = await state.call('/api/transactions/sync');
  assert.equal(result.status, 200);
  assert.equal(result.body.added.length, 2);
  assert.equal(result.body.cursor_updates.length, 2);
  assert.deepEqual(state.db.rows.map(r => r.cursor), [null, 'cursor-old']);
  const ack = await state.call('/api/transactions/ack', { cursor_updates: result.body.cursor_updates });
  assert.equal(ack.status, 200);
  assert.deepEqual(state.db.rows.map(r => r.cursor), ['access-one-next', 'access-two-next']);
});

test('failure on a later bank connection leaves all server cursors unchanged', async () => {
  const state = await setup({
    items: [
      { id: 'item-one', access_token: 'access-one', cursor: null },
      { id: 'item-two', access_token: 'access-two', cursor: 'cursor-old' }
    ],
    plaidHandler: async (path, payload) => {
      if (payload.access_token === 'access-two') return new Response(JSON.stringify({ error_message: 'Synthetic failure', error_code: 'TEST_FAILURE' }), { status: 400 });
      return new Response(JSON.stringify({ added: [], modified: [], removed: [], has_more: false, next_cursor: 'cursor-one-next' }), { status: 200 });
    }
  });
  const result = await state.call('/api/transactions/sync');
  assert.equal(result.status, 502);
  assert.deepEqual(state.db.rows.map(r => r.cursor), [null, 'cursor-old']);
});

test('acknowledgment rejects stale cursors rather than overwriting newer progress', async () => {
  const state = await setup({
    items: [{ id: 'item-stale', access_token: 'access-stale', cursor: 'cursor-newer' }],
    plaidHandler: async () => new Response(JSON.stringify({ added: [], modified: [], removed: [], has_more: false, next_cursor: 'cursor-next' }), { status: 200 })
  });
  const result = await state.call('/api/transactions/ack', {
    cursor_updates: [{ item_id: 'item-stale', previous_cursor: 'cursor-old', next_cursor: 'cursor-next' }]
  });
  assert.equal(result.status, 409);
  assert.equal(state.db.rows[0].cursor, 'cursor-newer');
});

test('CORS permits only the live origin and the configured Pages project previews', async () => {
  const state = await setup({
    items: [],
    plaidHandler: async () => new Response('{}', { status: 200 })
  });
  const allowed = await state.call('/api/transactions/sync');
  assert.equal(allowed.headers.get('Access-Control-Allow-Origin'), 'https://payday-path-iphone-test.payday-path-sandbox-preview.pages.dev');
  const live = await state.call('/api/transactions/sync', {}, 'https://ahill026.github.io');
  assert.equal(live.headers.get('Access-Control-Allow-Origin'), 'https://ahill026.github.io');
  const attacker = await state.call('/api/transactions/sync', {}, 'https://payday-path-sandbox-preview.pages.dev.attacker.example');
  assert.equal(attacker.status, 403);
  assert.equal(attacker.headers.get('Access-Control-Allow-Origin'), null);
});
