ALTER TYPE "public"."player_role" ADD VALUE 'Spinner';--> statement-breakpoint
CREATE TABLE "auction_bids" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"auction_session_id" uuid NOT NULL,
	"auction_player_id" uuid NOT NULL,
	"player_id" uuid NOT NULL,
	"franchise_id" varchar(32) NOT NULL,
	"participant_id" uuid NOT NULL,
	"bid_amount" numeric(6, 2) NOT NULL,
	"bid_amount_inr" integer NOT NULL,
	"previous_bid_amount" numeric(6, 2),
	"sequence_in_lot" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "unsold_players_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"auction_session_id" uuid NOT NULL,
	"player_id" uuid NOT NULL,
	"player_code" varchar(24) NOT NULL,
	"player_name" varchar(120) NOT NULL,
	"original_set" varchar(4) NOT NULL,
	"nationality" varchar(80) NOT NULL,
	"primary_role" "player_role" NOT NULL,
	"player_status" varchar(20) NOT NULL,
	"base_price" numeric(6, 2) NOT NULL,
	"base_price_inr" integer NOT NULL,
	"auction_remarks" varchar(300) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "rooms" ALTER COLUMN "bid_increment" SET DEFAULT '0.10';--> statement-breakpoint
ALTER TABLE "auction_sessions" ADD COLUMN "current_bid" numeric(6, 2);--> statement-breakpoint
ALTER TABLE "auction_sessions" ADD COLUMN "previous_bid" numeric(6, 2);--> statement-breakpoint
ALTER TABLE "auction_sessions" ADD COLUMN "leading_franchise_id" varchar(32);--> statement-breakpoint
ALTER TABLE "auction_sessions" ADD COLUMN "leading_participant_id" uuid;--> statement-breakpoint
ALTER TABLE "auction_sessions" ADD COLUMN "passed_franchise_ids" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "player_code" varchar(24);--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "set_code" varchar(4) DEFAULT 'A' NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "set_category" varchar(80) DEFAULT 'Indian Batters' NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "player_tier" varchar(24) DEFAULT 'Indian' NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "capped_status" varchar(20) DEFAULT 'Capped' NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "is_capped" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "base_price_inr" integer DEFAULT 10000000 NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "price_tier" varchar(40) DEFAULT 'Established' NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "pricing_reason" varchar(400) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "auction_status" "auction_player_status" DEFAULT 'upcoming' NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "avatar_id" varchar(64) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "avatar_config" jsonb;--> statement-breakpoint
ALTER TABLE "auction_bids" ADD CONSTRAINT "auction_bids_auction_session_id_auction_sessions_id_fk" FOREIGN KEY ("auction_session_id") REFERENCES "public"."auction_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auction_bids" ADD CONSTRAINT "auction_bids_auction_player_id_auction_players_id_fk" FOREIGN KEY ("auction_player_id") REFERENCES "public"."auction_players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auction_bids" ADD CONSTRAINT "auction_bids_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auction_bids" ADD CONSTRAINT "auction_bids_participant_id_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."participants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unsold_players_log" ADD CONSTRAINT "unsold_players_log_auction_session_id_auction_sessions_id_fk" FOREIGN KEY ("auction_session_id") REFERENCES "public"."auction_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unsold_players_log" ADD CONSTRAINT "unsold_players_log_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "auction_bids_lot_seq_unique_idx" ON "auction_bids" USING btree ("auction_player_id","sequence_in_lot");--> statement-breakpoint
CREATE INDEX "auction_bids_session_idx" ON "auction_bids" USING btree ("auction_session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "unsold_players_log_session_player_unique_idx" ON "unsold_players_log" USING btree ("auction_session_id","player_id");--> statement-breakpoint
CREATE INDEX "unsold_players_log_session_idx" ON "unsold_players_log" USING btree ("auction_session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "players_player_code_unique_idx" ON "players" USING btree ("player_code");--> statement-breakpoint
CREATE INDEX "players_set_code_idx" ON "players" USING btree ("set_code");--> statement-breakpoint
CREATE INDEX "players_player_tier_idx" ON "players" USING btree ("player_tier");--> statement-breakpoint
CREATE INDEX "players_capped_status_idx" ON "players" USING btree ("capped_status");--> statement-breakpoint
ALTER TABLE "players" ADD CONSTRAINT "players_base_price_inr_positive_check" CHECK ("players"."base_price_inr" > 0);