# IPL Bid Wars — Player Data Dictionary

Table: `public.players` ([src/db/schema.ts](file:///Users/bhavyasharma/Creations/IplBidWars/src/db/schema.ts))

| Column | Type | Nullable | Default | Public API Field | Description |
|---|---|---|---|---|---|
| `id` | `uuid` | No | `gen_random_uuid()` | `id` | Immutable internal primary key |
| `player_code` | `varchar(24)` | Yes | `null` | `playerCode` | Official unique code (e.g., `IPL-A-001`) |
| `full_name` | `varchar(120)` | No | — | `fullName` | Canonical player display name |
| `normalized_name` | `varchar(120)` | No | — | *(Internal only)* | Lowercased whitespace-collapsed name for duplicate prevention; omitted from public API |
| `set_code` | `varchar(4)` | No | `'A'` | `setCode` | Main auction set (`A`–`P`; never `'O'` in master catalog) |
| `set_category` | `varchar(80)` | No | `'Indian Batters'` | `setCategory` | Human-readable set category |
| `player_tier` | `varchar(24)` | No | `'Indian'` | `playerTier` | Classification tier (`Indian`, `Overseas`, `Indian A`) |
| `nationality` | `varchar(80)` | No | — | `nationality` | Country / origin label (`Indian`, `Overseas`, etc.) |
| `is_overseas` | `boolean` | No | `false` | `isOverseas` | Derived overseas flag (`nationality` not India/Indian) |
| `age` | `integer` | Yes | `null` | `age` | Optional age (`14..55` check constraint) |
| `primary_role` | `player_role` | No | — | `primaryRole` | `Batter`, `Bowler`, `All-rounder`, `Wicketkeeper`, or `Spinner` |
| `batting_style` | `varchar(80)` | No | — | `battingStyle` | Batting hand/style (retains official PDF `—` verbatim where present) |
| `bowling_style` | `varchar(80)` | Yes | `null` | `bowlingStyle` | Bowling arm/discipline if applicable |
| `capped_status` | `varchar(20)` | No | `'Capped'` | `cappedStatus` | `'Capped'` or `'Uncapped'` |
| `is_capped` | `boolean` | No | `true` | `isCapped` | Boolean mirror of `capped_status === 'Capped'` |
| `base_price` | `numeric(6,2)` | No | — | `basePrice` | Base price in Crores (`2.00`, `1.00`, `0.50` for official catalog) |
| `base_price_inr` | `integer` | No | `10000000` | `basePriceInr` | Exact base price in INR (`20000000`, `10000000`, `5000000`) |
| `price_tier` | `varchar(40)` | No | `'Established'` | `priceTier` | `'Premium'` (`₹2 Cr`), `'Established'` (`₹1 Cr`), `'Emerging'` (`₹50 L`) |
| `pricing_reason` | `varchar(400)` | No | `''` | `pricingReason` | Auditable valuation rationale |
| `auction_status` | `auction_player_status` | No | `'upcoming'` | `auctionStatus` | Catalog status (`'upcoming'`; room-level unsold queries return `'unsold'`) |
| `avatar_id` | `varchar(64)` | No | `''` | `avatarId` | Deterministic cartoon avatar identifier |
| `avatar_config` | `jsonb` | Yes | `null` | `avatarConfig` | Deterministic `CartoonAvatarConfig` SVG spec |
| `previous_franchise` | `varchar(80)` | Yes | `null` | `previousFranchise` | Optional previous franchise string |
| `profile_image_url` | `varchar(500)` | Yes | `null` | `profileImageUrl` | Optional uploaded portrait URL (Neon Object Storage or HTTPS/path) |
| `stats` | `jsonb` | Yes | `null` | `stats` | Optional verified `VerifiedPlayerStats` (`matches`, `runs`, `strikeRate`, `wickets`, `economy`, `source`, `verifiedAt`, etc.) |
| `is_available` | `boolean` | No | `true` | `isAvailable` | Active/inactive catalog availability flag |
| `created_at` | `timestamptz` | No | `now()` | `createdAt` | Record creation timestamp (UTC) |
| `updated_at` | `timestamptz` | No | `now()` | `updatedAt` | Last update timestamp (UTC) |
