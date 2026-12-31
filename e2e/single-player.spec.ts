import { test, expect } from '@playwright/test';

async function isDatabaseReady(baseURL: string): Promise<boolean> {
  try {
    const res = await fetch(`${baseURL}/api/health`);
    if (!res.ok) return false;
    const body = (await res.json()) as { ok?: boolean };
    return Boolean(body?.ok);
  } catch {
    return false;
  }
}

test.describe('Single-Player Authenticated E2E Flow', () => {
  test('creates solo session, completes briefing, bids/passes, and loads real /squad & /results', async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    const resolvedBase = baseURL || 'http://127.0.0.1:3000';
    const dbReady = await isDatabaseReady(resolvedBase);
    test.skip(
      !dbReady,
      'Local PostgreSQL database is not reachable via /api/health; skipping DB-backed single-player E2E.'
    );

    await page.goto('/single-player');

    await page.getByTestId('sp-franchise-csk').click();
    await page.locator('#sp-player-name').fill('SoloE2E');
    await page.getByTestId('sp-rules-checkbox').check();

    const startBtn = page.getByTestId('sp-start-auction-btn');
    await expect(startBtn).toBeEnabled({ timeout: 20_000 });
    await startBtn.click();

    await page.waitForURL(/\/single-player\/[A-Z0-9]+/, { timeout: 25_000 });
    const match = page.url().match(/\/single-player\/([A-Z0-9]+)/);
    expect(match).toBeTruthy();
    const roomCode = match![1];

    // Advance past onboarding or pool briefing into live bidding
    const skipTutorialBtn = page.getByTestId('header-skip-tutorial-btn');
    const briefingStartBtn = page.getByTestId('start-pool-auction-btn');
    const bidBtn = page.getByTestId('desktop-bid-btn');

    await Promise.race([
      skipTutorialBtn.waitFor({ state: 'visible', timeout: 20_000 }),
      briefingStartBtn.waitFor({ state: 'visible', timeout: 20_000 }),
      bidBtn.waitFor({ state: 'visible', timeout: 20_000 }),
    ]);

    if (await skipTutorialBtn.isVisible().catch(() => false)) {
      await skipTutorialBtn.click();
    }

    const readyStartBtn = page.getByTestId('ready-start-auction-btn');
    if (await readyStartBtn.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await readyStartBtn.click();
    }

    if (await briefingStartBtn.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await briefingStartBtn.click();
    }

    await expect(bidBtn).toBeVisible({ timeout: 45_000 });
    if (await bidBtn.isEnabled()) {
      await bidBtn.click();
      await expect(page.locator('body')).toContainText(/Bid accepted|CSK/i, {
        timeout: 15_000,
      });
    } else {
      const passBtn = page.getByRole('button', { name: /PASS \/ SKIP/i });
      if (await passBtn.isVisible() && (await passBtn.isEnabled())) {
        await passBtn.click();
      }
    }

    // Authenticated /squad?roomCode=... loads real session data
    await page.goto(`/squad?roomCode=${encodeURIComponent(roomCode)}`);
    await expect(page.locator('body')).toContainText(`ROOM #${roomCode}`, {
      timeout: 15_000,
    });
    await expect(page.locator('body')).toContainText(
      /Chennai Super Kings/i
    );

    // Authenticated /results?roomCode=... loads real session data
    await page.goto(`/results?roomCode=${encodeURIComponent(roomCode)}`);
    await expect(page.locator('body')).toContainText(`#${roomCode}`, {
      timeout: 15_000,
    });
    await expect(page.locator('body')).toContainText(
      /Franchise Final Standings/i
    );
  });
});
