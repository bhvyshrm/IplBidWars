CREATE TABLE "auction_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"auction_session_id" uuid NOT NULL,
	"event_type" varchar(32) NOT NULL,
	"sequence_number" integer NOT NULL,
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
	"metadata" jsonb,
	"is_delivered" boolean DEFAULT false NOT NULL,
	"delivered_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "auction_sessions" ADD COLUMN "next_event_sequence" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "auction_events" ADD CONSTRAINT "auction_events_auction_session_id_auction_sessions_id_fk" FOREIGN KEY ("auction_session_id") REFERENCES "public"."auction_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auction_events" ADD CONSTRAINT "auction_events_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auction_events" ADD CONSTRAINT "auction_events_participant_id_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auction_events_session_seq_idx" ON "auction_events" USING btree ("auction_session_id","sequence_number");--> statement-breakpoint
CREATE INDEX "auction_events_delivered_idx" ON "auction_events" USING btree ("is_delivered");--> statement-breakpoint
CREATE INDEX "auction_events_created_idx" ON "auction_events" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "auction_events_session_seq_unique_idx" ON "auction_events" USING btree ("auction_session_id","sequence_number");