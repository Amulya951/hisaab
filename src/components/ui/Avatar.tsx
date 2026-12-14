import { createContext, useContext } from 'react';
import { cx } from './styles';

// Muted tones that read well on both themes with white initials.
const PALETTE = ['#2f6f8f', '#8f4f6f', '#6a5acd', '#a0522d', '#2e7d6b', '#8a6d1f', '#4f6fa8', '#9c4a4a'];

/**
 * Per-group avatar info, provided once in App (works through portals):
 *  - tones: memberId → position in the group. Colours are assigned by
 *    position rather than by hashing the (random) id, so the first 8 people
 *    in a group always get distinct colours.
 *  - meId: my member id in this group (drawn in the brand lime).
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

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '')).toUpperCase();
}

const SIZES = {
  xs: 'size-6 text-[10px]',
  sm: 'size-7 text-[11px]',
  md: 'size-9 text-xs',
  lg: 'size-24 text-3xl',
} as const;

/**
 * Profile photo if the person set one, otherwise initials. "You" always use
 * the brand lime so you can spot yourself instantly.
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

  const tone = PALETTE[(ctx.tones[id] ?? hash(id)) % PALETTE.length];
  return (
    <span
      aria-hidden
      className={cx(cls, isMe ? 'bg-lime text-brand-deep' : 'text-white')}
      style={isMe ? undefined : { backgroundColor: tone }}
    >
      {initials(name)}
    </span>
  );
}
