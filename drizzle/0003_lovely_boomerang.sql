ALTER TYPE "public"."auction_session_status" ADD VALUE 'set_completed' BEFORE 'completed';--> statement-breakpoint
CREATE TABLE "auction_set_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"auction_session_id" uuid NOT NULL,
	"set_code" varchar(4) NOT NULL,
	"randomized_player_ids" jsonb NOT NULL,
	"current_position" integer DEFAULT 0 NOT NULL,
	"status" varchar(20) DEFAULT 'active' NOT NULL,
	"initialized_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "auction_set_orders_pos_check" CHECK ("auction_set_orders"."current_position" >= 0)
);
--> statement-breakpoint
ALTER TABLE "auction_sessions" ADD COLUMN "current_set_code" varchar(4);--> statement-breakpoint
ALTER TABLE "auction_set_orders" ADD CONSTRAINT "auction_set_orders_auction_session_id_auction_sessions_id_fk" FOREIGN KEY ("auction_session_id") REFERENCES "public"."auction_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "auction_set_orders_session_set_unique_idx" ON "auction_set_orders" USING btree ("auction_session_id","set_code");--> statement-breakpoint
CREATE INDEX "auction_set_orders_session_idx" ON "auction_set_orders" USING btree ("auction_session_id");