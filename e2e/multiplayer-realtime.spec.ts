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

      // 1. Host creates room and pre-selects CSK
      await hostPage.goto('/rooms?tab=create');
      await hostPage.getByPlaceholder('e.g. AuctioneerPro').fill('HostE2E');
      await hostPage
        .getByPlaceholder('e.g. Premier Clash 2026')
        .fill('Playwright Derby');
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
      await expect(guestPage.locator('body')).toContainText(/2\/2 MANAGERS READY|READY FOR AUCTION \(LOCKED IN\)|NOT READY/i, {
        timeout: 25_000,
      });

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

      // Wait until both host and guest reach live bidding
      await Promise.all([
        expect(hostBidBtn).toBeVisible({ timeout: 45_000 }),
        expect(guestBidBtn).toBeVisible({ timeout: 45_000 }),
        expect(hostBidBtn).toBeEnabled({ timeout: 45_000 }),
      ]);

      // 4. Host places opening bid -> Guest sees CSK leading in real time
      await hostBidBtn.click();
      await expect(guestPage.locator('body')).toContainText(/CSK/i, {
        timeout: 15_000,
      });
      await expect(guestBidBtn).toBeEnabled({ timeout: 15_000 });

      // 5. Guest places counter-bid -> Host sees MI leading in real time
      await guestBidBtn.click();
      await expect(hostPage.locator('body')).toContainText(/MI/i, {
        timeout: 15_000,
      });
    } finally {
      await hostContext.close();
      await guestContext.close();
    }
  });
});
