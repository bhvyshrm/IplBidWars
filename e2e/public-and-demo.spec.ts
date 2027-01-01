import { test, expect } from '@playwright/test';

test.describe('Public Pages & Interactive Demo Flow', () => {
  test('landing page loads without console or page errors', async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await page.goto('/');
    await expect(page.getByRole('heading').first()).toBeVisible();
    await expect(page.locator('body')).toContainText(/IPL/i);

    expect(pageErrors, `Page errors: ${pageErrors.join('; ')}`).toEqual([]);
    expect(
      consoleErrors.filter((e) => !e.includes('favicon')),
      `Console errors: ${consoleErrors.join('; ')}`
    ).toEqual([]);
  });

  test('/dashboard renders Auction Hub with zero mock records', async ({
    page,
  }) => {
    await page.goto('/dashboard');
    await expect(
      page.getByRole('heading', { name: /Auction Hub/i })
    ).toBeVisible();
    await expect(page.getByText(/Jump to Room/i)).toBeVisible();

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toContain('AuctioneerPro');
    expect(bodyText).not.toContain('WARS26');
    expect(bodyText).not.toContain('LOBBY01');
    expect(bodyText).not.toContain('COMPL02');
  });

  test('/results and /squad render Room Code Lookup forms when roomCode is omitted', async ({
    page,
  }) => {
    await page.goto('/results');
    await expect(
      page.getByRole('heading', { name: /Auction Draft Results/i })
    ).toBeVisible();
    await expect(page.getByPlaceholder('Enter room code')).toBeVisible();

    await page.goto('/squad');
    await expect(
      page.getByRole('heading', { name: /Squad Management/i })
    ).toBeVisible();
    await expect(page.getByPlaceholder('Enter room code')).toBeVisible();
  });

  test('/auction/demo redirects cleanly to /single-player (preserving optional ?set=)', async ({
    page,
  }) => {
    await page.goto('/auction/demo');
    await expect(page).toHaveURL(/\/single-player$/, { timeout: 15_000 });
    await expect(page.getByRole('heading').first()).toBeVisible();
    await expect(page.locator('body')).toContainText(/AI|Franchise/i);

    await page.goto('/auction/demo?set=MQ');
    await expect(page).toHaveURL(/\/single-player\?set=MQ$/, {
      timeout: 15_000,
    });
  });
});
