import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const fixture = fileURLToPath(new URL('./fixtures/sample.pdf', import.meta.url));
// One page holding only a CCITT (fax) image: a black box that covers about half of a white page.
const scanFixture = fileURLToPath(new URL('./fixtures/ccitt-scan.pdf', import.meta.url));

test.describe('documents', () => {
  test('upload a PDF, see its text, change status, create a folder and a Markdown doc', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'New project' }).click();
    const name = `Docs project ${Date.now()}`;
    await page.getByLabel('Name').fill(name);
    await page.getByRole('button', { name: 'Create project' }).click();
    await page.getByRole('link', { name: 'Documents' }).click();
    // Documents opens in the built-in Active Reading folder.
    await expect(page.getByRole('heading', { name: 'Active Reading' })).toBeVisible();

    // Upload
    await page.getByRole('button', { name: 'Add document' }).click();
    await page.getByLabel('PDF file').setInputFiles(fixture);
    await page.getByRole('button', { name: 'Add PDF' }).click();
    await expect(page).toHaveURL(/\/documents\/[0-9a-f-]{36}$/);
    await expect(page.locator('[class*="barTitle"]')).toContainText('Quire fixture');
    await page.locator('[data-page="2"]').scrollIntoViewIfNeeded();
    await expect(page.locator('[data-page="2"] .textLayer span').first()).toHaveText(/Second page/);

    // Reading status
    await page.getByRole('button', { name: 'reading', exact: true }).click();
    await expect(page.getByRole('button', { name: 'reading', exact: true })).toHaveAttribute(
      'data-active',
      'true',
    );

    // Back to explorer: the row shows the status
    await page.getByRole('link', { name: 'Documents' }).first().click();
    await expect(
      page.locator('div[class$="__row"]', {
        hasText: 'sparse attention with learned routing',
      }),
    ).toContainText('reading');

    // Folder
    await page.getByRole('button', { name: 'New folder' }).click();
    await page.getByLabel('Name').fill('Surveys');
    await page.getByRole('button', { name: 'Create folder' }).click();
    await expect(page.getByRole('button', { name: /Surveys/ })).toBeVisible();

    // Markdown document
    await page.getByRole('button', { name: 'Add document' }).click();
    await page.getByRole('tab', { name: 'New Markdown' }).click();
    await page.getByLabel('Title').fill('Reading notes');
    await page.getByRole('button', { name: 'Create document' }).click();
    await expect(page.getByRole('heading', { name: 'Reading notes' })).toBeVisible();

    // Overview reflects the two documents.
    await page.getByRole('link', { name: 'Overview' }).click();
    await expect(page.locator('dd').first()).toHaveText('2');
    await expect(page.getByRole('link', { name: 'Reading notes' })).toBeVisible();
  });

  // pdf.js decodes CCITT images with a file from public/pdfjs/wasm. When it cannot load it, the page stays white
  // and the render still succeeds, so this reads the pixels.
  test('a CCITT scan is drawn, not blank', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'New project' }).click();
    await page.getByLabel('Name').fill(`Scan project ${Date.now()}`);
    await page.getByRole('button', { name: 'Create project' }).click();
    await page.getByRole('link', { name: 'Documents' }).click();
    await page.getByRole('button', { name: 'Add document' }).click();
    await page.getByLabel('PDF file').setInputFiles(scanFixture);
    await page.getByRole('button', { name: 'Add PDF' }).click();
    await expect(page).toHaveURL(/\/documents\/[0-9a-f-]{36}$/);

    const canvas = page.locator('[data-page="1"] canvas');
    const darkShare = () =>
      canvas.evaluate((el: HTMLCanvasElement) => {
        if (el.width === 0 || el.height === 0) return 0;
        const { data } = (el.getContext('2d') as CanvasRenderingContext2D).getImageData(
          0,
          0,
          el.width,
          el.height,
        );
        let dark = 0;
        // Opaque and dark: an unpainted canvas is transparent black.
        for (let i = 0; i < data.length; i += 4)
          if ((data[i] as number) < 128 && (data[i + 3] as number) > 128) dark++;
        return dark / (data.length / 4);
      });
    await expect.poll(darkShare, { timeout: 15_000 }).toBeGreaterThan(0.4);
    expect(await darkShare()).toBeLessThan(0.6);
  });
});
