const encoder = new TextEncoder();

export async function fingerprint(value: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signed = await crypto.subtle.sign('HMAC', key, encoder.encode(value));
  return Array.from(new Uint8Array(signed), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function passwordMatches(input: unknown, password: string, secret: string): Promise<boolean> {
  if (typeof input !== 'string' || input.length > 1024 || password.length < 12 || secret.length < 32) return false;
  const actual = await fingerprint(input, secret);
  const expected = await fingerprint(password, secret);
  let difference = 0;
  for (let i = 0; i < actual.length; i++) difference |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  return difference === 0;
}

export function validSessionToken(token: unknown): token is string {
  return typeof token === 'string' && /^[a-f0-9]{64}$/.test(token);
}

export function sessionIsCurrent(expiresAt: string | undefined, now = Date.now()): boolean {
  return typeof expiresAt === 'string' && Date.parse(expiresAt) > now;
}

export function newSessionToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
}