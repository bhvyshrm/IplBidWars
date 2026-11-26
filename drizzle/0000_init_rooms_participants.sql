CREATE TYPE "public"."room_status" AS ENUM('waiting', 'starting', 'completed');--> statement-breakpoint
CREATE TABLE "participants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"display_name" varchar(40) NOT NULL,
	"normalized_display_name" varchar(40) NOT NULL,
	"selected_franchise" varchar(32),
	"is_ready" boolean DEFAULT false NOT NULL,
	"is_host" boolean DEFAULT false NOT NULL,
	"is_online" boolean DEFAULT true NOT NULL,
	"session_token_hash" varchar(128) NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rooms" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(12) NOT NULL,
	"name" varchar(80) NOT NULL,
	"host_participant_id" uuid,
	"status" "room_status" DEFAULT 'waiting' NOT NULL,
	"max_participants" integer DEFAULT 10 NOT NULL,
	"virtual_purse" integer DEFAULT 120 NOT NULL,
	"min_squad_size" integer DEFAULT 15 NOT NULL,
	"max_squad_size" integer DEFAULT 25 NOT NULL,
	"auction_timer_duration" integer DEFAULT 15 NOT NULL,
	"bid_increment" numeric(6, 2) DEFAULT '0.50' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rooms_max_participants_check" CHECK ("rooms"."max_participants" >= 2 AND "rooms"."max_participants" <= 10),
	CONSTRAINT "rooms_virtual_purse_check" CHECK ("rooms"."virtual_purse" >= 50 AND "rooms"."virtual_purse" <= 300),
	CONSTRAINT "rooms_squad_bounds_check" CHECK ("rooms"."min_squad_size" >= 11 AND "rooms"."max_squad_size" <= 30 AND "rooms"."min_squad_size" < "rooms"."max_squad_size"),
	CONSTRAINT "rooms_timer_check" CHECK ("rooms"."auction_timer_duration" >= 5 AND "rooms"."auction_timer_duration" <= 120)
);
--> statement-breakpoint
ALTER TABLE "participants" ADD CONSTRAINT "participants_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "participants_room_id_idx" ON "participants" USING btree ("room_id");--> statement-breakpoint
CREATE UNIQUE INDEX "participants_room_franchise_unique_idx" ON "participants" USING btree ("room_id","selected_franchise");--> statement-breakpoint
CREATE UNIQUE INDEX "participants_room_name_unique_idx" ON "participants" USING btree ("room_id","normalized_display_name");--> statement-breakpoint
CREATE UNIQUE INDEX "rooms_code_unique_idx" ON "rooms" USING btree ("code");--> statement-breakpoint
CREATE INDEX "rooms_status_idx" ON "rooms" USING btree ("status");