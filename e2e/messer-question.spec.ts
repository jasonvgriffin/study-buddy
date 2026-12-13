import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { openSubjects } from './homeSections';

async function laptopPdf(): Promise<string> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const ink = rgb(0.12, 0.16, 0.2);
  const page = doc.addPage([612, 792]);
  const lines = [
    'Practice Test 1',
    '1. Which battery technology is common in laptops?',
    'a) Lithium-ion',
    'b) Alkaline',
    '2. Which cable color order is T568B?',
    'a) Orange pair first',
    'b) Brown pair first',
  ];
  let y = 740;
  for (const line of lines) {
    page.drawText(line, { x: 54, y, size: 12, font, color: ink });
    y -= 22;
  }
  const answers = doc.addPage([612, 792]);
  const answerLines = [
    'Answer Key',
    '1. a',
    '2. a',
    'Detailed Answers',
    '1. a) Lithium-ion',
    'The Answer: a) Lithium-ion',
    'Laptops commonly use a lithium-ion battery.',
    'The incorrect answers:',
    'b) Alkaline',
    'Alkaline cells are typical in remotes.',
    'More information:',
    '220-1201, Objective 1.1 - Laptop Hardware',
    '2. a) Orange pair first',
    'The Answer: a) Orange pair first',
    'T568B starts with the orange pair.',
    'The incorrect answers:',
    'b) Brown pair first',
    'The brown pair is at the other end.',
    'More information:',
    '220-1201, Objective 3.2 - Cables and Connectors',
  ];
  y = 740;
  for (const line of answerLines) {
    answers.drawText(line, { x: 54, y, size: 12, font, color: ink });
    y -= 22;
  }
  const out = path.join(os.tmpdir(), `messer-laptop-${Date.now()}.pdf`);
  writeFileSync(out, await doc.save());
  return out;
}

test('a CompTIA question links to the Professor Messer video for its objective', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('home-tab-library').click();
  await page.getByTestId('start-subject').click();
  await page.getByTestId('subject-name').fill('A+ Core 1');
  await page.getByTestId('add-subject').click();
  await page.getByTestId('pdf-file').setInputFiles(await laptopPdf());
  await expect(page.getByTestId('start-saved')).toBeVisible();
  await openSubjects(page);
  await page.locator('[data-deck-name="Practice Test 1"]').click();
  await page.getByTestId('start-untimed').click();

  const link = page.getByTestId('messer-question-link');
  await expect(link).toBeVisible();
  await expect(link).toHaveText('Watch the Messer video');
  await expect(link).toHaveAttribute('href', 'https://www.youtube.com/watch?v=zODZ0i-Iark');
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', /noopener/);
  await expect(page.getByTestId('messer-question-link')).toHaveAttribute('data-video-kind', 'video');

  await page.getByTestId('i-dont-know').click();
  await expect(page.getByTestId('choice').filter({ hasText: 'Lithium-ion' })).toHaveClass(/correct/);
  await expect(page.getByTestId('choice').filter({ hasText: 'Lithium-ion' })).toContainText('lithium-ion battery');
  await expect(page.getByTestId('choice').filter({ hasText: 'Alkaline' })).toContainText('Alkaline cells');
  await expect(page.getByTestId('result')).toHaveCount(0);
  await expect(page.getByTestId('explanation')).toHaveCount(0);
  await expect(page.getByText('The Answer:')).toHaveCount(0);
  await expect(link).toBeVisible();

  const shots = process.env.E2E_SHOTS;
  if (shots) {
    mkdirSync(shots, { recursive: true });
    await page.screenshot({ path: path.join(shots, 'messer-question.png'), fullPage: true });
  }
});
