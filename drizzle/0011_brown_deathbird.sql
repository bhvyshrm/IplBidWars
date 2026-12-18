ALTER TABLE "auction_sessions" ADD COLUMN "intro_phase" varchar(24) DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "auction_sessions" ADD COLUMN "intro_pool_type" varchar(24);--> statement-breakpoint
ALTER TABLE "auction_sessions" ADD COLUMN "intro_pool_code" varchar(16);--> statement-breakpoint
ALTER TABLE "auction_sessions" ADD COLUMN "intro_countdown_ends_at" timestamp with time zone;