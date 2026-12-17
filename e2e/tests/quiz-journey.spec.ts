import { expect, test } from '@playwright/test';
import { advance, answer, API_URL, currentQuestion, playQuiz, startQuiz } from './helpers';

test('selects category, difficulty and count and completes a quiz', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Start a quiz' })).toBeVisible();
  await page.getByRole('radio', { name: /Geography/ }).check();
  await page.getByRole('radio', { name: 'Easy', exact: true }).check();
  await expect(page.getByText(/1 questions available/)).toBeVisible();
  await page.getByRole('radio', { name: 'All', exact: true }).check();
  await expect(page.getByText(/3 questions available/)).toBeVisible();
  await page.getByLabel('Number of questions').fill('3');
  await page.getByRole('button', { name: 'Start quiz' }).click();

  await expect(page.getByText('Question 1 of 3')).toBeVisible();
  await playQuiz(page, 3, ['correct', 'wrong', 'correct']);

  await expect(page).toHaveURL(/\/results$/);
  await expect(page.locator('.score')).toHaveText('2 / 3 — 67%');
  await expect(page.locator('.review li')).toHaveCount(1);
});

test('a wrong answer shows the correct answer and explanation', async ({ page }) => {
  await startQuiz(page, { count: 3 });
  // Keep answering wrongly until a question with an explanation shows up (2 of 3 have one).
  let q = await answer(page, 'wrong');
  while (!q.explanation) {
    await advance(page);
    q = await answer(page, 'wrong');
  }
  await expect(page.getByText('✗ Incorrect')).toBeVisible();
  await expect(page.locator('.option.correct')).toContainText(q.correct);
  await expect(page.locator('.option.incorrect')).toContainText(q.wrong);
  await expect(page.locator('.feedback')).toContainText(q.explanation);
});

test('an all-correct quiz shows the perfect-score state', async ({ page }) => {
  await startQuiz(page, { count: 3 });
  await playQuiz(page, 3, ['correct', 'correct', 'correct']);
  await expect(page.locator('.score')).toHaveText('3 / 3 — 100%');
  await expect(page.getByText('All answers correct!')).toBeVisible();
  await expect(page.locator('.review li')).toHaveCount(0);
});

test('an all-wrong quiz lists every question and retry starts a new quiz', async ({ page }) => {
  await startQuiz(page, { count: 3 });
  const firstUrl = page.url();
  await playQuiz(page, 3, ['wrong', 'wrong', 'wrong']);
  await expect(page.locator('.score')).toHaveText('0 / 3 — 0%');
  await expect(page.locator('.review li')).toHaveCount(3);

  await page.getByRole('button', { name: /Retry/ }).click();
  await expect(page).toHaveURL(/\/quiz\/[0-9a-f-]{36}$/);
  expect(page.url()).not.toBe(firstUrl);
  await expect(page.getByText('Question 1 of 3')).toBeVisible();
});

test('requesting too many questions explains the problem and blocks Start', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('radio', { name: /Geography/ }).check();
  await page.getByLabel('Number of questions').fill('20');
  await expect(page.getByText('Only 3 questions are available for this selection.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start quiz' })).toBeDisabled();
});

test('a duplicate submission is rejected and correctness is not leaked early', async ({
  page,
  request,
}) => {
  const created = await request.post(`${API_URL}/api/quizzes`, { data: { questionCount: 2 } });
  expect(created.status()).toBe(201);
  const quiz = (await created.json()) as {
    quizId: string;
    questions: { id: string; answers: { id: string }[] }[];
  };
  expect(JSON.stringify(quiz)).not.toMatch(/isCorrect|correctAnswer|explanation/);

  const first = quiz.questions[0]!;
  const url = `${API_URL}/api/quizzes/${quiz.quizId}/answers`;
  const body = { questionId: first.id, answerId: first.answers[0]!.id };
  expect((await request.post(url, { data: body })).status()).toBe(200);
  const again = await request.post(url, { data: body });
  expect(again.status()).toBe(409);
  expect(((await again.json()) as { error: { code: string } }).error.code).toBe('ALREADY_ANSWERED');

  // The UI resumes at the unanswered question.
  await page.goto(`/quiz/${quiz.quizId}`);
  await expect(page.getByText('Question 2 of 2')).toBeVisible();
});

test('refreshing mid-quiz restores the same session and question set', async ({ page }) => {
  await startQuiz(page, { count: 3 });
  const first = await answer(page, 'correct');
  await advance(page);
  const second = await currentQuestion(page);
  await expect(page.getByText('Question 2 of 3')).toBeVisible();

  await page.reload();
  await expect(page.getByText('Question 2 of 3')).toBeVisible();
  expect((await currentQuestion(page)).text).toBe(second.text);
  expect(second.text).not.toBe(first.text);
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');
});

test('unknown quiz and unknown route show not-found pages', async ({ page }) => {
  await page.goto('/quiz/00000000-0000-4000-8000-00000000dead');
  await expect(page.getByRole('heading', { name: 'Quiz not found' })).toBeVisible();
  await page.goto('/nope');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
});

test('results of an unfinished quiz redirect back to the quiz', async ({ page }) => {
  await startQuiz(page, { count: 3 });
  const url = page.url();
  await page.goto(`${url}/results`);
  await expect(page).toHaveURL(url);
});

test('the dashboard shows an error with Retry when the backend is unreachable', async ({
  page,
}) => {
  await page.route('**/api/categories', (route) => route.abort());
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('could not be reached');
  await page.unroute('**/api/categories');
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByRole('heading', { name: 'Start a quiz' })).toBeVisible();
});
