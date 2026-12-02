ALTER TABLE "agents" ADD COLUMN "runtime_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "runtime_model" text DEFAULT 'openai/gpt-oss-20b' NOT NULL;--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "custom_instructions" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "permitted_tools" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
CREATE INDEX "agents_runtime_enabled_idx" ON "agents" USING btree ("status","is_published","runtime_enabled");