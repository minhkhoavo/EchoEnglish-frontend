import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpenCheck,
  Flame,
  Library,
  Loader2,
  PenLine,
  Play,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import {
  useGetDueFlashcardsQuery,
  useGetReviewStatisticsQuery,
} from '../features/vocabulary/services/reviewApi';
import {
  useGetCategoriesQuery,
  useGetFlashcardsQuery,
} from '../features/flashcard/services/flashcardApi';
import type { Category } from '../features/flashcard/types/flashcard.types';
import type { PracticeMode } from '../features/flashcard/types/practice.types';
import { StudySession } from '../features/flashcard/study/StudySession';
import { shuffle } from '../features/flashcard/study/studyPlan';
import type { StudyCard } from '../features/flashcard/study/studyPlan';

const MODE_KEY = 'echo.flashcard.practiceMode';

const MODES: Array<{ value: PracticeMode; label: string; hint: string }> = [
  { value: 'off', label: 'Off', hint: 'Classic flip cards only' },
  {
    value: 'new',
    label: 'New words',
    hint: 'Practise each new word in a sentence',
  },
  {
    value: 'all',
    label: 'All cards',
    hint: 'Translate a sentence for every card',
  },
];

type Order = 'due' | 'random';

const ORDERS: Array<{ value: Order; label: string; hint: string }> = [
  {
    value: 'due',
    label: 'Due cards',
    hint: 'Cards scheduled for review today',
  },
  {
    value: 'random',
    label: 'Random mix',
    hint: 'A random pick from your cards (free practice: your review schedule is not changed)',
  },
];

function readMode(): PracticeMode {
  try {
    const saved = localStorage.getItem(MODE_KEY);
    if (saved === 'off' || saved === 'new' || saved === 'all') return saved;
  } catch {
    /* storage unavailable (private mode) */
  }
  return 'new';
}

/**
 * Study hub: choose what to review and how, then start a full-screen
 * session. The hub itself is a simple single-column page that works from
 * 320px up.
 */
export default function ReviewPage() {
  const navigate = useNavigate();
  const [categoryId, setCategoryId] = useState('all');
  const [limit, setLimit] = useState(20);
  const [mode, setMode] = useState<PracticeMode>(readMode);
  const [order, setOrder] = useState<Order>('due');
  const [session, setSession] = useState<{
    cards: StudyCard[];
    record: boolean;
  } | null>(null);

  const { data: categories = [] } = useGetCategoriesQuery();
  const scope = categoryId === 'all' ? undefined : categoryId;
  const {
    data: due,
    isLoading,
    isFetching,
    refetch,
  } = useGetDueFlashcardsQuery({ limit, categoryId: scope });
  const { data: stats } = useGetReviewStatisticsQuery({ categoryId: scope });
  const { data: allCards = [], isLoading: loadingAll } = useGetFlashcardsQuery(
    undefined,
    { skip: order !== 'random' }
  );

  // Random mode draws from every card of the chosen category.
  const randomPool = useMemo(
    () =>
      allCards.filter((c) => {
        if (!scope) return true;
        const cat = c.category as unknown;
        const id =
          typeof cat === 'string' ? cat : (cat as { _id?: string })?._id;
        return id === scope;
      }),
    [allCards, scope]
  );

  useEffect(() => {
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch {
      /* ignore */
    }
  }, [mode]);

  const dueCards = due?.flashcards ?? [];
  const newCount = dueCards.filter(
    (c) => (c.reviewCount ?? 0) === 0 && (c.level_memory ?? 0) === 0
  ).length;

  const startSession = () => {
    if (order === 'due') {
      setSession({ cards: dueCards, record: true });
      return;
    }
    const categoryName = (id: string) =>
      categories.find((c) => c._id === id)?.name ?? '';
    const cards = shuffle(randomPool)
      .slice(0, limit)
      .map((c): StudyCard => {
        const raw = c as unknown as Record<string, unknown>;
        const cat = c.category as unknown;
        const catId =
          typeof cat === 'string' ? cat : (cat as { _id?: string })?._id;
        return {
          _id: c._id ?? '',
          front: c.front,
          back: c.back,
          difficulty: c.difficulty,
          level_memory: Number(raw.level_memory ?? 0),
          reviewCount: Number(raw.reviewCount ?? 0),
          source: c.source,
          phonetic: c.phonetic,
          category: catId
            ? { _id: catId, name: categoryName(catId) }
            : undefined,
        };
      })
      .filter((c) => c._id);
    setSession({ cards, record: false });
  };

  const startCount =
    order === 'due' ? dueCards.length : Math.min(randomPool.length, limit);
  const startLoading = order === 'due' ? isLoading : loadingAll;

  const closeSession = () => {
    setSession(null);
    void refetch();
  };

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 p-4 pb-28 sm:p-6 sm:pb-28">
      {/* Due summary */}
      <Card className="overflow-hidden rounded-2xl border-2">
        <CardHeader className="bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50 pb-4 dark:from-blue-950/40 dark:via-indigo-950/40 dark:to-purple-950/40">
          <CardTitle className="flex items-center gap-2 text-xl">
            <Flame className="h-5 w-5 text-orange-500" aria-hidden />
            Today’s review
          </CardTitle>
          <CardDescription>
            {isLoading
              ? 'Checking what is due…'
              : dueCards.length === 0
                ? 'Nothing due right now — nice work.'
                : `${dueCards.length} card${dueCards.length === 1 ? '' : 's'} ready${newCount > 0 ? ` · ${newCount} new` : ''}`}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5 pt-5">
          <dl className="grid grid-cols-3 gap-2 text-center">
            <Stat label="Due" value={stats?.dueForReview ?? '–'} />
            <Stat label="Total" value={stats?.total ?? '–'} />
            <Stat
              label="Mastered"
              value={stats ? `${Math.round(stats.percentMastered)}%` : '–'}
            />
          </dl>

          <fieldset className="space-y-2">
            <legend className="flex items-center gap-1.5 text-sm font-medium">
              <Shuffle className="h-4 w-4 text-blue-600" aria-hidden />
              What to study
            </legend>
            <div
              role="radiogroup"
              aria-label="What to study"
              className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1"
            >
              {ORDERS.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={order === o.value}
                  data-testid={`order-${o.value}`}
                  onClick={() => setOrder(o.value)}
                  className={cn(
                    'min-h-11 whitespace-nowrap rounded-lg px-2 text-sm font-medium transition-colors',
                    order === o.value
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {o.label}
                </button>
              ))}
            </div>
            <p
              className="text-xs text-muted-foreground"
              data-testid="order-hint"
            >
              {ORDERS.find((o) => o.value === order)?.hint}
            </p>
          </fieldset>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1.5 text-sm font-medium">
              Category
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger className="h-11 text-base">
                  <SelectValue placeholder="All categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All categories</SelectItem>
                  {categories
                    .filter((c): c is Category & { _id: string } =>
                      Boolean(c._id && c._id.trim() !== '')
                    )
                    .map((c) => (
                      <SelectItem key={c._id} value={c._id}>
                        {c.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </label>
            <label className="space-y-1.5 text-sm font-medium">
              Cards per session
              <Select
                value={String(limit)}
                onValueChange={(v) => setLimit(Number(v))}
              >
                <SelectTrigger className="h-11 text-base">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[10, 20, 50].map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {n} cards
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
          </div>

          {/* Sentence practice mode */}
          <fieldset className="space-y-2">
            <legend className="flex items-center gap-1.5 text-sm font-medium">
              <PenLine className="h-4 w-4 text-violet-600" aria-hidden />
              Sentence practice
              <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-violet-700">
                New
              </span>
            </legend>
            <div
              role="radiogroup"
              aria-label="Sentence practice"
              className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1"
            >
              {MODES.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  role="radio"
                  aria-checked={mode === m.value}
                  data-testid={`mode-${m.value}`}
                  onClick={() => setMode(m.value)}
                  className={cn(
                    'min-h-11 whitespace-nowrap rounded-lg px-1 text-[13px] font-medium transition-colors sm:px-2 sm:text-sm',
                    mode === m.value
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              {MODES.find((m) => m.value === mode)?.hint}
              {mode !== 'off' &&
                '. You get a Vietnamese sentence and type it in English using the word.'}
            </p>
          </fieldset>

          <Button
            type="button"
            size="lg"
            disabled={startLoading || startCount === 0}
            onClick={startSession}
            data-testid="start-session"
            className="h-14 w-full text-base font-semibold"
          >
            {isFetching || (order === 'random' && loadingAll) ? (
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            ) : (
              <Play className="mr-2 h-5 w-5" />
            )}
            {startCount === 0
              ? order === 'due'
                ? 'No cards due'
                : 'No cards to practise'
              : order === 'due'
                ? `Start review (${startCount})`
                : `Start random practice (${startCount})`}
          </Button>
        </CardContent>
      </Card>

      {order === 'due' && !isLoading && dueCards.length === 0 && (
        <Card className="rounded-2xl">
          <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
            <BookOpenCheck className="h-10 w-10 text-emerald-500" aria-hidden />
            <p className="text-sm text-muted-foreground">
              All caught up. Add more words to keep learning.
            </p>
            <Button
              variant="outline"
              className="h-11"
              onClick={() => navigate('/vocabulary')}
            >
              <Library className="mr-2 h-4 w-4" />
              Browse vocabulary library
            </Button>
          </CardContent>
        </Card>
      )}

      {session && (
        <StudySession
          cards={session.cards}
          recordProgress={session.record}
          practiceMode={mode}
          onClose={closeSession}
        />
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl border bg-card p-3">
      <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="text-xl font-bold">{value}</dd>
    </div>
  );
}
