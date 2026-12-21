CREATE TABLE "birdle_rooms" (
	"code" text PRIMARY KEY,
	"dad_key" text,
	"karis_key" text,
	"game" jsonb NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
