CREATE TABLE "agents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"system_prompt" text NOT NULL,
	"temperature" numeric(3, 2) DEFAULT '0.7',
	"model" text DEFAULT 'stepfun-ai/step-3.5-flash:free' NOT NULL,
	"webhook_url" text,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "api_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"key_hash" text NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "api_keys_user_id_unique" UNIQUE("user_id")
);
