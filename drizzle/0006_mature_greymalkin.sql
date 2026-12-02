ALTER TABLE "auction_franchise_states" ADD COLUMN "is_ai" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "auction_franchise_states" ADD COLUMN "ai_identifier" varchar(64);--> statement-breakpoint
ALTER TABLE "auction_franchise_states" ADD COLUMN "ai_difficulty" varchar(24);--> statement-breakpoint
ALTER TABLE "auction_franchise_states" ADD COLUMN "participant_status" varchar(24) DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE "auction_sessions" ADD COLUMN "game_mode" varchar(24) DEFAULT 'multiplayer' NOT NULL;--> statement-breakpoint
ALTER TABLE "auction_sessions" ADD COLUMN "ai_difficulty" varchar(24);--> statement-breakpoint
ALTER TABLE "auction_sessions" ADD COLUMN "human_participant_id" uuid;--> statement-breakpoint
ALTER TABLE "auction_sessions" ADD COLUMN "human_franchise_id" varchar(32);--> statement-breakpoint
ALTER TABLE "participants" ADD COLUMN "is_ai" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "participants" ADD COLUMN "ai_identifier" varchar(64);--> statement-breakpoint
ALTER TABLE "participants" ADD COLUMN "ai_difficulty" varchar(24);--> statement-breakpoint
ALTER TABLE "participants" ADD COLUMN "participant_status" varchar(24) DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE "rooms" ADD COLUMN "game_mode" varchar(24) DEFAULT 'multiplayer' NOT NULL;--> statement-breakpoint
ALTER TABLE "rooms" ADD COLUMN "ai_difficulty" varchar(24);--> statement-breakpoint
ALTER TABLE "rooms" ADD COLUMN "ai_opponent_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "auction_sessions" ADD CONSTRAINT "auction_sessions_human_participant_id_participants_id_fk" FOREIGN KEY ("human_participant_id") REFERENCES "public"."participants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_game_mode_check" CHECK ("rooms"."game_mode" IN ('multiplayer', 'single_player'));--> statement-breakpoint
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_ai_difficulty_check" CHECK ("rooms"."ai_difficulty" IS NULL OR "rooms"."ai_difficulty" IN ('easy', 'medium', 'hard'));--> statement-breakpoint
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_ai_opponent_count_check" CHECK ("rooms"."ai_opponent_count" >= 0 AND "rooms"."ai_opponent_count" <= 9);