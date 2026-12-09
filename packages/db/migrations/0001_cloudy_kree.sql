ALTER TABLE "accounts" ADD COLUMN "benefit_paying_source" text;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "benefit_credit_day" integer;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "benefit_expires_at" date;