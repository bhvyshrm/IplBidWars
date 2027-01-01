import { test, expect } from '@playwright/test';

async function checkInfraReady(baseURL: string): Promise<{
  dbReady: boolean;
  socketReady: boolean;
}> {
  let dbReady = false;
  let socketReady = false;

  try {
    const res = await fetch(`${baseURL}/api/health`);
    if (res.ok) {
      const body = (await res.json()) as { ok?: boolean };
      dbReady = Boolean(body?.ok);
    }
  } catch {
    dbReady = false;
  }

  try {
    const socketHealth = await fetch(
      `${process.env.PLAYWRIGHT_SOCKET_HEALTH_URL || 'http://127.0.0.1:4000/health'}`
    );
    socketReady = socketHealth.ok;
  } catch {
    socketReady = false;
  }

  return { dbReady, socketReady };
}

test.describe('Multiplayer Real-Time Socket.IO E2E Flow', () => {
  test('host and guest join, ready up, start auction, and exchange real-time bids', async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    const resolvedBase = baseURL || 'http://127.0.0.1:3000';
    const { dbReady, socketReady } = await checkInfraReady(resolvedBase);
    test.skip(
      !dbReady || !socketReady,
      `Requires reachable PostgreSQL (dbReady=${dbReady}) and Socket.IO server (socketReady=${socketReady}).`
    );

    const hostContext = await browser.newContext();
    const guestContext = await browser.newContext();

    try {
      const hostPage = await hostContext.newPage();
      const guestPage = await guestContext.newPage();

      // Track runtime errors across both browser contexts
      const runtimeErrors: string[] = [];
      const attachErrorListeners = (page: typeof hostPage, label: string) => {
        page.on('pageerror', (err) => {
          runtimeErrors.push(`[${label} pageerror] ${err.message}`);
        });
        page.on('console', (msg) => {
          if (msg.type() === 'error') {
            runtimeErrors.push(`[${label} console.error] ${msg.text()}`);
          }
        });
        page.on('response', (res) => {
          if (res.status() >= 500) {
            runtimeErrors.push(
              `[${label} HTTP ${res.status()}] ${res.url()}`
            );
          }
        });
      };
      attachErrorListeners(hostPage, 'host');
      attachErrorListeners(guestPage, 'guest');

      // 1. Host creates room and pre-selects CSK
      await hostPage.goto('/rooms?tab=create');
      await hostPage.getByPlaceholder('e.g. AuctioneerPro').fill('HostE2E');
      await hostPage
        .getByPlaceholder('e.g. Premier Clash 2026')
        .fill('Playwright Derby');
      await hostPage.getByRole('button', { name: '30s', exact: true }).click();
      await hostPage.getByRole('button', { name: /CSK/i }).first().click();
      await hostPage
        .getByRole('button', {
          name: /CREATE TOURNAMENT ROOM & ENTER LOBBY/i,
        })
        .click();

      // Capture generated room code from confirmation modal
      const modalCodeText = await hostPage
        .locator('text=/#[A-Z2-9]{12}/')
        .first()
        .innerText();
      const roomCode = modalCodeText.replace('#', '').trim();
      expect(roomCode).toMatch(/^[A-Z2-9]{12}$/);

      await hostPage
        .getByRole('button', { name: /STEP INTO LOBBY ARENA/i })
        .click();
      await hostPage.waitForURL(new RegExp(`/lobby/${roomCode}`), {
        timeout: 15_000,
      });

      // Wait for Socket.IO connection before toggling rules/ready
      await expect(hostPage.locator('body')).toContainText(
        /LIVE SYNC CONNECTED/i,
        { timeout: 15_000 }
      );
      // Host acknowledges rules & marks ready (async controlled checkbox; lobby may auto-switch tabs)
      await hostPage.getByTestId('lobby-rules-tab').click();
      const hostRulesCb = hostPage.getByLabel(
        /I have read and understood the auction rules\./i
      );
      await hostRulesCb.click();
      await Promise.race([
        expect(hostRulesCb).toBeChecked({ timeout: 25_000 }),
        expect(
          hostPage.getByText(/Auction Rules Acknowledged/i)
        ).toBeVisible({ timeout: 25_000 }),
      ]);
      const hostReadyBtn = hostPage
        .getByRole('button', { name: /READY FOR AUCTION/i })
        .first();
      await expect(hostReadyBtn).toBeEnabled({ timeout: 15_000 });
      await hostReadyBtn.click();
      await expect(hostPage.locator('body')).toContainText(
        /1\/1 MANAGERS READY|1\/2 MANAGERS READY|READY FOR AUCTION \(LOCKED IN\)|NOT READY|All participants ready \(1\/1\)/i,
        {
          timeout: 25_000,
        }
      );

      // 2. Guest visits /lobby/[code] without cookie -> sanitized pre-join gate
      await guestPage.goto(`/lobby/${roomCode}`);
      await expect(guestPage.locator('body')).toContainText(
        /MULTIPLAYER AUCTION LOBBY/i,
        { timeout: 15_000 }
      );
      const gateText = await guestPage.locator('body').innerText();
      expect(gateText).not.toContain('HostE2E');
      expect(gateText).not.toContain('Playwright Derby');

      // Guest joins room, selects MI, acknowledges rules, marks ready
      await guestPage
        .getByPlaceholder('e.g. CricketStrategist')
        .fill('GuestE2E');
      await guestPage.getByRole('button', { name: /JOIN LOBBY NOW/i }).click();

      // Guest picks MI franchise
      await guestPage.getByRole('button', { name: /MI/i }).first().click();
      await expect(guestPage.locator('body')).toContainText(/Mumbai Indians/i, {
        timeout: 10_000,
      });
      await expect(guestPage.locator('body')).toContainText(
        /LIVE SYNC CONNECTED/i,
        { timeout: 15_000 }
      );
      await guestPage.getByTestId('lobby-rules-tab').click();
      const guestRulesCb = guestPage.getByLabel(
        /I have read and understood the auction rules\./i
      );
      await guestRulesCb.click();
      await Promise.race([
        expect(guestRulesCb).toBeChecked({ timeout: 25_000 }),
        expect(
          guestPage.getByText(/Auction Rules Acknowledged/i)
        ).toBeVisible({ timeout: 25_000 }),
      ]);
      const guestReadyBtn = guestPage
        .getByRole('button', { name: /READY FOR AUCTION/i })
        .first();
      await expect(guestReadyBtn).toBeEnabled({ timeout: 15_000 });
      await guestReadyBtn.click();
      await Promise.all([
        expect(guestPage.locator('body')).toContainText(
          /2\/2 MANAGERS READY|All participants ready \(2\/2\)/i,
          { timeout: 25_000 }
        ),
        expect(hostPage.locator('body')).toContainText(
          /2\/2 MANAGERS READY|All participants ready \(2\/2\)/i,
          { timeout: 25_000 }
        ),
      ]);

      // 3. Host starts auction from Lobby
      const hostStartBtn = hostPage.getByTestId('host-start-auction-btn');
      if (!(await hostStartBtn.isVisible().catch(() => false))) {
        await hostPage.getByRole('button', { name: /PLAYERS \(/i }).click();
      }
      await expect(hostStartBtn).toBeEnabled({ timeout: 20_000 });
      await hostStartBtn.click();

      await Promise.all([
        hostPage.waitForURL(new RegExp(`/auction/${roomCode}`), {
          timeout: 45_000,
        }),
        guestPage.waitForURL(new RegExp(`/auction/${roomCode}`), {
          timeout: 45_000,
        }),
      ]);

      // Host starts pool intro briefing countdown (skipping onboarding screen if shown)
      const hostSkipBtn = hostPage.getByTestId('header-skip-tutorial-btn');
      const guestSkipBtn = guestPage.getByTestId('header-skip-tutorial-btn');
      const hostBriefingBtn = hostPage.getByTestId('start-pool-auction-btn');
      const hostBidBtn = hostPage.getByTestId('desktop-bid-btn');
      const guestBidBtn = guestPage.getByTestId('desktop-bid-btn');

      await Promise.race([
        hostSkipBtn.waitFor({ state: 'visible', timeout: 20_000 }),
        hostBriefingBtn.waitFor({ state: 'visible', timeout: 20_000 }),
        hostBidBtn.waitFor({ state: 'visible', timeout: 20_000 }),
      ]);
      if (await hostSkipBtn.isVisible().catch(() => false)) {
        await hostSkipBtn.click();
      }
      if (await guestSkipBtn.isVisible({ timeout: 3_000 }).catch(() => false)) {
        await guestSkipBtn.click();
      }
      const hostReadyStartBtn = hostPage.getByTestId('ready-start-auction-btn');
      if (await hostReadyStartBtn.isVisible({ timeout: 5_000 }).catch(() => false)) {
        await hostReadyStartBtn.click();
      }
      if (await hostBriefingBtn.isVisible({ timeout: 5_000 }).catch(() => false)) {
        await hostBriefingBtn.click();
      }

      // Wait until both host and guest reach live bidding on Lot #1
      await Promise.all([
        expect(hostBidBtn).toBeVisible({ timeout: 45_000 }),
        expect(guestBidBtn).toBeVisible({ timeout: 45_000 }),
        expect(hostBidBtn).toBeEnabled({ timeout: 45_000 }),
        expect(hostPage.locator('body')).toContainText(/LOT 1 OF \d+/i, {
          timeout: 45_000,
        }),
        expect(guestPage.locator('body')).toContainText(/LOT 1 OF \d+/i, {
          timeout: 45_000,
        }),
      ]);

      // 4. Host places opening bid -> both browsers see CSK leading and updated next bid in real time
      const cskScoreboardOnHost = hostPage
        .locator('button')
        .filter({ hasText: /CSK\s*•\s*HostE2E/i })
        .first();
      const cskScoreboardOnGuest = guestPage
        .locator('button')
        .filter({ hasText: /CSK\s*•\s*HostE2E/i })
        .first();
      const miScoreboardOnHost = hostPage
        .locator('button')
        .filter({ hasText: /MI\s*•\s*GuestE2E/i })
        .first();
      const miScoreboardOnGuest = guestPage
        .locator('button')
        .filter({ hasText: /MI\s*•\s*GuestE2E/i })
        .first();

      const openingBidText = (await hostBidBtn.innerText()).trim();
      await hostBidBtn.click();
      await Promise.all([
        expect(cskScoreboardOnHost).toContainText(/LEADING/i, {
          timeout: 20_000,
        }),
        expect(cskScoreboardOnGuest).toContainText(/LEADING/i, {
          timeout: 20_000,
        }),
        expect(guestBidBtn).toBeEnabled({ timeout: 20_000 }),
        expect(guestBidBtn).not.toHaveText(openingBidText, {
          timeout: 20_000,
        }),
      ]);

      // 5. Guest places counter-bid -> both browsers see MI leading and updated bid in real time
      const counterBidText = (await guestBidBtn.innerText()).trim();
      await guestBidBtn.click();
      await Promise.all([
        expect(miScoreboardOnHost).toContainText(/LEADING/i, {
          timeout: 20_000,
        }),
        expect(miScoreboardOnGuest).toContainText(/LEADING/i, {
          timeout: 20_000,
        }),
        expect(hostBidBtn).not.toHaveText(counterBidText, {
          timeout: 20_000,
        }),
      ]);

      // 6. Pause & Resume sync across both browsers
      const hostPauseBtn = hostPage.getByTitle('Pause Auction');
      await expect(hostPauseBtn).toBeVisible({ timeout: 10_000 });
      await hostPauseBtn.click();

      const hostResumeBtn = hostPage.getByTitle('Resume Auction');
      await Promise.all([
        expect(hostResumeBtn).toBeVisible({ timeout: 15_000 }),
        expect(hostPage.locator('body')).toContainText(/PAUSED/i, {
          timeout: 15_000,
        }),
        expect(guestPage.locator('body')).toContainText(/PAUSED/i, {
          timeout: 15_000,
        }),
      ]);

      await hostResumeBtn.click();
      await Promise.all([
        expect(hostPauseBtn).toBeVisible({ timeout: 15_000 }),
        expect(hostPage.locator('body')).toContainText(/ON THE BLOCK/i, {
          timeout: 15_000,
        }),
        expect(guestPage.locator('body')).toContainText(/ON THE BLOCK/i, {
          timeout: 15_000,
        }),
      ]);

      // 7. Host passes while Guest (MI) leads -> Lot #1 resolves to SOLD on both screens
      const hostPassBtn = hostPage
        .getByRole('button', { name: /PASS \/ SKIP/i })
        .first();
      await expect(hostPassBtn).toBeEnabled({ timeout: 15_000 });
      await hostPassBtn.click();

      const hostSoldOverlay = hostPage.getByTestId('sold-spotlight-overlay');
      const guestSoldOverlay = guestPage.getByTestId('sold-spotlight-overlay');
      await Promise.all([
        expect(hostSoldOverlay).toBeVisible({ timeout: 20_000 }),
        expect(guestSoldOverlay).toBeVisible({ timeout: 20_000 }),
        expect(hostSoldOverlay).toContainText(/SOLD!/i, { timeout: 20_000 }),
        expect(guestSoldOverlay).toContainText(/SOLD!/i, { timeout: 20_000 }),
      ]);

      // Verify deducted purse matches on both screens and is less than starting ₹100 Cr
      const hostSoldPurseText = await hostPage
        .getByTestId('sold-spotlight-purse')
        .innerText();
      const guestSoldPurseText = await guestPage
        .getByTestId('sold-spotlight-purse')
        .innerText();
      expect(hostSoldPurseText).toMatch(/MI Purse Left/i);
      expect(guestSoldPurseText).toEqual(hostSoldPurseText);
      expect(hostSoldPurseText).not.toContain('₹100 Cr');
      const purseMatch = hostSoldPurseText.match(/₹[\d.]+\s*(?:Cr|L)/i);
      expect(purseMatch, `Expected formatted purse in "${hostSoldPurseText}"`).not.toBeNull();
      const expectedMiPurse = purseMatch![0];

      // 8. Advance to Lot #2 (auto-advance via Next Player after 5s spotlight, or click fallback button if shown)
      await Promise.all([
        expect(hostPage.locator('body')).toContainText(/LOT 2 OF \d+/i, {
          timeout: 30_000,
        }),
        expect(guestPage.locator('body')).toContainText(/LOT 2 OF \d+/i, {
          timeout: 30_000,
        }),
      ]);

      // Verify MI squad count (1/25) and deducted purse on both screens
      await Promise.all([
        expect(miScoreboardOnHost).toContainText(/1\/25/, { timeout: 15_000 }),
        expect(miScoreboardOnHost).toContainText(expectedMiPurse, {
          timeout: 15_000,
        }),
        expect(guestPage.getByTestId('my-franchise-panel')).toContainText(
          /1\s*\/\s*25/,
          { timeout: 15_000 }
        ),
        expect(guestPage.getByTestId('my-franchise-panel')).toContainText(
          expectedMiPurse,
          { timeout: 15_000 }
        ),
      ]);

      // 9. Mid-auction browser reload sync on Guest
      await guestPage.reload({ waitUntil: 'domcontentloaded' });
      await expect(guestPage).toHaveURL(new RegExp(`/auction/${roomCode}`), {
        timeout: 15_000,
      });
      await Promise.all([
        expect(guestPage.locator('body')).toContainText(/LOT 2 OF \d+/i, {
          timeout: 25_000,
        }),
        expect(guestPage.getByTestId('my-franchise-panel')).toContainText(
          /1\s*\/\s*25/,
          { timeout: 25_000 }
        ),
        expect(guestPage.getByTestId('my-franchise-panel')).toContainText(
          expectedMiPurse,
          { timeout: 25_000 }
        ),
        expect(guestPage.getByTestId('desktop-bid-btn')).toBeVisible({
          timeout: 25_000,
        }),
      ]);

      // 10. Runtime error audit (0 console.error, 0 pageerror, 0 HTTP 5xx)
      expect(
        runtimeErrors,
        `Unexpected browser/network errors:\n${runtimeErrors.join('\n')}`
      ).toEqual([]);
    } finally {
      await hostContext.close();
      await guestContext.close();
    }
  });
});
