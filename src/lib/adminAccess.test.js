import { expect, test } from 'bun:test';
import { fingerprint, passwordMatches, validSessionToken, sessionIsCurrent, newSessionToken } from '../../supabase/functions/manage-licenses/adminAccess';

const password = 'test-only-strong-password';
const secret = 'test-only-signing-secret-that-is-not-a-live-credential';

test('admin access requires the correct single password', async () => {
  expect(await passwordMatches(password, password, secret)).toBe(true);
  expect(await passwordMatches('wrong-password', password, secret)).toBe(false);
  expect(await passwordMatches('Y', password, secret)).toBe(false);
  expect(await passwordMatches('W', password, secret)).toBe(false);
});

test('an unset or short server password fails closed', async () => {
  expect(await passwordMatches('', '', secret)).toBe(false);
  expect(await passwordMatches('short', 'short', secret)).toBe(false);
});

test('the previous browser access flag is not a valid admin session', () => {
  expect(validSessionToken('true')).toBe(false);
  expect(validSessionToken(undefined)).toBe(false);
  expect(validSessionToken(newSessionToken())).toBe(true);
});

test('expired and malformed sessions cannot access admin controls', () => {
  const now = Date.parse('2026-12-01T07:27:00Z');
  expect(sessionIsCurrent('2026-12-01T08:27:00Z', now)).toBe(true);
  expect(sessionIsCurrent('2026-12-01T07:27:00Z', now)).toBe(false);
  expect(sessionIsCurrent('not-a-date', now)).toBe(false);
  expect(sessionIsCurrent(undefined, now)).toBe(false);
});

test('stored session fingerprints are bound to the server secret', async () => {
  const token = newSessionToken();
  expect(await fingerprint(token, secret)).not.toBe(token);
  expect(await fingerprint(token, secret)).not.toBe(await fingerprint(token, `${secret}-changed`));
});