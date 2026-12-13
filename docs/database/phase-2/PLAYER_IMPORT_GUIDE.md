# IPL Bid Wars — Player Catalog Import Guide

**Importer Module:** [src/db/seed-players.ts](file:///Users/bhavyasharma/Creations/IplBidWars/src/db/seed-players.ts)  
**Seed File:** [src/db/seeds/players.seed.json](file:///Users/bhavyasharma/Creations/IplBidWars/src/db/seeds/players.seed.json)

---

## 1. Import Guarantees

- **Pre-Write Validation:** Every record is validated via Zod (`createPlayerSchema`), set/role alignment (`getSetMeta`), official base price tier (`2.0`, `1.0`, `0.5` Cr), and intra-file uniqueness (`playerCode`, `normalizedName`) before any SQL write runs.
- **Dry-Run Diffing:** Running with `--dry-run` (`dryRun: true`) executes zero writes and reports:
  - `newRecords`: Players present in seed file but absent in DB.
  - `unchangedCount`: Exact matches requiring no update.
  - `changedRecords`: Existing players with exact `{ field, from, to }` diffs.
  - `invalidRecords`: Records failing validation or identifier conflict checks.
  - `potentialDuplicatesForReview`: Fuzzy/similar name matches (Levenshtein distance <= 2) flagged for manual review without deleting any record.
- **Transactional & Idempotent:** Live imports run inside `db.transaction(...)`, match existing rows by `player_code` or `normalized_name` (preserving UUIDs and foreign keys in `auction_players`), and report every insert/update.
- **Production Safety Guard:** `npm run db:seed` refuses to write when `NEON_BRANCH=production` unless explicitly authorized (`ALLOW_PRODUCTION_SEED=true` or `--allow-production`).

---

## 2. Commands

### Step 1: Verify Connectivity & Schema
```bash
npm run db:check
```

### Step 2: Run Non-Destructive Dry-Run
```bash
npm run db:seed:dry-run
```
Inspect `invalidRecords`, `newRecords`, `changedRecords`, and `potentialDuplicatesForReview` in the JSON summary.

### Step 3: Apply Import (Non-Production Branch)
```bash
npm run db:seed
```

### Step 3 (Only When Explicitly Approved for Production)
```bash
ALLOW_PRODUCTION_SEED=true npm run db:seed
```

---

## 3. Player Catalog API Endpoints

| Endpoint | Supported Filters & Features |
|---|---|
| `GET /api/players` | `search`, `setCode` (`A`–`P` or `O` with `roomCode`), `role`, `nationality` (`Indian` / `Overseas` / exact), `cappedStatus`, `priceTier`, `available` (`true`/`false`), `unsold=true` (with `roomCode`), `auctionStatus`, `page`, `limit` (returns `players`, `total`, `totalPages`, `availableCount`, `page`, `limit`) |
| `GET /api/players/[id]` | Returns a single `PublicPlayerRecord` by UUID (`400` invalid UUID, `404` not found) |
| `POST /api/players` | Admin-authenticated player creation (enforces unique `normalizedName` and `playerCode`) |
| `PATCH /api/players/[id]` | Admin-authenticated player update / availability toggle |
| `GET /api/sets` | Overview of Sets `A`–`P` and dynamic Set `O` (optional `?roomCode=` and `?includePlayers=true`) |
| `GET /api/sets/[setCode]` | Ordered player list and base-price summary for a specific set (`A`–`P` or `O`) |
