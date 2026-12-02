CREATE TABLE "agent_capabilities" (
	"agent_id" integer NOT NULL,
	"capability" text NOT NULL,
	CONSTRAINT "agent_capabilities_pk" PRIMARY KEY("agent_id","capability")
);
--> statement-breakpoint
CREATE TABLE "agent_categories" (
	"agent_id" integer NOT NULL,
	"category_id" integer NOT NULL,
	CONSTRAINT "agent_categories_pk" PRIMARY KEY("agent_id","category_id")
);
--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "price_credits" integer;--> statement-breakpoint
ALTER TABLE "agent_capabilities" ADD CONSTRAINT "agent_capabilities_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_categories" ADD CONSTRAINT "agent_categories_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_categories" ADD CONSTRAINT "agent_categories_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_categories_category_id_idx" ON "agent_categories" USING btree ("category_id");--> statement-breakpoint
ALTER TABLE "agents" ADD CONSTRAINT "agents_price_credits_positive" CHECK ("agents"."price_credits" is null or "agents"."price_credits" > 0);