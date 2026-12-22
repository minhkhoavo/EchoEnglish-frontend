import { useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import {
  ArrowRight,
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
import { useCheckPracticeAnswerMutation } from '../services/practiceApi';
import type {
  PracticeChunk,
  PracticeCheckResult,
  PracticeItem,
  PracticeVerdict,
} from '../types/practice.types';
import { SentenceChips, maskWord } from './SentenceChips';
import { StudyBody, StudyFooter } from './StudyLayout';
import { SaveWordButton, WordTray } from './WordTray';
import { splitByPhrases, splitByWords } from './studyPlan';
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

const MISTAKE_LABEL: Record<string, string> = {
  grammar: 'Grammar',
  word_choice: 'Word choice',
  spelling: 'Spelling',
  missing: 'Missing',
  naturalness: 'Naturalness',
};

function Highlighted({
  text,
  words,
  mode,
  tone = 'target',
}: {
  text: string;
  words: string[];
  mode: 'exact' | 'prefix' | 'phrase';
  tone?: 'target' | 'wrong';
}) {
  const parts =
    mode === 'phrase'
      ? splitByPhrases(text, words)
      : splitByWords(text, words, mode);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <mark
            key={i}
            className={cn(
              'rounded px-0.5 text-inherit',
              tone === 'wrong'
                ? 'bg-red-200 underline decoration-red-500 decoration-wavy dark:bg-red-900/60'
                : 'bg-amber-200 dark:bg-amber-700/60'
            )}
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
 * learning". The AI grades the sentence and explains it (in Vietnamese).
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
  // Words the learner tapped because they do not know them.
  const [collected, setCollected] = useState<PracticeChunk[]>([]);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const [check, { isLoading: checking }] = useCheckPracticeAnswerMutation();

  const revealed = hintLevel === 2;
  const trimmed = answer.trim();
  const canCheck = trimmed.length > 0 && !checking;

  const collect = (chunk: PracticeChunk) =>
    setCollected((prev) =>
      prev.some((w) => w.en === chunk.en) ? prev : [...prev, chunk]
    );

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
      toast.error(
        'The AI could not check your answer right now. Try again, or skip this exercise.'
      );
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
    const wordParts = card.front.split(/\s+/);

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
              {!result.usedTarget
                ? `Try to use “${card.front}” in your sentence.`
                : result.verdict === 'correct'
                  ? `You used “${card.front}” correctly.`
                  : `You used “${card.front}” — see the notes below.`}
              {revealed && ' You revealed the word, so this counts as Forgot.'}
            </p>
          </div>

          <section
            aria-label="AI feedback"
            className="space-y-2 rounded-2xl border border-violet-200 bg-violet-50 p-4 text-sm dark:border-violet-800 dark:bg-violet-950/40"
            data-testid="ai-feedback"
          >
            <h3 className="flex items-center gap-1 font-semibold text-violet-800 dark:text-violet-200">
              <Sparkles className="h-4 w-4" aria-hidden /> AI feedback
              <span
                className="ml-auto rounded-full bg-violet-200 px-2 py-0.5 text-xs font-bold text-violet-900 dark:bg-violet-800 dark:text-violet-100"
                data-testid="practice-score"
              >
                {result.score}/100
              </span>
            </h3>
            <p className="whitespace-pre-line [overflow-wrap:anywhere]">
              {result.feedback}
            </p>
          </section>

          {result.strengths.length > 0 && (
            <section
              aria-label="What you got right"
              className="space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm dark:border-emerald-900 dark:bg-emerald-950/40"
              data-testid="practice-strengths"
            >
              <h3 className="flex items-center gap-1 font-semibold text-emerald-800 dark:text-emerald-200">
                <CheckCircle2 className="h-4 w-4" aria-hidden /> What you got
                right
              </h3>
              <ul className="list-disc space-y-1 pl-5 [overflow-wrap:anywhere]">
                {result.strengths.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </section>
          )}

          {result.mistakes.length > 0 && (
            <section
              aria-label="What to fix"
              className="space-y-2"
              data-testid="practice-mistakes"
            >
              <h3 className="flex items-center gap-1 text-sm font-semibold text-red-700 dark:text-red-300">
                <XCircle className="h-4 w-4" aria-hidden /> What to fix (
                {result.mistakes.length})
              </h3>
              <ul className="space-y-2">
                {result.mistakes.map((m, i) => (
                  <li
                    key={`${m.wrong}-${m.correct}-${i}`}
                    className="space-y-1.5 rounded-2xl border border-red-200 bg-red-50 p-3 text-sm dark:border-red-900 dark:bg-red-950/40"
                    data-testid="practice-mistake"
                  >
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="rounded-full bg-red-200 px-2 py-0.5 text-[11px] font-semibold uppercase text-red-900 dark:bg-red-800 dark:text-red-100">
                        {MISTAKE_LABEL[m.type] ?? 'Note'}
                      </span>
                      {m.wrong && (
                        <span className="font-medium text-red-700 line-through decoration-2 dark:text-red-300">
                          {m.wrong}
                        </span>
                      )}
                      {m.wrong && m.correct && (
                        <ArrowRight
                          className="h-4 w-4 text-muted-foreground"
                          aria-label="should be"
                        />
                      )}
                      {m.correct && (
                        <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                          {m.wrong ? m.correct : `Add: ${m.correct}`}
                        </span>
                      )}
                    </p>
                    <p className="[overflow-wrap:anywhere]">{m.explanation}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-label="Your answer" className="space-y-1">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Your answer
            </h3>
            <p
              className="rounded-xl border bg-card p-3 text-base [overflow-wrap:anywhere]"
              data-testid="your-answer"
            >
              <Highlighted
                text={trimmed}
                words={result.mistakes.map((m) => m.wrong)}
                mode="phrase"
                tone="wrong"
              />
            </p>
          </section>

          {result.corrected && (
            <section aria-label="Improved sentence" className="space-y-1">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Improved sentence
              </h3>
              <p
                className="rounded-xl border bg-card p-3 text-base [overflow-wrap:anywhere]"
                data-testid="corrected-answer"
              >
                <Highlighted
                  text={result.corrected}
                  words={wordParts}
                  mode="prefix"
                />
              </p>
            </section>
          )}

          {result.modelAnswer && result.modelAnswer !== result.corrected && (
            <section aria-label="Model answer" className="space-y-1">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Example translation
              </h3>
              <p
                className="rounded-xl border bg-card p-3 text-base [overflow-wrap:anywhere]"
                data-testid="model-answer"
              >
                <Highlighted
                  text={result.modelAnswer}
                  words={wordParts}
                  mode="prefix"
                />
              </p>
            </section>
          )}

          {card._id.startsWith('discover:') && (
            <SaveWordButton
              front={card.front}
              back={card.back}
              phonetic={card.phonetic}
              categoryId={card.category?._id}
            />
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
          onCollect={collect}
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

        <WordTray
          words={collected}
          categoryId={card.category?._id}
          onRemove={(w) =>
            setCollected((prev) => prev.filter((x) => x.en !== w.en))
          }
        />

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
            {checking ? 'Checking with AI…' : 'Check'}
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
