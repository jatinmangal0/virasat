// Signing up and logging in.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helpers.js';

let t, client, sent;
before(async () => { t = await startServer(); ({ client, sent } = t); });
after(() => t.stop());

test('email sign-in: a code is mailed, wrong code fails, right code signs up, then logs back in', async () => {
  const c = client();
  let r = await c('/api/auth/email/request', { email: 'Ravi@Example.com' });
  assert.equal(r.status, 200);
  assert.equal(r.body.email, 'ravi@example.com');
  assert.equal(r.body.isNew, true);
  const code = r.body.demoCode;
  assert.match(code, /^\d{6}$/);
  assert.equal(t.mails.at(-1).to, 'ravi@example.com');
  assert.ok(t.mails.at(-1).text.includes(code));
  assert.equal((await c('/api/auth/email/request', { email: 'ravi@example.com' })).status, 429, 'resend cooldown');
  const wrong = code === '000000' ? '111111' : '000000';
  assert.equal((await c('/api/auth/email/verify', { email: 'ravi@example.com', code: wrong })).status, 401);
  r = await c('/api/auth/email/verify', { email: 'ravi@example.com', code, name: 'Ravi' });
  assert.equal(r.status, 201);
  assert.equal(r.body.user.name, 'Ravi');
  assert.deepEqual(r.body.user.via, ['email']);
  assert.equal((await c('/api/auth/email/verify', { email: 'ravi@example.com', code })).status, 400, 'code is single-use');
  await c('/api/auth/logout', {});
  assert.equal((await c('/api/me')).body.user, null);
  await t.db.query("UPDATE email_codes SET sent_at = 0");
  r = await t.emailLogin(c, 'ravi@example.com');
  assert.equal(r.status, 200);
  assert.equal(r.body.user.name, 'Ravi');
});

test('nobody can sign up or log in with an email they have not proved: password routes are gone', async () => {
  const c = client();
  assert.equal((await c('/api/auth/signup', { name: 'X', email: 'x@y.com', password: 'longenough' })).status, 410);
  assert.equal((await c('/api/auth/login', { email: 'ravi@example.com', password: 'longenough' })).status, 410);
  assert.equal((await c('/api/auth/email/request', { email: 'nope' })).status, 400);
  assert.equal((await c('/api/me')).body.user, null);
});

test('email code locks after five wrong tries', async () => {
  const c = client();
  const { body } = await c('/api/auth/email/request', { email: 'lock@example.com' });
  const wrong = body.demoCode === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) await c('/api/auth/email/verify', { email: 'lock@example.com', code: wrong });
  assert.equal((await c('/api/auth/email/verify', { email: 'lock@example.com', code: body.demoCode })).status, 429);
});

test('phone OTP: request, wrong code, right code, resend cooldown', async () => {
  const c = client();
  let r = await c('/api/auth/otp/request', { phone: '98765 43210' });
  assert.equal(r.status, 200);
  assert.equal(r.body.phone, '+919876543210');
  assert.equal(r.body.isNew, true);
  assert.match(r.body.demoCode, /^\d{6}$/);
  assert.ok(sent.at(-1).text.includes(r.body.demoCode));
  const code = r.body.demoCode;
  assert.equal((await c('/api/auth/otp/request', { phone: '9876543210' })).status, 429);
  const wrong = code === '000000' ? '111111' : '000000';
  r = await c('/api/auth/otp/verify', { phone: '+91 98765 43210', code: wrong });
  assert.equal(r.status, 401);
  r = await c('/api/auth/otp/verify', { phone: '9876543210', code, name: 'Meera' });
  assert.equal(r.status, 201);
  assert.equal(r.body.user.name, 'Meera');
  r = await c('/api/auth/otp/verify', { phone: '9876543210', code });
  assert.equal(r.status, 400, 'code is single-use');
});

test('OTP locks after five wrong tries', async () => {
  const c = client();
  const { body } = await c('/api/auth/otp/request', { phone: '+1 415 555 0100' });
  const wrong = body.demoCode === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) await c('/api/auth/otp/verify', { phone: '+14155550100', code: wrong });
  const r = await c('/api/auth/otp/verify', { phone: '+14155550100', code: body.demoCode });
  assert.equal(r.status, 429);
});

test('Google sign-in creates, then reuses, the account', async () => {
  const c = client();
  assert.equal((await c('/api/auth/google', { credential: 'forged' })).status, 401);
  let r = await c('/api/auth/google', { credential: 'good' });
  assert.equal(r.status, 201);
  assert.deepEqual(r.body.user.via, ['google']);
  r = await c('/api/auth/google', { credential: 'good' });
  assert.equal(r.status, 200);
  // proving the same address by email code reaches the same account
  r = await t.emailLogin(client(), 'asha@example.com');
  assert.equal(r.status, 200);
  assert.equal(r.body.user.id, (await c('/api/me')).body.user.id);
});

test('Google takes over an old unchecked password account and signs its sessions out', async () => {
  const squatter = client();
  const ins = await t.db.query("INSERT INTO users (name, email, password_hash) VALUES ('Squatter', 'neel@example.com', 'scrypt$00$00') RETURNING id");
  await t.db.query('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)', ['x'.repeat(64), ins.rows[0].id, Date.now() + 1e9]);
  const owner = client();
  const r = await owner('/api/auth/google', { credential: 'neel' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.user.via, ['google']);
  const row = (await t.db.query('SELECT password_hash, email_verified FROM users WHERE id = $1', [ins.rows[0].id])).rows[0];
  assert.equal(row.password_hash, null);
  assert.equal(row.email_verified, true);
  assert.equal((await t.db.query('SELECT 1 FROM sessions WHERE user_id = $1', [ins.rows[0].id])).rowCount, 1, 'only the new session');
  assert.equal((await squatter('/api/me')).body.user, null);
});

test('the browser learns the role of whoever is logged in', async () => {
  const c = client();
  await t.db.query("UPDATE email_codes SET sent_at = 0");
  await t.emailLogin(c, 'ravi@example.com');
  assert.equal((await c('/api/me')).body.user.role, 'learner');
});

test('delete my account removes the person and logs them out', async () => {
  const c = client();
  const r = await t.emailLogin(c, 'gone@example.com', 'Gone');
  assert.equal((await c('/api/auth/delete-account', {})).status, 400);
  assert.equal((await c('/api/auth/delete-account', { confirm: 'DELETE' })).status, 200);
  assert.equal((await c('/api/me')).body.user, null);
  assert.equal((await t.db.query('SELECT 1 FROM users WHERE id = $1', [r.body.user.id])).rowCount, 0);
  assert.equal((await client()('/api/auth/delete-account', { confirm: 'DELETE' })).status, 401);
});
