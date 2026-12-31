import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST as adminLoginRoute } from '@/app/api/admin/session/route';
import { POST as uploadRoute } from '@/app/api/storage/upload/route';
import {
  GET as getObjectRoute,
  DELETE as deleteObjectRoute,
} from '@/app/api/storage/objects/route';
import { PATCH as patchPlayerRoute } from '@/app/api/players/[id]/route';
import { GET as getPlayersRoute } from '@/app/api/players/route';
import { ADMIN_SESSION_COOKIE_NAME } from '@/lib/auth/admin-auth';
import {
  setTestStorageBackend,
  type StorageBackend,
} from '@/lib/storage/neon-storage';
import { setupTestDatabase } from './helpers/test-db';

describe('Neon Object Storage Upload & Player Avatar Wiring', () => {
  let cleanupDb: () => Promise<void>;
  const inMemoryObjects = new Map<
    string,
    { body: Uint8Array; contentType: string; etag: string }
  >();

  const mockStorage: StorageBackend = {
    async putObject({ key, body, contentType }) {
      const etag = `"mock-${key.length}"`;
      inMemoryObjects.set(key, { body, contentType, etag });
      return { key, etag };
    },
    async getObject(key) {
      return inMemoryObjects.get(key) ?? null;
    },
    async getPresignedUrl(key) {
      return `https://br-mock.storage.c-9.us-east-2.aws.neon.tech/uploads/${key}?X-Amz-Signature=mock`;
    },
    async deleteObject(key) {
      inMemoryObjects.delete(key);
    },
    async listObjects(prefix = '') {
      return Array.from(inMemoryObjects.keys()).filter((k) =>
        k.startsWith(prefix)
      );
    },
  };

  beforeEach(async () => {
    const setup = await setupTestDatabase({ seedPlayers: true });
    cleanupDb = setup.cleanup;
    inMemoryObjects.clear();
    setTestStorageBackend(mockStorage);
  });

  afterEach(async () => {
    setTestStorageBackend(null);
    inMemoryObjects.clear();
    await cleanupDb();
  });

  async function loginAdminCookie(): Promise<string> {
    const res = await adminLoginRoute(
      new NextRequest('http://localhost:3000/api/admin/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminKey: 'ipl-bidwars-local-dev-admin-key' }),
      })
    );
    const cookie = res.cookies.get(ADMIN_SESSION_COOKIE_NAME);
    return `${ADMIN_SESSION_COOKIE_NAME}=${cookie!.value}`;
  }

  it('rejects unauthenticated uploads and invalid storage keys', async () => {
    const fd = new FormData();
    fd.append(
      'file',
      new File([new Uint8Array([137, 80, 78, 71])], 'avatar.png', {
        type: 'image/png',
      })
    );

    const unauthRes = await uploadRoute(
      new NextRequest('http://localhost:3000/api/storage/upload', {
        method: 'POST',
        body: fd,
      })
    );
    expect(unauthRes.status).toBe(401);

    const badKeyRes = await getObjectRoute(
      new NextRequest('http://localhost:3000/api/storage/objects?key=../etc/passwd')
    );
    expect(badKeyRes.status).toBe(400);
  });

  it('uploads an image, serves it back, links it to a player in Postgres, and deletes it', async () => {
    const cookie = await loginAdminCookie();
    const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

    const fd = new FormData();
    fd.append(
      'file',
      new File([pngBytes], 'virat-portrait.png', { type: 'image/png' })
    );
    fd.append('folder', 'players');

    const uploadRes = await uploadRoute(
      new NextRequest('http://localhost:3000/api/storage/upload', {
        method: 'POST',
        headers: { cookie },
        body: fd,
      })
    );
    expect(uploadRes.status).toBe(201);
    const uploaded = await uploadRes.json();
    expect(uploaded.ok).toBe(true);
    expect(uploaded.bucket).toBe('uploads');
    expect(uploaded.key).toMatch(/^players\/virat-portrait-/);
    expect(uploaded.url).toContain('/api/storage/objects?key=');
    expect(uploaded.signedUrl).toContain('X-Amz-Signature');

    // Fetch streamed object
    const getRes = await getObjectRoute(
      new NextRequest(`http://localhost:3000${uploaded.url}`)
    );
    expect(getRes.status).toBe(200);
    expect(getRes.headers.get('content-type')).toBe('image/png');
    const fetchedBytes = new Uint8Array(await getRes.arrayBuffer());
    expect(Array.from(fetchedBytes)).toEqual(Array.from(pngBytes));

    // Fetch presigned JSON metadata (admin authenticated)
    const signedRes = await getObjectRoute(
      new NextRequest(`http://localhost:3000${uploaded.url}&format=json`, {
        headers: { cookie },
      })
    );
    expect(signedRes.status).toBe(200);
    const signedJson = await signedRes.json();
    expect(signedJson.signedUrl).toBe(uploaded.signedUrl);

    // Link uploaded URL to a player record in Postgres
    const listRes = await getPlayersRoute(
      new NextRequest('http://localhost:3000/api/players?limit=1')
    );
    const listJson = await listRes.json();
    const firstPlayerId = listJson.players[0].id as string;

    const patchRes = await patchPlayerRoute(
      new NextRequest(`http://localhost:3000/api/players/${firstPlayerId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          cookie,
        },
        body: JSON.stringify({ profileImageUrl: uploaded.url }),
      }),
      { params: Promise.resolve({ id: firstPlayerId }) }
    );
    expect(patchRes.status).toBe(200);
    const patchJson = await patchRes.json();
    expect(patchJson.player.profileImageUrl).toBe(uploaded.url);

    // Delete object
    const delRes = await deleteObjectRoute(
      new NextRequest(
        `http://localhost:3000/api/storage/objects?key=${encodeURIComponent(
          uploaded.key
        )}`,
        {
          method: 'DELETE',
          headers: { cookie },
        }
      )
    );
    expect(delRes.status).toBe(200);

    const afterDelRes = await getObjectRoute(
      new NextRequest(`http://localhost:3000${uploaded.url}`)
    );
    expect(afterDelRes.status).toBe(404);
  });
});
