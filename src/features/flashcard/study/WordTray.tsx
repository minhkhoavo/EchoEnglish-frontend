import { useState } from 'react';
import { Check, Loader2, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { useCreateFlashcardMutation } from '../services/flashcardApi';
import type { PracticeChunk } from '../types/practice.types';

interface WordTrayProps {
  words: PracticeChunk[];
  /** Category the new flashcards go into (the current card's). */
  categoryId?: string;
  onRemove: (chunk: PracticeChunk) => void;
}

/**
 * Words the learner tapped because they did not know them. Instead of giving
 * up on the whole sentence for one missing word, the English is listed here
 * to type along, and can be saved as a flashcard in one tap.
 */
export function WordTray({ words, categoryId, onRemove }: WordTrayProps) {
  const [create] = useCreateFlashcardMutation();
  const [saving, setSaving] = useState<ReadonlySet<string>>(new Set());
  const [saved, setSaved] = useState<ReadonlySet<string>>(new Set());

  if (words.length === 0) return null;

  const save = async (chunk: PracticeChunk) => {
    const key = chunk.en;
    if (saving.has(key) || saved.has(key)) return;
    if (!categoryId) {
      toast.error('Open the Flashcards tab to pick a category first.');
      return;
    }
    setSaving((s) => new Set(s).add(key));
    try {
      await create({
        front: chunk.en,
        back: chunk.vi,
        category: categoryId,
        difficulty: 'Medium',
        tags: ['sentence-practice'],
        isAIGenerated: true,
      }).unwrap();
      setSaved((s) => new Set(s).add(key));
      toast.success(`Saved “${chunk.en}” as a flashcard`);
    } catch {
      toast.error('Could not save the flashcard. Please try again.');
    } finally {
      setSaving((s) => {
        const next = new Set(s);
        next.delete(key);
        return next;
      });
    }
  };

  return (
    <section
      aria-label="Words you looked up"
      className="space-y-2 rounded-2xl border border-sky-200 bg-sky-50 p-3 dark:border-sky-900 dark:bg-sky-950/40"
      data-testid="word-tray"
    >
      <h3 className="text-xs font-semibold uppercase tracking-wide text-sky-800 dark:text-sky-200">
        Words to use
      </h3>
      <ul className="space-y-2">
        {words.map((w) => {
          const isSaved = saved.has(w.en);
          const isSaving = saving.has(w.en);
          return (
            <li
              key={w.en}
              className="flex items-center gap-2 rounded-xl bg-background p-2 pl-3"
              data-testid="tray-word"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-semibold [overflow-wrap:anywhere]">
                  {w.en}
                </p>
                <p className="truncate text-xs text-muted-foreground">{w.vi}</p>
              </div>
              <button
                type="button"
                onClick={() => void save(w)}
                disabled={isSaved || isSaving}
                data-testid="tray-add-flashcard"
                aria-label={
                  isSaved
                    ? `${w.en} saved as flashcard`
                    : `Add ${w.en} as flashcard`
                }
                className={cn(
                  'inline-flex min-h-11 items-center gap-1 rounded-lg border px-3 text-xs font-medium transition-colors',
                  isSaved
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                    : 'hover:bg-muted'
                )}
              >
                {isSaving ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : isSaved ? (
                  <Check className="h-4 w-4" aria-hidden />
                ) : (
                  <Plus className="h-4 w-4" aria-hidden />
                )}
                {isSaved ? 'Saved' : 'Flashcard'}
              </button>
              <button
                type="button"
                onClick={() => onRemove(w)}
                aria-label={`Remove ${w.en}`}
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Save an AI-suggested word as a real flashcard. */
export function SaveWordButton({
  front,
  back,
  phonetic,
  categoryId,
}: {
  front: string;
  back: string;
  phonetic?: string;
  categoryId?: string;
}) {
  const [create, { isLoading }] = useCreateFlashcardMutation();
  const [saved, setSaved] = useState(false);

  const save = async () => {
    if (saved || isLoading) return;
    if (!categoryId) {
      toast.error('Pick a category first.');
      return;
    }
    try {
      await create({
        front,
        back,
        phonetic: phonetic || undefined,
        category: categoryId,
        difficulty: 'Medium',
        tags: ['ai-picks'],
        isAIGenerated: true,
      }).unwrap();
      setSaved(true);
      toast.success(`Saved “${front}” as a flashcard`);
    } catch {
      toast.error('Could not save the flashcard. Please try again.');
    }
  };

  return (
    <button
      type="button"
      onClick={() => void save()}
      disabled={saved || isLoading}
      data-testid="save-discovered-word"
      className={cn(
        'inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-xl border px-4 text-sm font-medium transition-colors',
        saved
          ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
          : 'hover:bg-muted'
      )}
    >
      {isLoading ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      ) : saved ? (
        <Check className="h-4 w-4" aria-hidden />
      ) : (
        <Plus className="h-4 w-4" aria-hidden />
      )}
      {saved ? `“${front}” saved` : `Save “${front}” as flashcard`}
    </button>
  );
}
