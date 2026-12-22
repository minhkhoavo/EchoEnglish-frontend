import { useCallback, useEffect, useRef, useState } from 'react';
import { useGetPracticeSentencesMutation } from '../services/practiceApi';
import type { PracticeItem, PracticeMode } from '../types/practice.types';
import {
  idsToPrefetch,
  type PracticeStatus,
  type QueueEntry,
} from './studyPlan';

/** Don't make the learner wait longer than this for an exercise. */
const WAIT_MS = 12_000;
/** Fetch the next batch once the learner is this close to the end of one. */
const LOOKAHEAD = 4;

/**
 * Fetches translate exercises for upcoming cards in batches (one request,
 * at most one LLM call, per batch) and keeps them ready so the session never
 * stalls. Failure is silent by design: the card just falls back to the
 * classic flip.
 */
export function usePracticeItems(
  queue: QueueEntry[],
  index: number,
  mode: PracticeMode,
  active: boolean,
  /** Exercises that are already prepared (AI picks): no fetching needed. */
  seed: readonly PracticeItem[] = []
) {
  const [fetchSentences] = useGetPracticeSentencesMutation();
  const [items, setItems] = useState<ReadonlyMap<string, PracticeItem>>(
    () => new Map(seed.map((i) => [i.flashcardId, i]))
  );
  const [status, setStatus] = useState<ReadonlyMap<string, PracticeStatus>>(
    () => new Map(seed.map((i) => [i.flashcardId, 'ready' as const]))
  );
  const inFlight = useRef(false);
  const statusRef = useRef(status);
  statusRef.current = status;

  const settle = useCallback((ids: string[], found: PracticeItem[]) => {
    setItems((prev) => {
      const next = new Map(prev);
      found.forEach((item) => next.set(item.flashcardId, item));
      return next;
    });
    setStatus((prev) => {
      const next = new Map(prev);
      const ready = new Set(found.map((i) => i.flashcardId));
      ids.forEach((id) =>
        next.set(id, ready.has(id) ? 'ready' : 'unavailable')
      );
      return next;
    });
  }, []);

  useEffect(() => {
    if (!active || mode === 'off' || inFlight.current) return;
    // Look ahead: when the not-yet-fetched window gets short, fetch more.
    const ids = idsToPrefetch(queue, index, mode, statusRef.current);
    if (ids.length === 0) return;
    const known = statusRef.current;
    const upcoming = queue
      .slice(index, index + LOOKAHEAD)
      .some(
        (e) => !e.again && !known.has(e.card._id) && ids.includes(e.card._id)
      );
    if (known.size > 0 && !upcoming) return;

    inFlight.current = true;
    setStatus((prev) => {
      const next = new Map(prev);
      ids.forEach((id) => next.set(id, 'pending'));
      return next;
    });
    const timer = window.setTimeout(() => {
      // Give up waiting (a late response still fills the map for later cards).
      setStatus((prev) => {
        const next = new Map(prev);
        ids.forEach((id) => {
          if (next.get(id) === 'pending') next.set(id, 'unavailable');
        });
        return next;
      });
    }, WAIT_MS);

    fetchSentences({ flashcardIds: ids })
      .unwrap()
      .then((res) => settle(ids, res.items))
      .catch(() => settle(ids, []))
      .finally(() => {
        window.clearTimeout(timer);
        inFlight.current = false;
      });
  }, [active, mode, queue, index, fetchSentences, settle]);

  return { items, status };
}
