import { useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import {
  Check,
  CheckCircle2,
  CircleDashed,
  Lightbulb,
  Loader2,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import {
  useCheckPracticeAnswerMutation,
  useGetPracticeFeedbackMutation,
} from '../services/practiceApi';
import type {
  PracticeCheckResult,
  PracticeFeedback,
  PracticeItem,
  PracticeVerdict,
} from '../types/practice.types';
import { SentenceChips, maskWord } from './SentenceChips';
import { StudyBody, StudyFooter } from './StudyLayout';
import { splitByWords } from './studyPlan';
import type { StudyCard } from './studyPlan';

interface TranslatePracticeProps {
  card: StudyCard;
  item: PracticeItem;
  submitting: boolean;
  onRate: (result: 'remember' | 'forgot', verdict: PracticeVerdict) => void;
  onSkip: () => void;
}

const VERDICT_STYLE: Record<
  PracticeVerdict,
  { title: string; className: string; Icon: typeof CheckCircle2 }
> = {
  correct: {
    title: 'Correct!',
    className:
      'border-emerald-300 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-100',
    Icon: CheckCircle2,
  },
  almost: {
    title: 'Almost there',
    className:
      'border-amber-300 bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-100',
    Icon: CircleDashed,
  },
  incorrect: {
    title: 'Not quite',
    className:
      'border-red-300 bg-red-50 text-red-900 dark:bg-red-950/50 dark:text-red-100',
    Icon: XCircle,
  },
};

function Highlighted({
  text,
  words,
  mode,
}: {
  text: string;
  words: string[];
  mode: 'exact' | 'prefix';
}) {
  const parts = splitByWords(text, words, mode);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <mark
            key={i}
            className="rounded bg-amber-200 px-0.5 text-inherit dark:bg-amber-700/60"
          >
            {part}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
}

/**
 * "Translate this Vietnamese sentence into English using the word you are
 * learning". Grading is instant and deterministic; AI feedback is opt-in.
 */
export function TranslatePractice({
  card,
  item,
  submitting,
  onRate,
  onSkip,
}: TranslatePracticeProps) {
  const [answer, setAnswer] = useState('');
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [result, setResult] = useState<PracticeCheckResult | null>(null);
  const [feedback, setFeedback] = useState<PracticeFeedback | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const [check, { isLoading: checking }] = useCheckPracticeAnswerMutation();
  const [askAi, { isLoading: askingAi }] = useGetPracticeFeedbackMutation();

  const revealed = hintLevel === 2;
  const trimmed = answer.trim();
  const canCheck = trimmed.length > 0 && !checking;

  const raiseHint = (level: 1 | 2) =>
    setHintLevel((prev) => (level > prev ? level : prev));

  const handleCheck = async () => {
    if (!canCheck) return;
    try {
      setResult(
        await check({
          itemId: item.itemId,
          answer: trimmed,
          revealedTarget: revealed,
        }).unwrap()
      );
    } catch {
      toast.error('Could not check your answer. Please try again.');
    }
  };

  const handleAskAi = async () => {
    try {
      setFeedback(
        await askAi({ itemId: item.itemId, answer: trimmed }).unwrap()
      );
    } catch {
      toast.error('AI feedback is unavailable right now. Try again later.');
    }
  };

  const handleKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      void handleCheck();
    }
  };

  // ───────────────────────── result view ─────────────────────────
  if (result) {
    const style = VERDICT_STYLE[result.verdict];
    const suggested = revealed ? 'forgot' : result.suggestedResult;
    const matched = (result.matchedForm ?? '').split(/\s+/);
    const otherAnswers = result.references.filter(
      (r) => r !== result.bestReference
    );

    return (
      <>
        <StudyBody className="gap-4">
          <div
            role="status"
            className={cn('rounded-2xl border p-4', style.className)}
            data-testid="practice-verdict"
            data-verdict={result.verdict}
          >
            <p className="flex items-center gap-2 text-lg font-semibold">
              <style.Icon className="h-5 w-5" aria-hidden />
              {style.title}
            </p>
            <p className="mt-1 text-sm">
              {result.targetMatch === 'none'
                ? `Try to use “${card.front}” in your sentence.`
                : result.verdict === 'correct'
                  ? `You used “${card.front}” correctly.`
                  : `You used “${card.front}”, but the rest differs from the model answer.`}
              {revealed && ' You revealed the word, so this counts as Forgot.'}
            </p>
          </div>

          <section aria-label="Your answer" className="space-y-1">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Your answer
            </h3>
            <p className="rounded-xl border bg-card p-3 text-base [overflow-wrap:anywhere]">
              <Highlighted text={trimmed} words={matched} mode="exact" />
            </p>
          </section>

          <section aria-label="Model answer" className="space-y-1">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Model answer
            </h3>
            <p
              className="rounded-xl border bg-card p-3 text-base [overflow-wrap:anywhere]"
              data-testid="model-answer"
            >
              <Highlighted
                text={result.bestReference}
                words={card.front.split(/\s+/)}
                mode="prefix"
              />
            </p>
            {otherAnswers.length > 0 && (
              <details className="text-sm text-muted-foreground">
                <summary className="cursor-pointer py-1">
                  Other accepted translations
                </summary>
                <ul className="list-disc space-y-1 pl-5 pt-1">
                  {otherAnswers.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </details>
            )}
          </section>

          {result.missingWords.length > 0 && (
            <section aria-label="Words to add" className="space-y-1">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Words you could add
              </h3>
              <ul className="flex flex-wrap gap-2">
                {result.missingWords.map((w) => (
                  <li
                    key={w}
                    className="rounded-full bg-muted px-3 py-1 text-sm"
                  >
                    {w}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {feedback ? (
            <section
              aria-label="AI feedback"
              className="space-y-2 rounded-2xl border border-violet-200 bg-violet-50 p-4 text-sm dark:border-violet-800 dark:bg-violet-950/40"
              data-testid="ai-feedback"
            >
              <h3 className="flex items-center gap-1 font-semibold text-violet-800 dark:text-violet-200">
                <Sparkles className="h-4 w-4" aria-hidden /> AI feedback
              </h3>
              <p className="whitespace-pre-line">{feedback.feedback}</p>
              {feedback.corrected && (
                <p className="font-medium">{feedback.corrected}</p>
              )}
            </section>
          ) : (
            <Button
              type="button"
              variant="outline"
              onClick={handleAskAi}
              disabled={askingAi}
              className="h-11 self-start"
            >
              {askingAi ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="mr-2 h-4 w-4" />
              )}
              Ask AI for feedback
            </Button>
          )}
        </StudyBody>

        <StudyFooter>
          <p className="mb-2 text-center text-xs text-muted-foreground">
            Suggested: {suggested === 'remember' ? 'Remember' : 'Forgot'} · you
            decide
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => onRate('forgot', result.verdict)}
              data-testid="rate-forgot"
              className={cn(
                'h-14 border-2 border-red-300 text-base font-semibold text-red-600 hover:bg-red-50',
                suggested === 'forgot' && 'ring-2 ring-red-400 ring-offset-2'
              )}
            >
              <X className="mr-2 h-5 w-5" /> Forgot
            </Button>
            <Button
              type="button"
              disabled={submitting}
              onClick={() => onRate('remember', result.verdict)}
              data-testid="rate-remember"
              className={cn(
                'h-14 bg-emerald-600 text-base font-semibold hover:bg-emerald-700',
                suggested === 'remember' &&
                  'ring-2 ring-emerald-500 ring-offset-2'
              )}
            >
              <Check className="mr-2 h-5 w-5" /> Remember
            </Button>
          </div>
        </StudyFooter>
      </>
    );
  }

  // ───────────────────────── input view ─────────────────────────
  const meaning =
    card.back.length > 70 ? `${card.back.slice(0, 67)}…` : card.back;

  return (
    <>
      <StudyBody className="gap-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Translate into English
        </p>

        <SentenceChips
          item={item}
          hintLevel={hintLevel}
          word={card.front}
          onHint={raiseHint}
        />

        <p
          className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100"
          data-testid="practice-cue"
        >
          Use the word that means <strong>“{meaning}”</strong>
          {hintLevel > 0 && (
            <>
              {' '}
              ·{' '}
              <span
                className="font-mono tracking-wider"
                data-testid="word-hint"
              >
                {maskWord(card.front, hintLevel)}
              </span>
            </>
          )}
        </p>

        {item.chunks.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Tap any underlined word for its meaning.
          </p>
        )}

        <div className="space-y-2">
          <label htmlFor="practice-answer" className="sr-only">
            Your English translation
          </label>
          <Textarea
            id="practice-answer"
            ref={inputRef}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            onKeyDown={handleKey}
            rows={4}
            placeholder="Type your English sentence…"
            autoCapitalize="sentences"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
            // 16px+ at every width (the base Textarea drops to 14px at `md`, which
            // iPads hit) stops iOS Safari from zooming the page on focus.
            className="min-h-28 resize-none text-base md:text-base"
            data-testid="practice-input"
          />
        </div>
      </StudyBody>

      <StudyFooter className="space-y-2">
        <div className="grid grid-cols-[1fr_auto] gap-3">
          <Button
            type="button"
            onClick={handleCheck}
            disabled={!canCheck}
            data-testid="practice-check"
            className="h-14 text-base font-semibold"
          >
            {checking ? (
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            ) : (
              <Check className="mr-2 h-5 w-5" />
            )}
            Check
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => raiseHint(hintLevel === 0 ? 1 : 2)}
            disabled={hintLevel === 2}
            aria-label={
              hintLevel === 0
                ? 'Hint: show first letter'
                : 'Hint: show the whole word'
            }
            data-testid="practice-hint"
            className="h-14 px-4"
          >
            <Lightbulb className="mr-1.5 h-5 w-5" />
            {hintLevel === 0 ? 'Hint' : hintLevel === 1 ? 'Reveal' : 'Shown'}
          </Button>
        </div>
        <button
          type="button"
          onClick={onSkip}
          className="mx-auto block min-h-10 px-3 text-sm text-muted-foreground underline-offset-4 hover:underline"
          data-testid="practice-skip"
        >
          Skip exercise · use the flashcard instead
        </button>
      </StudyFooter>
    </>
  );
}
