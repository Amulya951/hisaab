import { createContext, useContext } from 'react';
import { ME_ID } from '../../types';
import { cx } from './styles';

// Muted tones that read well on both themes with white initials.
const PALETTE = ['#2f6f8f', '#8f4f6f', '#6a5acd', '#a0522d', '#2e7d6b', '#8a6d1f', '#4f6fa8', '#9c4a4a'];

/**
 * memberId → position in the active group. Colours are assigned by position
 * rather than by hashing the (random) id, so the first 8 friends in a group
 * always get distinct colours. Provided once in App; works through portals.
 */
export const AvatarTones = createContext<Record<string, number>>({});

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '')).toUpperCase();
}

/** Initials avatar. "Me" always uses the brand lime so you can spot yourself instantly. */
export function Avatar({ id, name, size = 'md' }: { id: string; name: string; size?: 'xs' | 'sm' | 'md' }) {
  const tones = useContext(AvatarTones);
  const isMe = id === ME_ID;
  const tone = PALETTE[(tones[id] ?? hash(id)) % PALETTE.length];

  return (
    <span
      aria-hidden
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold',
        size === 'xs' ? 'size-6 text-[10px]' : size === 'sm' ? 'size-7 text-[11px]' : 'size-9 text-xs',
        isMe ? 'bg-lime text-brand-deep' : 'text-white',
      )}
      style={isMe ? undefined : { backgroundColor: tone }}
    >
      {initials(name)}
    </span>
  );
}
