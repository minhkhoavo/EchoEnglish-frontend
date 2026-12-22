import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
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
  Wand2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
import { useDiscoverPracticeMutation } from '../features/flashcard/services/practiceApi';
import type {
  DiscoverLevel,
  PracticeItem,
  PracticeMode,
} from '../features/flashcard/types/practice.types';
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

type Order = 'due' | 'random' | 'ai';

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
  {
    value: 'ai',
    label: 'AI picks',
    hint: 'The AI suggests new words for a topic you choose, with a sentence to translate. Save the ones you like as flashcards',
  },
];

const TOPICS = [
  'Business',
  'Office',
  'Travel',
  'Finance',
  'Technology',
  'Health',
];
const LEVELS: Array<{ value: DiscoverLevel; label: string }> = [
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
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
  const [topic, setTopic] = useState('');
  const [level, setLevel] = useState<DiscoverLevel>('medium');
  const [aiCount, setAiCount] = useState(5);
  const [discover, { isLoading: discovering }] = useDiscoverPracticeMutation();
  const [session, setSession] = useState<{
    cards: StudyCard[];
    record: boolean;
    seed?: PracticeItem[];
    mode?: PracticeMode;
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

  // AI-suggested words are saved into a real category.
  const realCategories = categories.filter(
    (c): c is Category & { _id: string } =>
      Boolean(c._id && c._id.trim() !== '')
  );
  const saveCategoryId =
    categoryId !== 'all' ? categoryId : (realCategories[0]?._id ?? '');

  const startDiscover = async () => {
    try {
      const res = await discover({
        topic: topic.trim() || undefined,
        level,
        count: aiCount,
      }).unwrap();
      const saveName =
        categories.find((c) => c._id === saveCategoryId)?.name ?? '';
      const cards = res.items.map(
        (it): StudyCard => ({
          _id: it.flashcardId,
          front: it.word.front,
          back: it.word.meaning,
          phonetic: it.word.phonetic || undefined,
          difficulty: 'Medium',
          level_memory: 0,
          reviewCount: 0,
          category: { _id: saveCategoryId, name: saveName },
        })
      );
      setSession({ cards, record: false, seed: res.items, mode: 'all' });
    } catch {
      toast.error(
        'The AI could not suggest words right now. Please try again in a minute.'
      );
    }
  };

  const startSession = () => {
    if (order === 'ai') {
      void startDiscover();
      return;
    }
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
    order === 'ai'
      ? realCategories.length > 0
        ? aiCount
        : 0
      : order === 'due'
        ? dueCards.length
        : Math.min(randomPool.length, limit);
  const startLoading =
    order === 'ai' ? discovering : order === 'due' ? isLoading : loadingAll;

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
              className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1"
            >
              {ORDERS.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={order === o.value}
                  data-testid={`order-${o.value}`}
                  onClick={() => {
                    setOrder(o.value);
                    if (o.value === 'ai' && categoryId === 'all') {
                      setCategoryId(realCategories[0]?._id ?? 'all');
                    }
                  }}
                  className={cn(
                    'min-h-11 whitespace-nowrap rounded-lg px-1 text-[13px] font-medium transition-colors sm:px-2 sm:text-sm',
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
              {order === 'ai' ? 'Save new words to' : 'Category'}
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger className="h-11 text-base">
                  <SelectValue placeholder="All categories" />
                </SelectTrigger>
                <SelectContent>
                  {order !== 'ai' && (
                    <SelectItem value="all">All categories</SelectItem>
                  )}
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
              {order === 'ai' ? 'New words' : 'Cards per session'}
              <Select
                value={String(order === 'ai' ? aiCount : limit)}
                onValueChange={(v) =>
                  order === 'ai' ? setAiCount(Number(v)) : setLimit(Number(v))
                }
              >
                <SelectTrigger className="h-11 text-base">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(order === 'ai' ? [3, 5, 8] : [10, 20, 50]).map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {n} {order === 'ai' ? 'words' : 'cards'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
          </div>

          {order === 'ai' && (
            <div className="space-y-3" data-testid="ai-picks-controls">
              <div className="space-y-1.5">
                <label
                  htmlFor="ai-topic"
                  className="flex items-center gap-1.5 text-sm font-medium"
                >
                  <Wand2 className="h-4 w-4 text-fuchsia-600" aria-hidden />
                  Topic{' '}
                  <span className="text-muted-foreground">(optional)</span>
                </label>
                <Input
                  id="ai-topic"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value.slice(0, 60))}
                  placeholder="e.g. job interview, airport, banking"
                  className="h-11 text-base md:text-base"
                  data-testid="ai-topic"
                />
                <div className="flex flex-wrap gap-2">
                  {TOPICS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTopic(topic === t ? '' : t)}
                      aria-pressed={topic === t}
                      data-testid={`topic-${t.toLowerCase()}`}
                      className={cn(
                        'min-h-9 rounded-full border px-3 text-sm transition-colors',
                        topic === t
                          ? 'border-fuchsia-400 bg-fuchsia-50 text-fuchsia-800'
                          : 'hover:bg-muted'
                      )}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              <div
                role="radiogroup"
                aria-label="Difficulty"
                className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1"
              >
                {LEVELS.map((l) => (
                  <button
                    key={l.value}
                    type="button"
                    role="radio"
                    aria-checked={level === l.value}
                    data-testid={`level-${l.value}`}
                    onClick={() => setLevel(l.value)}
                    className={cn(
                      'min-h-11 rounded-lg text-sm font-medium transition-colors',
                      level === l.value
                        ? 'bg-background text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Sentence practice mode */}
          {order !== 'ai' && (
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
          )}

          <Button
            type="button"
            size="lg"
            disabled={startLoading || startCount === 0}
            onClick={startSession}
            data-testid="start-session"
            className="h-14 w-full text-base font-semibold"
          >
            {isFetching || discovering || (order === 'random' && loadingAll) ? (
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            ) : (
              <Play className="mr-2 h-5 w-5" />
            )}
            {discovering
              ? 'Asking the AI…'
              : startCount === 0
                ? order === 'due'
                  ? 'No cards due'
                  : order === 'ai'
                    ? 'Create a category first'
                    : 'No cards to practise'
                : order === 'due'
                  ? `Start review (${startCount})`
                  : order === 'ai'
                    ? `Suggest ${startCount} new words`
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
          seedItems={session.seed}
          practiceMode={session.mode ?? mode}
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
