import type { Flashcard } from '@/features/vocabulary/types/review.types';
import type { PracticeMode } from '../types/practice.types';

export type StudyCard = Flashcard;

/** A card in the session queue. `again` entries are in-session re-tries. */
export interface QueueEntry {
  card: StudyCard;
  /**
   * Re-queued after a miss: shown again for practice only. The scheduler has
   * already recorded the miss, so it must not be submitted a second time.
   */
  again: boolean;
}

export type Phase = 'learn' | 'flip' | 'translate';

export type PracticeStatus = 'pending' | 'ready' | 'unavailable';

export const isNewCard = (card: StudyCard) =>
  (card.reviewCount ?? 0) === 0 && (card.level_memory ?? 0) === 0;

/** Does this mode want the translate exercise for this card? */
export function wantsPractice(card: StudyCard, mode: PracticeMode): boolean {
  if (mode === 'off') return false;
  if (mode === 'all') return true;
  return isNewCard(card);
}

/**
 * Which step opens a card.
 * - new card with an exercise: learn it first, then translate it
 * - known card with an exercise: translate cold - producing the word from its
 *   meaning is the strongest recall test, so no peeking at the card first
 * - anything else (practice off, no exercise, re-try): the classic flip
 */
export function openingPhase(
  entry: QueueEntry,
  mode: PracticeMode,
  status: PracticeStatus | undefined
): Phase {
  if (entry.again || status !== 'ready' || !wantsPractice(entry.card, mode)) {
    return 'flip';
  }
  return isNewCard(entry.card) ? 'learn' : 'translate';
}

/** Ids of the next cards (from `from`) that still need an exercise. */
export function idsToPrefetch(
  queue: QueueEntry[],
  from: number,
  mode: PracticeMode,
  known: ReadonlyMap<string, PracticeStatus>,
  batch = 10
): string[] {
  const ids: string[] = [];
  for (let i = from; i < queue.length && ids.length < batch; i++) {
    const { card, again } = queue[i];
    if (again || known.has(card._id) || !wantsPractice(card, mode)) continue;
    ids.push(card._id);
  }
  return ids;
}

/** Cards a miss sends to the back of the queue (once). */
export function requeueAfterMiss(
  queue: QueueEntry[],
  entry: QueueEntry
): QueueEntry[] {
  if (entry.again) return queue;
  return [...queue, { card: entry.card, again: true }];
}

export interface SessionStats {
  remembered: number;
  forgot: number;
  practiced: number;
  practiceCorrect: number;
}

export const emptyStats = (): SessionStats => ({
  remembered: 0,
  forgot: 0,
  practiced: 0,
  practiceCorrect: 0,
});

/** Escape a string for use inside a RegExp. */
export const escapeRegExp = (s: string) =>
  s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Split `text` into [plain, match, plain, match, ...] so matches can be
 * wrapped in <mark>. `exact` matches whole words; `prefix` also matches their
 * inflections ("contra" -> contract, contracts, contracted). Purely visual.
 */
export function splitByWords(
  text: string,
  words: string[],
  mode: 'exact' | 'prefix'
): string[] {
  const cleaned = words
    .map((w) => w.trim())
    .filter(Boolean)
    .map((w) =>
      mode === 'prefix' && w.length > 4 ? w.slice(0, w.length - 2) : w
    )
    .map(escapeRegExp);
  if (!cleaned.length) return [text];
  const tail = mode === 'prefix' ? "[A-Za-z']*" : '';
  const boundary = mode === 'prefix' ? '' : '\\b';
  const pattern = new RegExp(
    `\\b((?:${cleaned.join('|')})${tail})${boundary}`,
    'gi'
  );
  return text.split(pattern);
}

/**
 * Split `text` around exact phrases (case-insensitive, longest first) so they
 * can be wrapped in <mark>: [plain, match, plain, match, ...]. Used to point
 * at the words the AI says are wrong.
 */
export function splitByPhrases(text: string, phrases: string[]): string[] {
  const cleaned = [...new Set(phrases.map((p) => p.trim()).filter(Boolean))]
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp);
  if (!cleaned.length) return [text];
  return text.split(new RegExp(`(${cleaned.join('|')})`, 'gi'));
}

/** Fisher-Yates; returns a new array. */
export function shuffle<T>(items: readonly T[], random = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
