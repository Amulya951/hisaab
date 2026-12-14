import { copyText } from './clipboard';

/**
 * Shares an invite. On phones this opens the system share sheet (WhatsApp is
 * one tap away); on computers it copies the message instead.
 */
export async function shareText(text: string): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  const phoneLike = window.matchMedia?.('(pointer: coarse)').matches;
  if (phoneLike && typeof navigator.share === 'function') {
    try {
      await navigator.share({ text });
      return 'shared';
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return 'cancelled';
      // fall back to copying
    }
  }
  return (await copyText(text)) ? 'copied' : 'failed';
}
