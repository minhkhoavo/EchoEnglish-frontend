import { Fragment } from 'react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import type { PracticeChunk, PracticeItem } from '../types/practice.types';

interface SentenceChipsProps {
  item: PracticeItem;
  /** 0 = nothing shown, 1 = first letter + length, 2 = word revealed. */
  hintLevel: 0 | 1 | 2;
  word: string;
  onHint: (level: 1 | 2) => void;
  /** A word the learner tapped because they do not know it. */
  onCollect?: (chunk: PracticeChunk) => void;
}

/** "c _ _ _ _ _ _ t" style mask of the target word. */
export function maskWord(word: string, level: 0 | 1 | 2): string {
  if (level === 2) return word;
  return word
    .split(' ')
    .map((part) =>
      part
        .split('')
        .map((ch, i) => (i === 0 && level >= 1 ? ch : '_'))
        .join(' ')
    )
    .join('   ');
}

/**
 * The Vietnamese sentence split into meaningful chunks. Tapping a chunk opens
 * a popover with its English gloss (a popover, not a tooltip: tooltips need
 * hover and never open on touch screens). The chunk that carries the target
 * word is highlighted and shows the hint ladder instead of a gloss.
 */
export function SentenceChips({
  item,
  hintLevel,
  word,
  onHint,
  onCollect,
}: SentenceChipsProps) {
  if (item.chunks.length === 0) {
    return (
      <p
        className="text-xl font-medium leading-relaxed sm:text-2xl"
        data-testid="practice-sentence"
      >
        {item.vi}
      </p>
    );
  }

  return (
    <p
      className="text-xl font-medium leading-[2.4rem] sm:text-2xl sm:leading-[2.8rem]"
      data-testid="practice-sentence"
    >
      {item.chunks.map((chunk, i) => (
        <Fragment key={`${chunk.vi}-${i}`}>
          {i > 0 && ' '}
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                onClick={() => {
                  if (!chunk.isTarget && chunk.en) onCollect?.(chunk);
                }}
                data-testid={chunk.isTarget ? 'chunk-target' : 'chunk'}
                className={cn(
                  'inline rounded-lg px-1.5 py-0.5 text-left underline decoration-dotted decoration-2 underline-offset-4 transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  chunk.isTarget
                    ? 'bg-amber-100 text-amber-900 decoration-amber-500 dark:bg-amber-900/40 dark:text-amber-100'
                    : 'decoration-muted-foreground/50 hover:bg-muted'
                )}
              >
                {chunk.vi}
              </button>
            </PopoverTrigger>
            <PopoverContent
              side="top"
              // Above the full-screen study session (z-[60]); the default z-50 would
              // render the gloss underneath it.
              className="z-[70] w-64 max-w-[calc(100vw-2rem)] p-3 text-sm"
              data-testid="chunk-popover"
            >
              {chunk.isTarget ? (
                <div className="space-y-2">
                  <p className="font-semibold">Use the word you are learning</p>
                  <p
                    className="font-mono text-base tracking-wider"
                    data-testid="target-hint"
                  >
                    {hintLevel === 0
                      ? 'Tap a hint below'
                      : maskWord(word, hintLevel)}
                  </p>
                  <div className="flex gap-2">
                    {hintLevel < 1 && (
                      <button
                        type="button"
                        onClick={() => onHint(1)}
                        className="min-h-9 rounded-md border px-3 text-xs font-medium hover:bg-muted"
                      >
                        First letter
                      </button>
                    )}
                    {hintLevel < 2 && (
                      <button
                        type="button"
                        onClick={() => onHint(2)}
                        className="min-h-9 rounded-md border border-amber-300 px-3 text-xs font-medium text-amber-800 hover:bg-amber-50"
                      >
                        Show word
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-1">
                  <p>
                    <span className="font-semibold">{chunk.vi}</span>
                    <span className="text-muted-foreground"> → </span>
                    {chunk.en || '—'}
                  </p>
                  {chunk.en && onCollect && (
                    <p className="text-xs text-muted-foreground">
                      Added below — type it in your sentence.
                    </p>
                  )}
                </div>
              )}
            </PopoverContent>
          </Popover>
        </Fragment>
      ))}
    </p>
  );
}
