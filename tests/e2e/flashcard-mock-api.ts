import type { Locator, Page, Route } from '@playwright/test';

const API = 'http://localhost:8001';

const card = (over: Record<string, unknown>) => ({
  difficulty: 'Medium',
  nextReviewDate: new Date().toISOString(),
  category: { _id: 'c1', name: 'Business', color: '#3B82F6' },
  ...over,
});

export const DUE_CARDS = [
  card({
    _id: 'k1',
    front: 'contract',
    back: 'hợp đồng',
    phonetic: '/ˈkɒntrækt/',
    level_memory: 0,
    reviewCount: 0,
  }),
  card({
    _id: 'k2',
    front: 'negotiate',
    back: 'đàm phán, thương lượng',
    level_memory: 2,
    reviewCount: 3,
  }),
  card({
    _id: 'k3',
    front: 'deadline',
    back: 'hạn chót',
    level_memory: 1,
    reviewCount: 1,
  }),
];

const PRACTICE_ITEMS = [
  {
    itemId: 'p1',
    flashcardId: 'k1',
    vi: 'Công ty đã ký hợp đồng mới hôm qua.',
    chunks: [
      { vi: 'Công ty', en: 'the company', isTarget: false },
      { vi: 'đã ký', en: 'signed', isTarget: false },
      { vi: 'hợp đồng', en: 'contract', isTarget: true },
      { vi: 'mới', en: 'new', isTarget: false },
      { vi: 'hôm qua.', en: 'yesterday', isTarget: false },
    ],
    targetHint: { firstLetter: 'c', length: 8, words: 1 },
  },
  {
    itemId: 'p2',
    flashcardId: 'k2',
    vi: 'Chúng tôi cần đàm phán giá với nhà cung cấp.',
    chunks: [],
    targetHint: { firstLetter: 'n', length: 9, words: 1 },
  },
];

export interface ApiCalls {
  submits: Array<{ flashcardId: string; result: string }>;
  checks: Array<{ itemId: string; answer: string; revealedTarget: boolean }>;
  sentenceRequests: string[][];
  feedbackRequests: number;
}

const ok = (route: Route, data: unknown) =>
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify({ message: 'ok', data }),
  });

/** Mocks every endpoint the flashcard pages use and records the writes. */
export async function mockFlashcardApi(
  page: Page,
  opts: { aiDown?: boolean } = {}
): Promise<ApiCalls> {
  const calls: ApiCalls = {
    submits: [],
    checks: [],
    sentenceRequests: [],
    feedbackRequests: 0,
  };

  await page.route(`${API}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const method = req.method();
    if (method === 'OPTIONS') {
      return route.fulfill({
        status: 204,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-headers': '*',
          'access-control-allow-methods': '*',
        },
      });
    }
    const body = req.postDataJSON?.() ?? {};

    if (path === '/reviews/due') {
      return ok(route, { flashcards: DUE_CARDS, count: DUE_CARDS.length });
    }
    if (path === '/reviews/statistics') {
      return ok(route, {
        total: 42,
        byLevel: {
          level0: 3,
          level1: 8,
          level2: 10,
          level3: 9,
          level4: 6,
          level5: 6,
        },
        dueForReview: 3,
        percentMastered: 14.3,
        recommendedDaily: 10,
      });
    }
    if (path === '/reviews/submit') {
      calls.submits.push(body);
      return ok(route, { _id: body.flashcardId, level_memory: 1 });
    }
    if (path === '/flashcards/categories') {
      return ok(route, [
        { _id: 'c1', name: 'Business', color: '#3B82F6', flashcardCount: 3 },
        { _id: 'c2', name: 'Travel', color: '#10B981', flashcardCount: 0 },
      ]);
    }
    if (path === '/flashcards/' || path === '/flashcards') {
      return ok(
        route,
        DUE_CARDS.map((c) => ({
          ...c,
          category: 'c1',
          tags: ['toeic'],
          isAIGenerated: false,
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T00:00:00Z',
        }))
      );
    }
    if (path === '/flashcards/practice/sentences') {
      calls.sentenceRequests.push(body.flashcardIds);
      if (opts.aiDown) {
        return ok(route, { items: [], unavailable: body.flashcardIds });
      }
      const items = PRACTICE_ITEMS.filter((i) =>
        body.flashcardIds.includes(i.flashcardId)
      );
      return ok(route, {
        items,
        unavailable: body.flashcardIds.filter(
          (id: string) => !items.some((i) => i.flashcardId === id)
        ),
      });
    }
    if (path === '/flashcards/practice/check') {
      calls.checks.push(body);
      const word = body.itemId === 'p1' ? 'contract' : 'negotiate';
      const hasWord = String(body.answer).toLowerCase().includes(word);
      const long = String(body.answer).split(/\s+/).length >= 3;
      const verdict = hasWord ? (long ? 'correct' : 'almost') : 'incorrect';
      return ok(route, {
        verdict,
        score: hasWord ? 0.8 : 0.2,
        targetMatch: hasWord ? 'exact' : 'none',
        matchedForm: hasWord ? word : undefined,
        bestReference:
          body.itemId === 'p1'
            ? 'The company signed a new contract yesterday.'
            : 'We need to negotiate the price with the supplier.',
        references: [
          body.itemId === 'p1'
            ? 'The company signed a new contract yesterday.'
            : 'We need to negotiate the price with the supplier.',
          'Our firm signed the new contract yesterday.',
        ],
        missingWords: hasWord ? [] : ['company', 'signed'],
        answerTokenCount: String(body.answer).split(/\s+/).length,
        suggestedResult:
          hasWord && !body.revealedTarget ? 'remember' : 'forgot',
      });
    }
    if (path === '/flashcards/practice/feedback') {
      calls.feedbackRequests += 1;
      return ok(route, {
        feedback: 'Câu của bạn đúng ý.\n- Thêm "the" trước "contract".',
        corrected: 'The company signed the contract yesterday.',
      });
    }
    // Unmocked endpoints (header credits, notifications…) behave like a
    // missing route: the app already handles an error response gracefully,
    // whereas a fake empty payload would crash components expecting arrays.
    return route.fulfill({
      status: 404,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ message: 'not mocked' }),
    });
  });

  return calls;
}

/** Reject if the page can be scrolled sideways (a classic mobile bug). */
export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return doc.scrollWidth - doc.clientWidth;
  });
  if (overflow > 1) {
    throw new Error(`Page overflows horizontally by ${overflow}px`);
  }
}

/**
 * `toBeVisible()` is true for an element that is painted underneath another.
 * Hit-test the centre of the locator and require that the topmost element at
 * that point belongs to it (a popover hidden behind the study dialog fails).
 */
export async function expectOnTop(locator: Locator) {
  const covered = await locator.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const hit = document.elementFromPoint(
      box.left + box.width / 2,
      box.top + box.height / 2
    );
    return !hit || !el.contains(hit);
  });
  if (covered) {
    throw new Error('Element is covered by another element (z-index?)');
  }
}
