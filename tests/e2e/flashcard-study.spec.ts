import { expect, test } from '@playwright/test';
import {
  expectNoHorizontalOverflow,
  expectOnTop,
  mockFlashcardApi,
} from './flashcard-mock-api';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('accessToken', 'test-token');
    localStorage.setItem('echo.flashcard.practiceMode', 'off');
  });
});

test.describe('study hub', () => {
  test('fits the screen and starts a session', async ({ page }, info) => {
    await mockFlashcardApi(page);
    await page.goto('/flashcards?tab=review');
    await expect(page.getByTestId('start-session')).toBeEnabled();
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: `test-results/shots/${info.project.name}-hub.png`,
    });
  });
});

test.describe('random mode', () => {
  test('practises a random mix of all cards without touching the schedule', async ({
    page,
  }, info) => {
    const calls = await mockFlashcardApi(page);
    await page.goto('/flashcards?tab=review');
    await expect(page.getByTestId('order-hint')).toContainText('scheduled');

    await page.getByTestId('order-random').click();
    await expect(page.getByTestId('order-hint')).toContainText('not changed');
    // 5 cards exist, 3 of them due: random mode reaches all of them.
    await expect(page.getByTestId('start-session')).toContainText('(5)');
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: `test-results/shots/${info.project.name}-hub-random.png`,
    });

    await page.getByTestId('start-session').click();
    for (let n = 0; n < 5; n++) {
      await page.getByTestId('show-answer').click();
      await page.getByTestId('rate-remember').click();
    }
    await expect(page.getByTestId('summary-title')).toBeVisible();
    await expect(page.getByTestId('summary-free-practice')).toBeVisible();
    // Free practice: nothing is sent to the review scheduler.
    expect(calls.submits).toEqual([]);
  });

  test('can be narrowed to one category', async ({ page }) => {
    await mockFlashcardApi(page);
    await page.goto('/flashcards?tab=review');
    await page.getByTestId('order-random').click();
    await page.getByRole('combobox').first().click();
    await page.getByRole('option', { name: 'Travel' }).click();
    // The mock has no Travel cards.
    await expect(page.getByTestId('start-session')).toBeDisabled();
    await expect(page.getByTestId('start-session')).toContainText(
      'No cards to practise'
    );
  });
});

test.describe('AI picks (new words from the AI)', () => {
  test('AI suggests words for a topic, grades the sentence, saves the word', async ({
    page,
  }, info) => {
    const calls = await mockFlashcardApi(page);
    await page.goto('/flashcards?tab=review');

    await page.getByTestId('order-ai').click();
    await expect(page.getByTestId('order-hint')).toContainText('suggests new');
    await expect(page.getByTestId('ai-picks-controls')).toBeVisible();
    // Sentence practice is implied, so its switch is gone.
    await expect(page.getByTestId('mode-new')).toHaveCount(0);
    await page.getByTestId('topic-finance').click();
    await page.getByTestId('level-hard').click();
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: `test-results/shots/${info.project.name}-hub-ai.png`,
    });
    await expect(page.getByTestId('start-session')).toContainText(
      'Suggest 5 new words'
    );
    await page.getByTestId('start-session').click();

    await expect
      .poll(() => calls.discovers[0])
      .toEqual({ topic: 'Finance', level: 'hard', count: 5 });

    // The suggested word opens as a new card, then the sentence exercise.
    await expect(page.getByTestId('study-counter')).toHaveText('1/2');
    await page.getByTestId('show-answer').click();
    await expect(page.getByTestId('flip-card')).toContainText('invoice');
    await page.getByTestId('start-practice').click();
    await expect(page.getByTestId('practice-sentence')).toContainText(
      'hoá đơn'
    );
    await page
      .getByTestId('practice-input')
      .fill('Please send the invoice before Friday');
    await page.getByTestId('practice-check').click();
    await expect(page.getByTestId('practice-verdict')).toHaveAttribute(
      'data-verdict',
      'correct'
    );
    await expect.poll(() => calls.checks[0].itemId).toBe('d1');

    // The suggestion can be kept as a real flashcard (in the chosen category).
    await page.getByTestId('save-discovered-word').click();
    await expect(page.getByTestId('save-discovered-word')).toContainText(
      'saved'
    );
    await expect
      .poll(() => calls.created[0])
      .toMatchObject({
        front: 'invoice',
        back: 'hoá đơn',
        category: 'c1',
        phonetic: '/ˈɪnvɔɪs/',
      });

    // Free practice: nothing goes to the review scheduler.
    await page.getByTestId('rate-remember').click();
    expect(calls.submits).toEqual([]);
    await expect(page.getByTestId('study-counter')).toHaveText('2/2');
  });

  test('a failing AI shows a message and keeps the hub usable', async ({
    page,
  }) => {
    await mockFlashcardApi(page, { aiDown: true });
    await page.goto('/flashcards?tab=review');
    await page.getByTestId('order-ai').click();
    await page.getByTestId('start-session').click();
    await expect(page.getByText('could not suggest words')).toBeVisible();
    await expect(page.getByTestId('start-session')).toBeEnabled();
    await expect(page.getByTestId('study-session')).toHaveCount(0);
  });
});

test.describe('classic flip session', () => {
  test('flip, rate with buttons, finish and see the summary', async ({
    page,
  }, info) => {
    const calls = await mockFlashcardApi(page);
    await page.goto('/flashcards?tab=review');
    await page.getByTestId('start-session').click();

    const session = page.getByTestId('study-session');
    await expect(session).toBeVisible();
    await expect(page.getByTestId('study-counter')).toHaveText('1/3');

    await expect(page.getByTestId('flip-card')).toHaveAttribute(
      'data-flipped',
      'false'
    );
    await page.getByTestId('show-answer').click();
    await expect(page.getByTestId('flip-card')).toHaveAttribute(
      'data-flipped',
      'true'
    );
    await page.screenshot({
      path: `test-results/shots/${info.project.name}-flip-back.png`,
    });

    await page.getByTestId('rate-remember').click();
    await expect(page.getByTestId('study-counter')).toHaveText('2/3');
    await expect
      .poll(() => calls.submits)
      .toEqual([{ flashcardId: 'k1', result: 'remember' }]);

    await page.getByTestId('show-answer').click();
    await page.getByTestId('rate-forgot').click();
    await expect
      .poll(() => calls.submits[1])
      .toEqual({ flashcardId: 'k2', result: 'forgot' });

    await page.getByTestId('show-answer').click();
    await page.getByTestId('rate-remember').click();

    // The forgotten card comes back once for practice (not re-scheduled).
    await expect(page.getByText('Another try')).toBeVisible();
    await page.getByTestId('show-answer').click();
    await page.getByTestId('rate-remember').click();
    await expect.poll(() => calls.submits).toHaveLength(3);

    await expect(page.getByTestId('summary-title')).toBeVisible();
    await page.screenshot({
      path: `test-results/shots/${info.project.name}-summary.png`,
    });
    await page.getByTestId('summary-done').click();
    await expect(session).toBeHidden();
  });

  test('swiping a flipped card rates it', async ({ page }, info) => {
    test.skip(info.project.name === 'desktop', 'touch gesture');
    const calls = await mockFlashcardApi(page);
    await page.goto('/flashcards?tab=review');
    await page.getByTestId('start-session').click();
    await page.getByTestId('show-answer').click();

    const box = await page.getByTestId('flip-card').boundingBox();
    if (!box) throw new Error('card not laid out');
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width / 2, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 60, y, { steps: 5 });
    await page.mouse.move(box.x + box.width / 2 + 160, y, { steps: 5 });
    await page.mouse.up();

    await expect(page.getByTestId('study-counter')).toHaveText('2/3');
    await expect
      .poll(() => calls.submits[0])
      .toEqual({ flashcardId: 'k1', result: 'remember' });
  });
});

test.describe('translate-with-the-word practice', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem('echo.flashcard.practiceMode', 'new')
    );
  });

  test('new word: learn, translate, get graded, rate', async ({
    page,
  }, info) => {
    const calls = await mockFlashcardApi(page);
    await page.goto('/flashcards?tab=review');
    await page.getByTestId('start-session').click();

    // New card opens in "learn": see the word, then move on to the sentence.
    await page.getByTestId('show-answer').click();
    await page.getByTestId('start-practice').click();

    const sentence = page.getByTestId('practice-sentence');
    await expect(sentence).toContainText('Công ty đã ký hợp đồng mới');
    await expectNoHorizontalOverflow(page);

    // Tapping a chunk shows its gloss (a popover, so it works on touch).
    await page.getByTestId('chunk').nth(1).click();
    const gloss = page.getByTestId('chunk-popover');
    await expect(gloss).toContainText('signed');
    await expectOnTop(gloss);
    await page.screenshot({
      path: `test-results/shots/${info.project.name}-practice-gloss.png`,
    });
    await page.keyboard.press('Escape');
    await expect(gloss).toBeHidden();

    // The highlighted chunk carries the hint ladder (also above the session).
    await page.getByTestId('chunk-target').click();
    await expectOnTop(gloss);
    await page.screenshot({
      path: `test-results/shots/${info.project.name}-practice-target-hint.png`,
    });
    await page.keyboard.press('Escape');
    await expect(gloss).toBeHidden();
    await page.screenshot({
      path: `test-results/shots/${info.project.name}-practice-input.png`,
    });

    // The input must be at least 16px or iOS zooms the page on focus.
    const fontSize = await page
      .getByTestId('practice-input')
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(fontSize).toBeGreaterThanOrEqual(16);

    await page
      .getByTestId('practice-input')
      .fill('The company signed a new contract yesterday');
    await page.getByTestId('practice-check').click();

    const verdict = page.getByTestId('practice-verdict');
    await expect(verdict).toHaveAttribute('data-verdict', 'correct');
    await expect
      .poll(() => calls.checks[0])
      .toMatchObject({
        itemId: 'p1',
        revealedTarget: false,
      });
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: `test-results/shots/${info.project.name}-practice-result.png`,
    });

    // The AI grades on submit: feedback, score and what was right are there
    // without a second tap.
    await expect(page.getByTestId('ai-feedback')).toContainText('chính xác');
    await expect(page.getByTestId('practice-score')).toHaveText('96/100');
    await expect(page.getByTestId('practice-strengths')).toContainText(
      'Thì quá khứ đơn'
    );
    await expect(page.getByTestId('practice-mistake')).toHaveCount(0);
    expect(calls.aiChecks).toBe(1);

    await page.getByTestId('rate-remember').click();
    await expect
      .poll(() => calls.submits[0])
      .toEqual({ flashcardId: 'k1', result: 'remember' });
    await expect(page.getByTestId('study-counter')).toHaveText('2/3');
  });

  test('revealing the word counts as forgot', async ({ page }) => {
    const calls = await mockFlashcardApi(page);
    await page.goto('/flashcards?tab=review');
    await page.getByTestId('start-session').click();
    await page.getByTestId('show-answer').click();
    await page.getByTestId('start-practice').click();

    await page.getByTestId('practice-hint').click(); // first letter
    await expect(page.getByTestId('word-hint')).toContainText('c');
    await page.getByTestId('practice-hint').click(); // reveal
    await expect(page.getByTestId('word-hint')).toContainText('contract');

    await page
      .getByTestId('practice-input')
      .fill('The company signed a new contract');
    await page.getByTestId('practice-check').click();
    await expect.poll(() => calls.checks[0].revealedTarget).toBe(true);
    await expect(page.getByTestId('rate-forgot')).toBeVisible();
    await page.getByTestId('rate-forgot').click();
    await expect
      .poll(() => calls.submits[0])
      .toEqual({ flashcardId: 'k1', result: 'forgot' });
  });

  test('a wrong sentence is flagged and can still be rated', async ({
    page,
  }) => {
    await mockFlashcardApi(page);
    await page.goto('/flashcards?tab=review');
    await page.getByTestId('start-session').click();
    await page.getByTestId('show-answer').click();
    await page.getByTestId('start-practice').click();
    await page
      .getByTestId('practice-input')
      .fill('The company signed an agreement');
    await page.getByTestId('practice-check').click();
    await expect(page.getByTestId('practice-verdict')).toHaveAttribute(
      'data-verdict',
      'incorrect'
    );
    const mistake = page.getByTestId('practice-mistake');
    await expect(mistake).toHaveCount(1);
    await expect(mistake).toContainText('Missing');
    await expect(mistake).toContainText('contract');
  });

  test('detailed grading: what is right, what is wrong and why', async ({
    page,
  }, info) => {
    await mockFlashcardApi(page);
    await page.goto('/flashcards?tab=review');
    await page.getByTestId('start-session').click();
    await page.getByTestId('show-answer').click();
    await page.getByTestId('start-practice').click();
    await page
      .getByTestId('practice-input')
      .fill('Company signed a new contract yesterday');
    await page.getByTestId('practice-check').click();

    await expect(page.getByTestId('practice-verdict')).toHaveAttribute(
      'data-verdict',
      'almost'
    );
    await expect(page.getByTestId('practice-score')).toHaveText('68/100');
    await expect(page.getByTestId('practice-strengths')).toContainText(
      'contract'
    );
    const mistake = page.getByTestId('practice-mistake');
    await expect(mistake).toHaveCount(1);
    await expect(mistake).toContainText('Grammar');
    await expect(mistake).toContainText('Company');
    await expect(mistake).toContainText('The company');
    await expect(mistake).toContainText('mạo từ');

    // The wrong words are pointed out inside the learner's own answer.
    await expect(page.getByTestId('your-answer').locator('mark')).toHaveText(
      'Company'
    );
    await expect(page.getByTestId('corrected-answer')).toContainText(
      'The company signed'
    );
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: `test-results/shots/${info.project.name}-practice-detailed.png`,
      fullPage: true,
    });
  });

  test('tapping an unknown word lists it below, to type along and save', async ({
    page,
  }, info) => {
    const calls = await mockFlashcardApi(page);
    await page.goto('/flashcards?tab=review');
    await page.getByTestId('start-session').click();
    await page.getByTestId('show-answer').click();
    await page.getByTestId('start-practice').click();

    await expect(page.getByTestId('word-tray')).toHaveCount(0);
    await page.getByTestId('chunk').nth(1).click(); // "đã ký" -> signed
    await page.keyboard.press('Escape');
    await page.getByTestId('chunk').nth(3).click(); // "hôm qua." -> yesterday
    await page.keyboard.press('Escape');

    const words = page.getByTestId('tray-word');
    await expect(words).toHaveCount(2);
    await expect(words.nth(0)).toContainText('signed');
    await expect(words.nth(0)).toContainText('đã ký');
    await expect(words.nth(1)).toContainText('yesterday');
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: `test-results/shots/${info.project.name}-practice-tray.png`,
    });

    // Tapping the same word again does not duplicate it.
    await page.getByTestId('chunk').nth(1).click();
    await page.keyboard.press('Escape');
    await expect(words).toHaveCount(2);

    // One tap saves it as a flashcard in the card's category.
    await words.nth(0).getByTestId('tray-add-flashcard').click();
    await expect(words.nth(0)).toContainText('Saved');
    await expect
      .poll(() => calls.created[0])
      .toMatchObject({ front: 'signed', back: 'đã ký', category: 'c1' });
    await expect(words.nth(0).getByTestId('tray-add-flashcard')).toBeDisabled();

    // Words can be dismissed, and typing along still works.
    await words
      .nth(1)
      .getByRole('button', { name: /Remove/ })
      .click();
    await expect(words).toHaveCount(1);
    await page
      .getByTestId('practice-input')
      .fill('The company signed a new contract yesterday');
    await expect(page.getByTestId('practice-check')).toBeEnabled();
  });

  test('skipping the exercise falls back to the flashcard', async ({
    page,
  }) => {
    const calls = await mockFlashcardApi(page);
    await page.goto('/flashcards?tab=review');
    await page.getByTestId('start-session').click();
    await page.getByTestId('show-answer').click();
    await page.getByTestId('start-practice').click();
    await page.getByTestId('practice-skip').click();
    await expect(page.getByTestId('flip-card')).toBeVisible();
    await page.getByTestId('show-answer').click();
    await page.getByTestId('rate-remember').click();
    await expect.poll(() => calls.submits[0].flashcardId).toBe('k1');
  });

  test('works with no AI: cards just use the classic flip', async ({
    page,
  }) => {
    const calls = await mockFlashcardApi(page, { aiDown: true });
    await page.goto('/flashcards?tab=review');
    await page.getByTestId('start-session').click();

    // No exercise available -> straight to the classic flip, no dead end.
    await expect(page.getByTestId('flip-card')).toBeVisible();
    await page.getByTestId('show-answer').click();
    await page.getByTestId('rate-remember').click();
    await expect
      .poll(() => calls.submits[0])
      .toEqual({ flashcardId: 'k1', result: 'remember' });
  });
});

test.describe('flashcard board', () => {
  test('is usable on a phone: drawer, no sideways scroll', async ({
    page,
  }, info) => {
    await mockFlashcardApi(page);
    await page.goto('/flashcards');
    await expect(page.getByText('contract').first()).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: `test-results/shots/${info.project.name}-board.png`,
    });

    if (info.project.name !== 'desktop') {
      await page.getByTestId('open-categories').click();
      await expect(page.getByRole('dialog').getByText('Travel')).toBeVisible();
      await page.screenshot({
        path: `test-results/shots/${info.project.name}-categories.png`,
      });
    }
  });

  test('statistics tab fits the screen', async ({ page }) => {
    await mockFlashcardApi(page);
    await page.goto('/flashcards?tab=statistics');
    await expect(page.getByText('Learning Statistics')).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
});
