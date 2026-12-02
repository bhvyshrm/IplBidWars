CREATE TABLE "gameplay_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_type" varchar(48) NOT NULL,
	"game_mode" varchar(24),
	"ai_difficulty" varchar(16),
	"ai_opponent_count" integer,
	"room_id" uuid,
	"auction_session_id" uuid,
	"severity" varchar(16) DEFAULT 'info' NOT NULL,
	"message" varchar(300) NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_feedback" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category" varchar(32) NOT NULL,
	"description" text NOT NULL,
	"room_code" varchar(12),
	"game_mode" varchar(24),
	"status" varchar(24) DEFAULT 'new' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "gameplay_events" ADD CONSTRAINT "gameplay_events_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gameplay_events" ADD CONSTRAINT "gameplay_events_auction_session_id_auction_sessions_id_fk" FOREIGN KEY ("auction_session_id") REFERENCES "public"."auction_sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gameplay_events_type_created_idx" ON "gameplay_events" USING btree ("event_type","created_at");--> statement-breakpoint
CREATE INDEX "gameplay_events_severity_idx" ON "gameplay_events" USING btree ("severity","created_at");--> statement-breakpoint
CREATE INDEX "user_feedback_status_created_idx" ON "user_feedback" USING btree ("status","created_at");