import { expect, test } from '@playwright/test';
import path from 'node:path';
import { openSubjects } from './homeSections';

const sampleThree = path.resolve('public/samples/sample-three-tests.pdf');

test('the clock keeps running after a correct answer and pauses after I don\'t know until the next question', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('home-tab-library').click();
  await page.getByTestId('start-subject').click();
  await page.getByTestId('subject-name').fill('Rivers');
  await page.getByTestId('add-subject').click();
  await expect(page.locator('[data-subject-name="Rivers"]')).toHaveClass(/on/);
  await page.getByTestId('pdf-file').setInputFiles(sampleThree);
  await expect(page.getByTestId('start-saved')).toBeVisible();
  await openSubjects(page);
  await page.locator('[data-deck-name="Practice Test 1"]').click();
  await page.getByTestId('start-timed').click();

  await expect(page.getByTestId('elapsed')).toHaveAttribute('data-clock', 'running');
  await expect(page.getByTestId('messer-question-link')).toHaveCount(0);
  const started = (await page.getByTestId('elapsed').innerText()).trim();
  await expect(page.getByTestId('elapsed')).not.toHaveText(started, { timeout: 4000 });

  await page.getByTestId('choice').filter({ hasText: 'Nile' }).click();
  await expect(page.getByTestId('next')).toBeVisible();
  await expect(page.getByTestId('result')).toHaveCount(0);
  await expect(page.getByTestId('explanation')).toHaveCount(0);
  await expect(page.getByTestId('choice').filter({ hasText: 'Nile' })).toContainText('Cairo sits on the Nile');
  await expect(page.getByTestId('elapsed')).toHaveAttribute('data-clock', 'running');
  const duringCorrect = (await page.getByTestId('elapsed').innerText()).trim();
  await expect(page.getByTestId('elapsed')).not.toHaveText(duringCorrect, { timeout: 4000 });
  await page.getByTestId('next').click();

  await expect(page.getByTestId('position')).toHaveText('Question 2 of 3');
  await expect(page.getByTestId('elapsed')).toHaveAttribute('data-clock', 'running');
  await page.getByTestId('i-dont-know').click();
  await expect(page.getByRole('button', { name: /^A\. Danube/ })).toHaveClass(/correct/);
  await expect(page.getByRole('button', { name: /^A\. Danube/ })).toContainText('both flow through Europe');
  await expect(page.getByTestId('result')).toHaveCount(0);
  await expect(page.getByTestId('explanation')).toHaveCount(0);
  await expect(page.getByText('The Answer:')).toHaveCount(0);
  await expect(page.getByTestId('pause')).toBeVisible();
  await expect(page.getByTestId('elapsed')).toHaveAttribute('data-clock', 'held');
  const held = (await page.getByTestId('elapsed').innerText()).trim();
  await page.waitForTimeout(1600);
  await expect(page.getByTestId('elapsed')).toHaveText(held);

  await page.getByTestId('next').click();
  await expect(page.getByTestId('position')).toHaveText('Question 3 of 3');
  await expect(page.getByRole('heading', { name: 'What is the capital of Portugal?' })).toBeVisible();
  await expect(page.getByTestId('elapsed')).toHaveAttribute('data-clock', 'running');
  await expect(page.getByTestId('elapsed')).not.toHaveText(held, { timeout: 4000 });
});
