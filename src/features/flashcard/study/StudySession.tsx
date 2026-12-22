import { useCallback, useEffect, useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  ArrowRight,
  Check,
  Loader2,
  PenLine,
  RefreshCw,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useSpeechSynthesis } from '@/hooks/useSpeechSynthesis';
import { useSubmitReviewMutation } from '@/features/vocabulary/services/reviewApi';
import type {
  PracticeItem,
  PracticeMode,
  PracticeVerdict,
} from '../types/practice.types';
import { FlipCard } from './FlipCard';
import { StudyBody, StudyFooter } from './StudyLayout';
import { TranslatePractice } from './TranslatePractice';
import { usePracticeItems } from './usePracticeItems';
import {
  emptyStats,
  openingPhase,
  requeueAfterMiss,
  wantsPractice,
  type Phase,
  type QueueEntry,
  type StudyCard,
} from './studyPlan';

interface StudySessionProps {
  cards: StudyCard[];
  practiceMode: PracticeMode;
  /**
   * false = free practice (random mix): ratings are not sent to the review
   * scheduler, so practising ahead never distorts the spaced-repetition plan.
   */
  recordProgress?: boolean;
  /** Prepared exercises for AI-suggested words (keyed by their card id). */
  seedItems?: PracticeItem[];
  onClose: () => void;
}

/** Stop waiting for an exercise and fall back to the classic flip. */
const GIVE_UP_MS = 12_000;

/**
 * Full-screen study session. A dialog gives focus trapping, Escape-to-close
 * and body scroll lock for free; the fixed `dvh` column keeps the action bar
 * pinned above browser chrome and the home indicator on phones.
 *
 * Every rating is saved immediately, so leaving at any time loses nothing.
 */
export function StudySession({
  cards,
  practiceMode,
  recordProgress = true,
  seedItems,
  onClose,
}: StudySessionProps) {
  const [queue, setQueue] = useState<QueueEntry[]>(() =>
    cards.map((card) => ({ card, again: false }))
  );
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [override, setOverride] = useState<{
    index: number;
    phase: Phase;
  } | null>(null);
  const [gaveUp, setGaveUp] = useState<number | null>(null);
  const [stats, setStats] = useState(emptyStats);

  const [submitReview, { isLoading: submitting }] = useSubmitReviewMutation();
  const { speak } = useSpeechSynthesis();
  const { items, status } = usePracticeItems(
    queue,
    index,
    practiceMode,
    true,
    seedItems
  );

  const finished = index >= queue.length;
  const entry = finished ? undefined : queue[index];
  const cardStatus = entry ? status.get(entry.card._id) : undefined;

  const needsExercise =
    !!entry && !entry.again && wantsPractice(entry.card, practiceMode);
  const waiting =
    needsExercise &&
    gaveUp !== index &&
    (cardStatus === undefined || cardStatus === 'pending');

  // Full-screen: let global CSS hide floating widgets (chatbot button).
  useEffect(() => {
    document.body.dataset.immersive = 'true';
    return () => {
      delete document.body.dataset.immersive;
    };
  }, []);

  // Don't let a slow exercise hold the learner hostage.
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setTimeout(() => setGaveUp(index), GIVE_UP_MS);
    return () => window.clearTimeout(timer);
  }, [waiting, index]);

  const phase: Phase | null = useMemo(() => {
    if (!entry || waiting) return null;
    if (override?.index === index) return override.phase;
    return openingPhase(
      entry,
      practiceMode,
      gaveUp === index ? 'unavailable' : cardStatus
    );
  }, [entry, waiting, override, index, practiceMode, gaveUp, cardStatus]);

  const item = entry ? items.get(entry.card._id) : undefined;

  const advance = useCallback(() => {
    setIndex((i) => i + 1);
    setFlipped(false);
  }, []);

  const rate = useCallback(
    async (result: 'remember' | 'forgot', verdict?: PracticeVerdict) => {
      if (!entry || submitting) return;
      if (!entry.again && recordProgress) {
        try {
          await submitReview({
            flashcardId: entry.card._id,
            result,
          }).unwrap();
        } catch {
          toast.error('Failed to save review result');
          return;
        }
      }
      setStats((s) => ({
        remembered:
          s.remembered + (!entry.again && result === 'remember' ? 1 : 0),
        forgot: s.forgot + (!entry.again && result === 'forgot' ? 1 : 0),
        practiced: s.practiced + (verdict ? 1 : 0),
        practiceCorrect: s.practiceCorrect + (verdict === 'correct' ? 1 : 0),
      }));
      if (result === 'forgot') {
        setQueue((q) => requeueAfterMiss(q, entry));
      }
      advance();
    },
    [entry, submitting, submitReview, advance, recordProgress]
  );

  // Desktop shortcuts: Space flips, ←/→ (or 1/2) rate once the card is open.
  useEffect(() => {
    if (!entry || (phase !== 'flip' && phase !== 'learn')) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === ' ' && el?.getAttribute('role') !== 'button') {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (phase === 'flip' && flipped) {
        if (e.key === 'ArrowLeft' || e.key === '1') void rate('forgot');
        if (e.key === 'ArrowRight' || e.key === '2') void rate('remember');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [entry, phase, flipped, rate]);

  const total = queue.length;
  const progress = total === 0 ? 0 : Math.min((index / total) * 100, 100);

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Content
          data-testid="study-session"
          onOpenAutoFocus={(e) => e.preventDefault()}
          className="fixed inset-0 z-[60] flex h-dvh w-screen flex-col bg-background outline-none"
        >
          <Dialog.Title className="sr-only">
            Flashcard study session
          </Dialog.Title>
          <Dialog.Description className="sr-only">
            Review your due flashcards. Press Escape to leave; your progress is
            saved after every card.
          </Dialog.Description>

          {/* Header */}
          <header className="shrink-0 border-b px-2 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-4">
            <div className="mx-auto flex w-full max-w-xl items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onClose}
                aria-label="End session"
                className="h-11 w-11 shrink-0"
              >
                <X className="h-5 w-5" />
              </Button>
              <div className="min-w-0 flex-1">
                <Progress value={progress} className="h-2" />
              </div>
              <span
                className="w-14 shrink-0 text-right text-sm tabular-nums text-muted-foreground"
                data-testid="study-counter"
              >
                {Math.min(index + 1, total)}/{total}
              </span>
            </div>
          </header>

          {/* Body */}
          {finished ? (
            <Summary
              stats={stats}
              onDone={onClose}
              hasPractice={practiceMode !== 'off'}
              recorded={recordProgress}
            />
          ) : waiting || !entry || !phase ? (
            <Waiting
              onSkip={() => setGaveUp(index)}
              cardFront={entry?.card.front}
            />
          ) : phase === 'translate' && item ? (
            <TranslatePractice
              key={`${index}-${item.itemId}`}
              card={entry.card}
              item={item}
              submitting={submitting}
              onRate={(result, verdict) => void rate(result, verdict)}
              onSkip={() => {
                setOverride({ index, phase: 'flip' });
                setFlipped(false);
              }}
            />
          ) : (
            <>
              <StudyBody center className="gap-4">
                {entry.again && (
                  <p className="text-center text-sm font-medium text-amber-600">
                    Another try — this one won’t change your schedule
                  </p>
                )}
                {phase === 'learn' && (
                  <p className="text-center text-sm font-medium text-primary">
                    New word · look at it, then practise it in a sentence
                  </p>
                )}
                <FlipCard
                  key={`${index}-${entry.card._id}`}
                  card={entry.card}
                  flipped={flipped}
                  onFlip={() => setFlipped((f) => !f)}
                  onSpeak={() => speak(entry.card.front)}
                  onSwipe={
                    phase === 'flip'
                      ? (dir) =>
                          void rate(dir === 'right' ? 'remember' : 'forgot')
                      : undefined
                  }
                />
              </StudyBody>

              <StudyFooter>
                {!flipped ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setFlipped(true)}
                    data-testid="show-answer"
                    className="h-14 w-full border-2 text-base font-semibold"
                  >
                    <RefreshCw className="mr-2 h-5 w-5" /> Show answer
                  </Button>
                ) : phase === 'learn' ? (
                  <Button
                    type="button"
                    onClick={() => setOverride({ index, phase: 'translate' })}
                    data-testid="start-practice"
                    className="h-14 w-full text-base font-semibold"
                  >
                    <PenLine className="mr-2 h-5 w-5" /> Practise in a sentence
                    <ArrowRight className="ml-2 h-5 w-5" />
                  </Button>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={submitting}
                      onClick={() => void rate('forgot')}
                      data-testid="rate-forgot"
                      className="h-14 border-2 border-red-300 text-base font-semibold text-red-600 hover:bg-red-50"
                    >
                      <X className="mr-2 h-5 w-5" /> Forgot
                    </Button>
                    <Button
                      type="button"
                      disabled={submitting}
                      onClick={() => void rate('remember')}
                      data-testid="rate-remember"
                      className="h-14 bg-emerald-600 text-base font-semibold hover:bg-emerald-700"
                    >
                      <Check className="mr-2 h-5 w-5" /> Remember
                    </Button>
                  </div>
                )}
              </StudyFooter>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Waiting({
  onSkip,
  cardFront,
}: {
  onSkip: () => void;
  cardFront?: string;
}) {
  return (
    <div
      className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center"
      role="status"
      data-testid="practice-loading"
    >
      <Loader2 className="h-10 w-10 animate-spin text-primary" />
      <div>
        <p className="text-lg font-semibold">Preparing your sentence…</p>
        {cardFront && (
          <p className="text-sm text-muted-foreground">for “{cardFront}”</p>
        )}
      </div>
      <Button type="button" variant="ghost" onClick={onSkip}>
        Skip · use the flashcard
      </Button>
    </div>
  );
}

function Summary({
  stats,
  onDone,
  hasPractice,
  recorded,
}: {
  stats: ReturnType<typeof emptyStats>;
  onDone: () => void;
  hasPractice: boolean;
  recorded: boolean;
}) {
  const reviewed = stats.remembered + stats.forgot;
  const accuracy =
    reviewed === 0 ? 0 : Math.round((stats.remembered / reviewed) * 100);
  return (
    <>
      <StudyBody center className="items-center gap-6 text-center">
        <div className="text-5xl" aria-hidden>
          {accuracy >= 70 ? '🎉' : '💪'}
        </div>
        <div>
          <h2 className="text-2xl font-bold" data-testid="summary-title">
            Session complete
          </h2>
          <p className="text-muted-foreground">
            {reviewed} card{reviewed === 1 ? '' : 's'} reviewed · {accuracy}%
            remembered
          </p>
          {!recorded && (
            <p
              className="mt-1 text-xs text-muted-foreground"
              data-testid="summary-free-practice"
            >
              Free practice: your review schedule was not changed.
            </p>
          )}
        </div>
        <dl className="grid w-full grid-cols-2 gap-3">
          <div className="rounded-2xl border bg-emerald-50 p-4 dark:bg-emerald-950/40">
            <dt className="text-xs uppercase tracking-wide text-muted-foreground">
              Remembered
            </dt>
            <dd className="text-3xl font-bold text-emerald-700 dark:text-emerald-300">
              {stats.remembered}
            </dd>
          </div>
          <div className="rounded-2xl border bg-red-50 p-4 dark:bg-red-950/40">
            <dt className="text-xs uppercase tracking-wide text-muted-foreground">
              Forgot
            </dt>
            <dd className="text-3xl font-bold text-red-700 dark:text-red-300">
              {stats.forgot}
            </dd>
          </div>
          {hasPractice && stats.practiced > 0 && (
            <div className="col-span-2 rounded-2xl border bg-violet-50 p-4 dark:bg-violet-950/40">
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                Sentences translated correctly
              </dt>
              <dd className="text-3xl font-bold text-violet-700 dark:text-violet-300">
                {stats.practiceCorrect}/{stats.practiced}
              </dd>
            </div>
          )}
        </dl>
      </StudyBody>
      <StudyFooter>
        <Button
          type="button"
          onClick={onDone}
          data-testid="summary-done"
          className="h-14 w-full text-base font-semibold"
        >
          Done
        </Button>
      </StudyFooter>
    </>
  );
}
