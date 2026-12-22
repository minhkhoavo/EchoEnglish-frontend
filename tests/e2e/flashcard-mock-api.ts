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

const DISCOVERED = [
  {
    itemId: 'd1',
    flashcardId: 'discover:d1',
    vi: 'Vui lòng gửi hoá đơn trước thứ Sáu.',
    chunks: [
      { vi: 'Vui lòng', en: 'please', isTarget: false },
      { vi: 'gửi', en: 'send', isTarget: false },
      { vi: 'hoá đơn', en: 'invoice', isTarget: true },
      { vi: 'trước thứ Sáu.', en: 'before friday', isTarget: false },
    ],
    targetHint: { firstLetter: 'i', length: 7, words: 1 },
    word: { front: 'invoice', meaning: 'hoá đơn', phonetic: '/ˈɪnvɔɪs/' },
  },
  {
    itemId: 'd2',
    flashcardId: 'discover:d2',
    vi: 'Mức thuế quan mới sẽ có hiệu lực từ tháng sau.',
    chunks: [],
    targetHint: { firstLetter: 't', length: 6, words: 1 },
    word: { front: 'tariff', meaning: 'thuế quan', phonetic: '' },
  },
];

const WORD_BY_ITEM: Record<string, string> = {
  p1: 'contract',
  p2: 'negotiate',
  d1: 'invoice',
  d2: 'tariff',
};

export interface ApiCalls {
  submits: Array<{ flashcardId: string; result: string }>;
  checks: Array<{ itemId: string; answer: string; revealedTarget: boolean }>;
  sentenceRequests: string[][];
  /** POST /flashcards/ bodies (flashcards added from tapped words). */
  created: Array<Record<string, unknown>>;
  aiChecks: number;
  discovers: Array<Record<string, unknown>>;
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
    created: [],
    aiChecks: 0,
    discovers: [],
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
      if (method === 'POST') {
        calls.created.push(body);
        return ok(route, { _id: 'new1', ...body });
      }
      return ok(
        route,
        [
          ...DUE_CARDS,
          // Not due: only the random mode can reach these.
          card({
            _id: 'k4',
            front: 'invoice',
            back: 'hoá đơn',
            level_memory: 3,
            reviewCount: 5,
            nextReviewDate: '2027-06-01T00:00:00Z',
          }),
          card({
            _id: 'k5',
            front: 'supplier',
            back: 'nhà cung cấp',
            level_memory: 3,
            reviewCount: 5,
            nextReviewDate: '2027-06-01T00:00:00Z',
          }),
        ].map((c) => ({
          ...c,
          category: 'c1',
          tags: ['toeic'],
          isAIGenerated: false,
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T00:00:00Z',
        }))
      );
    }
    if (path === '/flashcards/practice/discover') {
      calls.discovers.push(body);
      if (opts.aiDown) {
        return route.fulfill({
          status: 503,
          contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*' },
          body: JSON.stringify({ message: 'unavailable' }),
        });
      }
      return ok(route, { items: DISCOVERED.slice(0, body.count ?? 5) });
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
      calls.aiChecks += 1;
      const p1 = body.itemId === 'p1';
      const word = WORD_BY_ITEM[body.itemId] ?? 'contract';
      const answer = String(body.answer);
      const hasWord = answer.toLowerCase().includes(word);
      const modelAnswer = p1
        ? 'The company signed a new contract yesterday.'
        : `A sentence that uses ${word}.`;
      if (!hasWord) {
        return ok(route, {
          verdict: 'incorrect',
          usedTarget: false,
          score: 18,
          feedback: `Câu dịch đúng ý nhưng bạn chưa dùng từ “${word}”.`,
          strengths: ['Dùng đúng thì quá khứ "signed".'],
          mistakes: [
            {
              type: 'missing',
              wrong: '',
              correct: word,
              explanation: `Bài tập yêu cầu dùng từ “${word}”.`,
            },
          ],
          corrected: modelAnswer,
          modelAnswer,
          suggestedResult: 'forgot',
        });
      }
      if (/^company/i.test(answer)) {
        return ok(route, {
          verdict: 'almost',
          usedTarget: true,
          score: 68,
          feedback: 'Đúng ý và dùng đúng từ, nhưng thiếu mạo từ.',
          strengths: [`Dùng đúng từ “${word}”.`],
          mistakes: [
            {
              type: 'grammar',
              wrong: 'Company',
              correct: 'The company',
              explanation: 'Danh từ đếm được số ít cần mạo từ "the".',
            },
          ],
          corrected: 'The company signed a new contract yesterday.',
          modelAnswer,
          suggestedResult: body.revealedTarget ? 'forgot' : 'remember',
        });
      }
      return ok(route, {
        verdict: 'correct',
        usedTarget: true,
        score: 96,
        feedback: 'Câu dịch chính xác và tự nhiên.',
        strengths: [`Dùng đúng từ “${word}”.`, 'Thì quá khứ đơn chính xác.'],
        mistakes: [],
        corrected: answer,
        modelAnswer,
        suggestedResult: body.revealedTarget ? 'forgot' : 'remember',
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
