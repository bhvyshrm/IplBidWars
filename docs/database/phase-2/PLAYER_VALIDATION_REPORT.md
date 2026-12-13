# IPL Bid Wars — Player Catalog Validation Report

**Validation Date:** December 13, 2026  
**Seed Source Verified:** [src/db/seeds/players.seed.json](file:///Users/bhavyasharma/Creations/IplBidWars/src/db/seeds/players.seed.json)  
**Target Database Verified (Read-Only):** Neon `misty-truth-38538222` (`production` branch `br-noisy-salad-bep0psy1`, `neondb`)

---

## 1. Dry-Run & Catalog Validation Summary

Executed via `npm run db:seed:dry-run` (read-only):
- **Total Records in Seed File:** `300`
- **Valid Records:** `300`
- **Invalid Records:** `0`
- **New Records Needed:** `0`
- **Unchanged Existing Records:** `300`
- **Changed Records:** `0`
- **Potential Duplicates for Manual Review:** `0`
- **Duplicate Player Codes in DB:** `0`
- **Duplicate Normalized Names in DB:** `0`
- **Invalid Base Prices in DB:** `0`
- **Null Player Codes in DB:** `0`
- **Inactive Players in DB:** `0`
- **`isValid`:** `true`

---

## 2. Set Distribution (`A`–`P` + Dynamic `O`)

| Set | Category | Tier | Role | Expected | DB Actual | Status |
|---|---|---|---:|---:|---:|---|
| `A` | Indian Batters | Indian | Batter | 35 | 35 | PASS |
| `B` | Overseas Batters | Overseas | Batter | 25 | 25 | PASS |
| `C` | Indian Bowlers | Indian | Bowler | 25 | 25 | PASS |
| `D` | Overseas Bowlers | Overseas | Bowler | 25 | 25 | PASS |
| `E` | Indian All-rounders | Indian | All-rounder | 35 | 35 | PASS |
| `F` | Overseas All-rounders | Overseas | All-rounder | 25 | 25 | PASS |
| `G` | Indian Wicketkeepers | Indian | Wicketkeeper | 10 | 10 | PASS |
| `H` | Overseas Wicketkeepers | Overseas | Wicketkeeper | 10 | 10 | PASS |
| `I` | Indian Spinners | Indian | Spinner | 30 | 30 | PASS |
| `J` | Overseas Spinners | Overseas | Spinner | 20 | 20 | PASS |
| `K` | Indian A Batters | Indian A | Batter | 20 | 20 | PASS |
| `L` | Indian A Bowlers | Indian A | Bowler | 10 | 10 | PASS |
| `M` | Indian A Spinners | Indian A | Spinner | 10 | 10 | PASS |
| `N` | Indian A All-rounders | Indian A | All-rounder | 10 | 10 | PASS |
| `P` | Indian A Wicketkeepers | Indian A | Wicketkeeper | 10 | 10 | PASS |
| `O` | Unsold Players | Dynamic | Dynamic | 0 | 0 | PASS |
| **Total** | | | | **300** | **300** | **PASS** |

---

## 3. Base Price Distribution

| Base Price | INR | Price Tier | Count |
|---|---:|---|---:|
| `₹2 Cr` | `20,000,000` | Premium | `78` |
| `₹1 Cr` | `10,000,000` | Established | `109` |
| `₹50 L` | `5,000,000` | Emerging | `113` |
| **Total** | | | **`300`** |

---

## 4. Optional Fields Status

- **`stats` (`jsonb`):** Currently `null` on all `300` players (no unverified or invented cricket statistics were inserted; optional schema validation supports future verified imports).
- **`profile_image_url`:** Currently `null` on all `300` players; every player has a deterministic `avatar_id` and `avatar_config` (`300/300` populated).
- **Retained Source Verbatim Items:** `IPL-M-007` (**Amit Kumar**) and `IPL-M-010` (**Izaz Sawariya**) retain `—` for `battingStyle` verbatim from the official catalog.
