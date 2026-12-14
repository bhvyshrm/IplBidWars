ALTER TABLE "auction_sessions" ADD COLUMN "ai_strategy_state" jsonb;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "auction_tier" varchar(24) DEFAULT 'REGULAR' NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "player_rating" integer DEFAULT 70 NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "reputation_score" integer DEFAULT 65 NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "batting_impact" integer DEFAULT 65 NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "bowling_impact" integer DEFAULT 65 NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "all_round_value" integer DEFAULT 55 NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "consistency_score" integer DEFAULT 68 NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "role_scarcity" integer DEFAULT 60 NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "expected_auction_value" numeric(6, 2) DEFAULT '1.00' NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "minimum_competitive_value" numeric(6, 2) DEFAULT '0.50' NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "maximum_competitive_value" numeric(6, 2) DEFAULT '3.00' NOT NULL;--> statement-breakpoint
CREATE INDEX "players_auction_tier_idx" ON "players" USING btree ("auction_tier");