import type { KeyboardEvent } from 'react';
import { Volume2, Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useSwipe } from './useSwipe';
import type { StudyCard } from './studyPlan';

interface FlipCardProps {
  card: StudyCard;
  flipped: boolean;
  onFlip: () => void;
  onSpeak: () => void;
  /** Swipe to rate is only offered once the answer is visible. */
  onSwipe?: (direction: 'left' | 'right') => void;
}

const SWIPE_THRESHOLD = 90;

/**
 * Flashcard with a 3D flip. Tap / Enter / Space flips it; once flipped, a
 * horizontal swipe rates it (left = forgot, right = remember). Both faces are
 * always laid out so the card height never jumps.
 */
export function FlipCard({
  card,
  flipped,
  onFlip,
  onSpeak,
  onSwipe,
}: FlipCardProps) {
  const swipe = useSwipe({
    enabled: flipped && !!onSwipe,
    threshold: SWIPE_THRESHOLD,
    onCommit: (dir) => onSwipe?.(dir),
  });

  const progress = Math.min(Math.abs(swipe.dx) / SWIPE_THRESHOLD, 1);
  const direction = swipe.dx > 0 ? 'right' : 'left';

  const handleClick = () => {
    if (swipe.consumeDrag()) return;
    onFlip();
  };

  const handleKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onFlip();
    }
  };

  const categoryName =
    card.category && typeof card.category === 'object'
      ? card.category.name
      : undefined;

  return (
    <div
      className="relative mx-auto w-full max-w-xl select-none"
      style={{ perspective: '1200px' }}
    >
      {/* Swipe feedback behind the card */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 flex items-center justify-between px-6"
      >
        <span
          className="flex items-center gap-1 text-sm font-semibold text-red-500"
          style={{ opacity: direction === 'left' ? progress : 0 }}
        >
          <X className="h-5 w-5" /> Forgot
        </span>
        <span
          className="flex items-center gap-1 text-sm font-semibold text-emerald-500"
          style={{ opacity: direction === 'right' ? progress : 0 }}
        >
          Remember <Check className="h-5 w-5" />
        </span>
      </div>

      <div
        role="button"
        tabIndex={0}
        aria-pressed={flipped}
        aria-label={
          flipped
            ? `${card.front}: ${card.back}. Press to show the word again`
            : `${card.front}. Press to reveal the meaning`
        }
        data-testid="flip-card"
        data-flipped={flipped}
        onClick={handleClick}
        onKeyDown={handleKey}
        {...swipe.bind}
        className={cn(
          'relative h-[clamp(240px,46dvh,400px)] w-full cursor-pointer rounded-3xl outline-none',
          'focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
          !swipe.dragging &&
            'transition-transform duration-300 motion-reduce:transition-none'
        )}
        style={{
          touchAction: 'pan-y',
          transform: swipe.dragging
            ? `translateX(${swipe.dx}px) rotate(${swipe.dx / 28}deg)`
            : undefined,
        }}
      >
        <div
          className={cn(
            'absolute inset-0 transition-transform duration-500 ease-out motion-reduce:transition-none'
          )}
          style={{
            transformStyle: 'preserve-3d',
            transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
          }}
        >
          {/* Front: the English word */}
          <div
            aria-hidden={flipped}
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-3xl border bg-card p-6 text-center shadow-lg [backface-visibility:hidden]"
          >
            {categoryName && (
              <span className="absolute left-4 top-4 max-w-[60%] truncate rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
                {categoryName}
              </span>
            )}
            <p className="max-w-full text-4xl font-bold leading-tight text-primary [overflow-wrap:anywhere] sm:text-5xl">
              {card.front}
            </p>
            {card.phonetic && (
              <p className="text-base text-muted-foreground">{card.phonetic}</p>
            )}
            <SpeakButton onSpeak={onSpeak} label={`Pronounce ${card.front}`} />
            <p className="absolute bottom-4 text-xs text-muted-foreground">
              Tap to reveal
            </p>
          </div>

          {/* Back: the meaning */}
          <div
            aria-hidden={!flipped}
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-y-auto rounded-3xl border bg-emerald-50 p-6 text-center shadow-lg [backface-visibility:hidden] dark:bg-emerald-950/60"
            style={{ transform: 'rotateY(180deg)' }}
          >
            <p className="text-sm font-medium text-muted-foreground">
              {card.front}
            </p>
            <p className="max-w-full text-2xl font-semibold leading-snug text-emerald-800 [overflow-wrap:anywhere] dark:text-emerald-200 sm:text-3xl">
              {card.back}
            </p>
            {onSwipe && (
              <p className="absolute bottom-4 text-xs text-muted-foreground">
                Swipe to rate · or use the buttons
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function SpeakButton({
  onSpeak,
  label,
}: {
  onSpeak: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onSpeak();
      }}
      // Keep the press from starting a swipe or flipping the card.
      onPointerDown={(e) => e.stopPropagation()}
      className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary transition-colors hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <Volume2 className="h-5 w-5" />
    </button>
  );
}
