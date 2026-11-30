ALTER TABLE "auction_bids" ALTER COLUMN "bid_amount_inr" SET DATA TYPE bigint;--> statement-breakpoint
ALTER TABLE "rooms" ALTER COLUMN "virtual_purse" SET DEFAULT 100;--> statement-breakpoint
ALTER TABLE "auction_franchise_states" ADD COLUMN "initial_purse_inr" bigint DEFAULT 1000000000 NOT NULL;--> statement-breakpoint
ALTER TABLE "auction_franchise_states" ADD COLUMN "remaining_purse_inr" bigint DEFAULT 1000000000 NOT NULL;--> statement-breakpoint
ALTER TABLE "auction_franchise_states" ADD COLUMN "spent_inr" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "auction_players" ADD COLUMN "base_price_inr" bigint DEFAULT 10000000 NOT NULL;--> statement-breakpoint
ALTER TABLE "auction_players" ADD COLUMN "final_selling_price_inr" bigint;--> statement-breakpoint
ALTER TABLE "auction_sessions" ADD COLUMN "initial_purse_inr" bigint DEFAULT 1000000000 NOT NULL;--> statement-breakpoint
ALTER TABLE "auction_sessions" ADD COLUMN "current_bid_inr" bigint;--> statement-breakpoint
ALTER TABLE "auction_sessions" ADD COLUMN "previous_bid_inr" bigint;--> statement-breakpoint
ALTER TABLE "participants" ADD COLUMN "rules_acknowledged" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "participants" ADD COLUMN "rules_acknowledged_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "participants" ADD COLUMN "acknowledged_rules_version" varchar(64);--> statement-breakpoint
ALTER TABLE "rooms" ADD COLUMN "virtual_purse_inr" bigint DEFAULT 1000000000 NOT NULL;--> statement-breakpoint
ALTER TABLE "rooms" ADD COLUMN "rules_version" varchar(64) DEFAULT 'ipl-rules-v1' NOT NULL;--> statement-breakpoint
UPDATE "auction_franchise_states" SET "initial_purse_inr" = ROUND("initial_purse" * 100)::bigint * 100000, "remaining_purse_inr" = ROUND("remaining_purse" * 100)::bigint * 100000, "spent_inr" = (ROUND("initial_purse" * 100)::bigint - ROUND("remaining_purse" * 100)::bigint) * 100000;--> statement-breakpoint
ALTER TABLE "auction_franchise_states" ADD CONSTRAINT "auction_franchise_purse_inr_check" CHECK ("auction_franchise_states"."initial_purse_inr" > 0 AND "auction_franchise_states"."remaining_purse_inr" >= 0 AND "auction_franchise_states"."remaining_purse_inr" <= "auction_franchise_states"."initial_purse_inr" AND "auction_franchise_states"."spent_inr" >= 0 AND "auction_franchise_states"."remaining_purse_inr" + "auction_franchise_states"."spent_inr" = "auction_franchise_states"."initial_purse_inr");--> statement-breakpoint
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_virtual_purse_inr_check" CHECK ("rooms"."virtual_purse_inr" > 0);