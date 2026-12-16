import { createContext, useContext } from 'react';
import { cx } from './styles';

// Muted ink tones (--tone-1…8 in index.css) that keep white initials ≥4.5:1 in both themes.
const TONES = 8;

/**
 * Per-group avatar info, provided once in App (works through portals):
 *  - tones: memberId → position in the group. Colours are assigned by
 *    position rather than by hashing the (random) id, so the first 8 people
 *    in a group always get distinct colours.
 *  - meId: my member id in this group (drawn in the accent colour).
 *  - photoOf: profile photo of a joined member, if they set one.
 */
export interface AvatarInfo {
  tones: Record<string, number>;
  meId: string | null;
  photoOf: (memberId: string) => string | null;
}

export const AvatarContext = createContext<AvatarInfo>({ tones: {}, meId: null, photoOf: () => null });

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Two initials; one at the smallest size, where avatars overlap in a stack. */
function initials(name: string, max: 1 | 2 = 2) {
  const parts = name.trim().split(/\s+/);
  const two = (parts[0]?.[0] ?? '?') + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '');
  return two.slice(0, max).toUpperCase();
}

const SIZES = {
  xs: 'size-6 text-xs',
  sm: 'size-7 text-xs',
  md: 'size-9 text-xs',
  lg: 'size-24 text-xl',
} as const;

/**
 * Profile photo if the person set one, otherwise initials. "You" always use
 * the accent colour so you can spot yourself instantly.
 * `photo` / `me` override the group context (e.g. for the account button).
 */
export function Avatar({
  id,
  name,
  size = 'md',
  photo,
  me,
}: {
  id: string;
  name: string;
  size?: keyof typeof SIZES;
  photo?: string | null;
  me?: boolean;
}) {
  const ctx = useContext(AvatarContext);
  const isMe = me ?? (ctx.meId !== null && id === ctx.meId);
  const src = photo !== undefined ? photo : ctx.photoOf(id);
  const cls = cx('inline-flex shrink-0 items-center justify-center rounded-full font-semibold', SIZES[size]);

  if (src) {
    return <img src={src} alt="" aria-hidden className={cx(cls, 'bg-surface-2 object-cover')} draggable={false} />;
  }

  const tone = ((ctx.tones[id] ?? hash(id)) % TONES) + 1;
  // The initials are drawn by CSS (::before), not written as text: a monogram is a picture of the
  // person, like the photo it stands in for. So a button holding an avatar is named by its own
  // label ("Members", "Your account"), and voice control and find-in-page aren't confused by "AM".
  return (
    <span
      aria-hidden
      data-initials={initials(name, size === 'xs' ? 1 : 2)}
      className={cx(cls, 'before:content-[attr(data-initials)]', isMe ? 'bg-accent text-accent-ink' : 'text-on-tone')}
      style={isMe ? undefined : { backgroundColor: `var(--tone-${tone})` }}
    />
  );
}
