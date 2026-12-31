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

  test('/auction/demo completes onboarding, enters live bidding, and updates bid in DOM', async ({
    page,
  }) => {
    await page.goto('/auction/demo');

    // Demo onboarding: username, franchise, rules checkbox, ready button
    await page
      .getByPlaceholder('Enter your display username')
      .fill('DemoTester');
    await page.getByRole('button', { name: /CSK/i }).first().click();
    await page
      .getByLabel(/I have read and understood the auction rules\./i)
      .check();
    await page.getByRole('button', { name: /READY FOR AUCTION/i }).click();

    // Skip pre-auction onboarding briefing (if shown) and start pool countdown (if shown)
    const skipTutorialBtn = page.getByTestId('header-skip-tutorial-btn');
    const briefingBtn = page.getByTestId('start-pool-auction-btn');
    const bidBtn = page.getByTestId('desktop-bid-btn');

    await Promise.race([
      skipTutorialBtn.waitFor({ state: 'visible', timeout: 15_000 }),
      briefingBtn.waitFor({ state: 'visible', timeout: 15_000 }),
      bidBtn.waitFor({ state: 'visible', timeout: 15_000 }),
    ]);

    if (await skipTutorialBtn.isVisible().catch(() => false)) {
      await skipTutorialBtn.click();
    }

    const readyStartBtn = page.getByTestId('ready-start-auction-btn');
    if (await readyStartBtn.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await readyStartBtn.click();
    }

    if (await briefingBtn.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await briefingBtn.click();
    }

    // Wait for countdown overlay to finish and live bidding button to become enabled
    await expect(bidBtn).toBeVisible({ timeout: 20_000 });
    await expect(bidBtn).toBeEnabled({ timeout: 20_000 });

    const beforeText = await bidBtn.innerText();
    await bidBtn.click();

    // Verify bid acceptance updates DOM (banner or leading indicator or button state change)
    await expect(page.locator('body')).toContainText(/Bid accepted|CSK/i, {
      timeout: 10_000,
    });
    const afterText = await bidBtn.innerText();
    expect(afterText).not.toBe(beforeText);
  });
});
