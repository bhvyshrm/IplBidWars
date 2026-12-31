import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { setupTestDatabase } from './helpers/test-db';
import { setTestDatabase, type AppDatabase } from '@/db';
import { players } from '@/db/schema';
import {
  analyzeSeedImport,
  seedPlayerPool,
  validateSeededPlayerPool,
} from '@/db/seed-players';
import {
  createPlayer,
  setPlayerAvailability,
} from '@/lib/services/player-service';
import {
  acknowledgeRules,
  createRoom,
  joinRoom,
  selectFranchise,
  startAuction,
  toggleReady,
} from '@/lib/services/room-service';
import {
  getAuctionSessionByRoomCode,
  resolveCurrentLotInSession,
} from '@/lib/services/auction-service';
import { isOfficialBasePriceTier } from '@/lib/validation/players';
import { handleApiError } from '@/lib/api/route-helpers';
import { getRoomCookieName } from '@/lib/auth/guest-session';
import { validateDatabaseReadiness } from '@/lib/services/db-readiness';
import { GET as listPlayersRoute } from '@/app/api/players/route';
import { GET as getPlayerDetailRoute } from '@/app/api/players/[id]/route';

describe('Phase 2 — Stage 1 Error Classification & Stage 2 Player Catalog', () => {
  let cleanupDb: () => Promise<void>;
  let db: AppDatabase;
  const savedEnv = { ...process.env };
  const tempFiles: string[] = [];

  beforeEach(async () => {
    const setup = await setupTestDatabase({ seedPlayers: false });
    cleanupDb = setup.cleanup;
    db = setup.db;
  });

  afterEach(async () => {
    process.env = { ...savedEnv };
    for (const f of tempFiles.splice(0)) {
      if (fs.existsSync(f)) fs.unlinkSync(f);
    }
    await cleanupDb();
  });

  it('Stage 1: classifies malformed quoted DATABASE_URL as 503 DB_NOT_CONFIGURED instead of 500 INTERNAL_ERROR', async () => {
    process.env.DATABASE_URL =
      '"postgresql://secret_user:secret_pass@ep-tiny-haze-beh6r0v7-pooler.c-9.us-east-2.aws.neon.tech/neondb?sslmode=require"';
    setTestDatabase(null);

    const health = await validateDatabaseReadiness(undefined, {
      forceRefresh: true,
    });
    expect(health.ok).toBe(false);
    expect(health.readinessCode).toBe('DB_NOT_CONFIGURED');
    expect(health.diagnosticCategory).toBe('DB_NOT_CONFIGURED');
    expect(JSON.stringify(health)).not.toContain('secret_pass');

    try {
      const { getNeonPostgresUrl } = await import('@/lib/neon-env');
      getNeonPostgresUrl();
      expect.unreachable('Expected malformed URL to throw');
    } catch (err) {
      const res = handleApiError(err);
      expect(res.status).toBe(503);
      const json = await res.json();
      expect(json.code).toBe('DB_NOT_CONFIGURED');
      expect(JSON.stringify(json)).not.toContain('secret_pass');
    } finally {
      setTestDatabase(db);
    }
  });

  it('enforces unique player codes, unique normalized names, official base price checks, and duplicate review reporting', async () => {
    expect(isOfficialBasePriceTier(2.0)).toBe(true);
    expect(isOfficialBasePriceTier(1.0)).toBe(true);
    expect(isOfficialBasePriceTier(0.5)).toBe(true);
    expect(isOfficialBasePriceTier(1.5)).toBe(false);

    await createPlayer({
      playerCode: 'IPL-A-001',
      fullName: 'Virat Kohli',
      setCode: 'A',
      nationality: 'Indian',
      primaryRole: 'Batter',
      battingStyle: 'Right-hand',
      bowlingStyle: null,
      basePrice: 2.0,
      isAvailable: true,
    });

    // Duplicate playerCode rejected
    await expect(
      createPlayer({
        playerCode: 'IPL-A-001',
        fullName: 'Another Batter',
        setCode: 'A',
        nationality: 'Indian',
        primaryRole: 'Batter',
        battingStyle: 'Right-hand',
        bowlingStyle: null,
        basePrice: 1.0,
        isAvailable: true,
      })
    ).rejects.toMatchObject({ code: 'DUPLICATE_PLAYER_CODE', status: 409 });

    // Similar name in DB triggers manual duplicate review without deleting existing record
    await createPlayer({
      playerCode: 'CUSTOM-001',
      fullName: 'Virat Kohly',
      setCode: 'A',
      nationality: 'Indian',
      primaryRole: 'Batter',
      battingStyle: 'Right-hand',
      bowlingStyle: null,
      basePrice: 1.0,
      isAvailable: true,
    });

    const dryRun = await seedPlayerPool(db, { dryRun: true });
    expect(dryRun.dryRun).toBe(true);
    expect(dryRun.totalInFile).toBe(300);
    expect(dryRun.validRecords).toBe(300);
    expect(dryRun.invalidRecords).toHaveLength(0);
    expect(dryRun.changedRecords).toHaveLength(1);
    expect(dryRun.changedRecords[0].playerCode).toBe('IPL-A-001');
    expect(dryRun.newRecords).toHaveLength(299);
    expect(
      dryRun.potentialDuplicatesForReview.some((d) =>
        d.sourceA.includes('Virat Kohly')
      )
    ).toBe(true);
    // Dry-run must NOT mutate DB
    expect(await db.select().from(players)).toHaveLength(2);
  });

  it('validates invalid records before writing and reports field-level changes on import', async () => {
    const invalidFile = path.join(
      os.tmpdir(),
      `invalid-players-${Date.now()}.json`
    );
    tempFiles.push(invalidFile);
    fs.writeFileSync(
      invalidFile,
      JSON.stringify([
        {
          playerCode: 'IPL-O-001',
          fullName: 'Bad Set Player',
          setCode: 'O',
          nationality: 'Indian',
          primaryRole: 'Batter',
          battingStyle: 'Right-hand',
          basePrice: 1.0,
        },
        {
          playerCode: 'IPL-A-999',
          fullName: 'Bad Price Player',
          setCode: 'A',
          nationality: 'Indian',
          primaryRole: 'Batter',
          battingStyle: 'Right-hand',
          basePrice: 3.5,
        },
      ]),
      'utf8'
    );

    const analysis = await analyzeSeedImport(db, invalidFile);
    expect(analysis.summary.aborted).toBe(true);
    expect(analysis.summary.invalidRecords).toHaveLength(2);

    await expect(seedPlayerPool(db, invalidFile)).rejects.toThrow(/Aborted/);
    expect(await db.select().from(players)).toHaveLength(0);

    // Valid import followed by changed record detection
    const customSeedFile = path.join(
      os.tmpdir(),
      `valid-players-${Date.now()}.json`
    );
    tempFiles.push(customSeedFile);
    fs.writeFileSync(
      customSeedFile,
      JSON.stringify([
        {
          playerCode: 'IPL-A-001',
          fullName: 'Virat Kohli',
          setCode: 'A',
          nationality: 'Indian',
          primaryRole: 'Batter',
          battingStyle: 'Right-hand',
          bowlingStyle: 'Right-arm medium',
          cappedStatus: 'Capped',
          basePrice: 2.0,
          pricingReason: 'Initial reason',
        },
      ]),
      'utf8'
    );

    const first = await seedPlayerPool(db, customSeedFile);
    expect(first.inserted).toBe(1);
    expect(first.updated).toBe(0);

    // Update pricingReason in file and inspect dry-run change report
    fs.writeFileSync(
      customSeedFile,
      JSON.stringify([
        {
          playerCode: 'IPL-A-001',
          fullName: 'Virat Kohli',
          setCode: 'A',
          nationality: 'Indian',
          primaryRole: 'Batter',
          battingStyle: 'Right-hand',
          bowlingStyle: 'Right-arm medium',
          cappedStatus: 'Capped',
          basePrice: 2.0,
          pricingReason: 'Updated official reason',
        },
      ]),
      'utf8'
    );

    const dryChange = await seedPlayerPool(db, {
      seedFilePath: customSeedFile,
      dryRun: true,
    });
    expect(dryChange.changedRecords).toHaveLength(1);
    expect(dryChange.changedRecords[0].changes).toContainEqual({
      field: 'pricingReason',
      from: 'Initial reason',
      to: 'Updated official reason',
    });

    const appliedChange = await seedPlayerPool(db, customSeedFile);
    expect(appliedChange.updated).toBe(1);
    expect(appliedChange.inserted).toBe(0);

    const repeatRun = await seedPlayerPool(db, customSeedFile);
    expect(repeatRun.inserted).toBe(0);
    expect(repeatRun.updated).toBe(0);
    expect(repeatRun.unchangedCount).toBe(1);
  });

  it('supports Player Catalog API filters, pagination, player detail, and dynamic Set O unsold queries without leaking internal fields', async () => {
    const seedRes = await seedPlayerPool(db);
    expect(seedRes.inserted).toBe(300);

    const validation = await validateSeededPlayerPool(db);
    expect(validation.isValid).toBe(true);

    // Pagination & Set filter
    const page1Res = await listPlayersRoute(
      new NextRequest('http://localhost:3000/api/players?setCode=A&page=1&limit=10')
    );
    expect(page1Res.status).toBe(200);
    const page1Json = await page1Res.json();
    expect(page1Json.players).toHaveLength(10);
    expect(page1Json.total).toBe(35);
    expect(page1Json.totalPages).toBe(4);
    expect(page1Json.availableCount).toBe(300);
    expect(page1Json.players[0]).not.toHaveProperty('normalizedName');

    // Role & Nationality filters
    const overseasSpinnersRes = await listPlayersRoute(
      new NextRequest(
        'http://localhost:3000/api/players?role=Spinner&nationality=Overseas'
      )
    );
    expect(overseasSpinnersRes.status).toBe(200);
    const overseasSpinners = await overseasSpinnersRes.json();
    expect(overseasSpinners.total).toBe(20);

    // Player Detail by ID
    const targetId = page1Json.players[0].id as string;
    const detailRes = await getPlayerDetailRoute(
      new NextRequest(`http://localhost:3000/api/players/${targetId}`),
      { params: Promise.resolve({ id: targetId }) }
    );
    expect(detailRes.status).toBe(200);
    const detailJson = await detailRes.json();
    expect(detailJson.player.id).toBe(targetId);
    expect(detailJson.player).not.toHaveProperty('normalizedName');

    // Mark one player unavailable -> available=true excludes them
    await setPlayerAvailability(targetId, false);
    const availRes = await listPlayersRoute(
      new NextRequest('http://localhost:3000/api/players?available=true')
    );
    const availJson = await availRes.json();
    expect(availJson.total).toBe(299);
    await setPlayerAvailability(targetId, true);

    // Dynamic Set O unsold query via /api/players?unsold=true&roomCode=...
    const host = await createRoom({
      hostName: 'CatalogHost',
      roomName: 'Catalog Test Room',
      maxParticipants: 2,
      purse: 100,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 15,
      bidIncrement: 0.1,
      franchiseId: 'csk',
    });
    const guest = await joinRoom({
      code: host.room.code,
      displayName: 'CatalogGuest',
    });
    await selectFranchise(host.room.id, guest.participantId, 'mi');
    await acknowledgeRules(host.room.id, host.participantId, true);
    await acknowledgeRules(host.room.id, guest.participantId, true);
    await toggleReady(host.room.id, host.participantId, true);
    await toggleReady(host.room.id, guest.participantId, true);
    await startAuction(host.room.id, host.participantId, {
      initialSetCode: 'B',
    });

    const beforeResolve = await getAuctionSessionByRoomCode(host.room.code);
    const activeLot = beforeResolve.session!.currentPlayer!;

    // Resolve first lot with zero bids -> moves to dynamic Set O
    const resolved = await resolveCurrentLotInSession(host.room.id);
    expect(resolved.ok).toBe(true);

    const hostCookie = `${getRoomCookieName(host.room.code)}=${host.sessionToken}`;
    const unsoldApiRes = await listPlayersRoute(
      new NextRequest(
        `http://localhost:3000/api/players?unsold=true&roomCode=${host.room.code}`,
        { headers: { cookie: hostCookie } }
      )
    );
    expect(unsoldApiRes.status).toBe(200);
    const unsoldJson = await unsoldApiRes.json();
    expect(unsoldJson.total).toBe(1);
    expect(unsoldJson.players[0].id).toBe(activeLot.playerId);
    // Original master catalog setCode must remain preserved (not overwritten to 'O')
    expect(unsoldJson.players[0].setCode).toBe(activeLot.setCode);

    const [masterPlayer] = await db
      .select()
      .from(players)
      .where(eq(players.id, activeLot.playerId));
    expect(masterPlayer.setCode).toBe(activeLot.setCode);
  });
});
