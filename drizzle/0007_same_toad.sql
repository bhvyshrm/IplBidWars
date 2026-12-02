CREATE TABLE "auction_activity_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"auction_session_id" uuid NOT NULL,
	"event_type" varchar(32) NOT NULL,
	"player_id" uuid,
	"player_name" varchar(120),
	"franchise_id" varchar(32),
	"participant_id" uuid,
	"actor_name" varchar(80),
	"is_ai" boolean DEFAULT false NOT NULL,
	"previous_amount" numeric(6, 2),
	"amount" numeric(6, 2),
	"sequence_in_lot" integer,
	"message" varchar(400) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "auction_sessions" ADD COLUMN "state_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "auction_sessions" ADD COLUMN "next_ai_action_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "auction_sessions" ADD COLUMN "ai_pending_franchise_id" varchar(32);--> statement-breakpoint
ALTER TABLE "auction_sessions" ADD COLUMN "timer_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "auction_activity_log" ADD CONSTRAINT "auction_activity_log_auction_session_id_auction_sessions_id_fk" FOREIGN KEY ("auction_session_id") REFERENCES "public"."auction_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auction_activity_log" ADD CONSTRAINT "auction_activity_log_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auction_activity_log" ADD CONSTRAINT "auction_activity_log_participant_id_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auction_activity_log_session_idx" ON "auction_activity_log" USING btree ("auction_session_id","created_at");