/**
 * Invite links look like  https://your-app/?join=<token>
 *
 * The token is the id of an /invites/{token} document. Knowing it is what
 * lets someone join, so it must be unguessable: 18 random bytes = 144 bits,
 * the same strength as a UUID or better.
 */

const TOKEN_RE = /^[A-Za-z0-9_-]{20,64}$/;

/** base64url-encodes bytes (URL safe: no +, / or =). */
function base64url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * A new random invite token (24 chars). crypto.getRandomValues is
 * cryptographically secure and, unlike randomUUID, also works on plain-http LAN testing.
 */
export function newInviteToken(
  random: (bytes: Uint8Array<ArrayBuffer>) => Uint8Array = (b) => crypto.getRandomValues(b),
): string {
  return base64url(random(new Uint8Array(18)));
}

export function isValidToken(token: string): boolean {
  return TOKEN_RE.test(token);
}

export function buildInviteUrl(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, '')}/?join=${encodeURIComponent(token)}`;
}

/** Pulls a valid token out of a URL (or a pasted link), else null. */
export function parseInviteToken(url: string): string | null {
  try {
    const token = new URL(url).searchParams.get('join');
    return token && isValidToken(token) ? token : null;
  } catch {
    return null;
  }
}

/** WhatsApp-ready invite text. Personal links name the person they're for. */
export function inviteMessage(opts: { groupName: string; url: string; forName?: string | null }): string {
  return opts.forName
    ? `Hi ${opts.forName}! Join our "${opts.groupName}" group on Hisaab to see and add expenses. This link is just for you:\n${opts.url}`
    : `Join our "${opts.groupName}" group on Hisaab to see and add shared expenses:\n${opts.url}`;
}
