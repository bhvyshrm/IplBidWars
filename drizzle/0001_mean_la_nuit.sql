CREATE TYPE "public"."auction_player_status" AS ENUM('upcoming', 'active', 'sold', 'unsold');--> statement-breakpoint
CREATE TYPE "public"."auction_session_status" AS ENUM('initializing', 'active', 'paused', 'completed');--> statement-breakpoint
CREATE TYPE "public"."player_role" AS ENUM('Batter', 'Bowler', 'All-rounder', 'Wicketkeeper');--> statement-breakpoint
CREATE TABLE "auction_franchise_states" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"auction_session_id" uuid NOT NULL,
	"franchise_id" varchar(32) NOT NULL,
	"participant_id" uuid NOT NULL,
	"initial_purse" numeric(8, 2) NOT NULL,
	"remaining_purse" numeric(8, 2) NOT NULL,
	"players_purchased" integer DEFAULT 0 NOT NULL,
	"remaining_squad_slots" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auction_franchise_purse_check" CHECK ("auction_franchise_states"."initial_purse" > 0 AND "auction_franchise_states"."remaining_purse" >= 0 AND "auction_franchise_states"."remaining_purse" <= "auction_franchise_states"."initial_purse"),
	CONSTRAINT "auction_franchise_slots_check" CHECK ("auction_franchise_states"."players_purchased" >= 0 AND "auction_franchise_states"."remaining_squad_slots" >= 0)
);
--> statement-breakpoint
CREATE TABLE "auction_players" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"auction_session_id" uuid NOT NULL,
	"player_id" uuid NOT NULL,
	"sequence_number" integer NOT NULL,
	"base_price" numeric(6, 2) NOT NULL,
	"status" "auction_player_status" DEFAULT 'upcoming' NOT NULL,
	"final_selling_price" numeric(6, 2),
	"winning_franchise_id" varchar(32),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auction_players_seq_positive_check" CHECK ("auction_players"."sequence_number" >= 1),
	CONSTRAINT "auction_players_base_price_positive_check" CHECK ("auction_players"."base_price" > 0),
	CONSTRAINT "auction_players_selling_price_check" CHECK ("auction_players"."final_selling_price" IS NULL OR "auction_players"."final_selling_price" >= "auction_players"."base_price")
);
--> statement-breakpoint
CREATE TABLE "auction_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"status" "auction_session_status" DEFAULT 'initializing' NOT NULL,
	"current_lot_sequence" integer DEFAULT 1 NOT NULL,
	"total_players" integer NOT NULL,
	"initial_purse" integer NOT NULL,
	"min_squad_size" integer NOT NULL,
	"max_squad_size" integer NOT NULL,
	"auction_timer_duration" integer NOT NULL,
	"bid_increment" numeric(6, 2) NOT NULL,
	"started_by_participant_id" uuid,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auction_sessions_total_players_check" CHECK ("auction_sessions"."total_players" > 0),
	CONSTRAINT "auction_sessions_lot_seq_check" CHECK ("auction_sessions"."current_lot_sequence" >= 1)
);
--> statement-breakpoint
CREATE TABLE "players" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"full_name" varchar(120) NOT NULL,
	"normalized_name" varchar(120) NOT NULL,
	"nationality" varchar(80) NOT NULL,
	"is_overseas" boolean DEFAULT false NOT NULL,
	"age" integer,
	"primary_role" "player_role" NOT NULL,
	"batting_style" varchar(80) NOT NULL,
	"bowling_style" varchar(80),
	"base_price" numeric(6, 2) NOT NULL,
	"previous_franchise" varchar(80),
	"profile_image_url" varchar(500),
	"stats" jsonb,
	"is_available" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "players_base_price_positive_check" CHECK ("players"."base_price" > 0),
	CONSTRAINT "players_age_range_check" CHECK ("players"."age" IS NULL OR ("players"."age" >= 14 AND "players"."age" <= 55))
);
--> statement-breakpoint
ALTER TABLE "auction_franchise_states" ADD CONSTRAINT "auction_franchise_states_auction_session_id_auction_sessions_id_fk" FOREIGN KEY ("auction_session_id") REFERENCES "public"."auction_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auction_franchise_states" ADD CONSTRAINT "auction_franchise_states_participant_id_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auction_players" ADD CONSTRAINT "auction_players_auction_session_id_auction_sessions_id_fk" FOREIGN KEY ("auction_session_id") REFERENCES "public"."auction_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auction_players" ADD CONSTRAINT "auction_players_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auction_sessions" ADD CONSTRAINT "auction_sessions_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auction_sessions" ADD CONSTRAINT "auction_sessions_started_by_participant_id_participants_id_fk" FOREIGN KEY ("started_by_participant_id") REFERENCES "public"."participants"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "auction_franchise_states_session_franchise_unique_idx" ON "auction_franchise_states" USING btree ("auction_session_id","franchise_id");--> statement-breakpoint
CREATE UNIQUE INDEX "auction_franchise_states_session_participant_unique_idx" ON "auction_franchise_states" USING btree ("auction_session_id","participant_id");--> statement-breakpoint
CREATE INDEX "auction_franchise_states_session_idx" ON "auction_franchise_states" USING btree ("auction_session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "auction_players_session_player_unique_idx" ON "auction_players" USING btree ("auction_session_id","player_id");--> statement-breakpoint
CREATE UNIQUE INDEX "auction_players_session_seq_unique_idx" ON "auction_players" USING btree ("auction_session_id","sequence_number");--> statement-breakpoint
CREATE INDEX "auction_players_session_status_idx" ON "auction_players" USING btree ("auction_session_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "auction_sessions_room_id_unique_idx" ON "auction_sessions" USING btree ("room_id");--> statement-breakpoint
CREATE INDEX "auction_sessions_status_idx" ON "auction_sessions" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "players_normalized_name_unique_idx" ON "players" USING btree ("normalized_name");--> statement-breakpoint
CREATE INDEX "players_primary_role_idx" ON "players" USING btree ("primary_role");--> statement-breakpoint
CREATE INDEX "players_nationality_idx" ON "players" USING btree ("nationality");--> statement-breakpoint
CREATE INDEX "players_is_available_idx" ON "players" USING btree ("is_available");--> statement-breakpoint
CREATE INDEX "players_base_price_idx" ON "players" USING btree ("base_price");