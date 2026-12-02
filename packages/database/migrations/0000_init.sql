CREATE TYPE "public"."auto_approve" AS ENUM('off', '5', '4', 'all');--> statement-breakpoint
CREATE TYPE "public"."field_mode" AS ENUM('hidden', 'optional', 'required');--> statement-breakpoint
CREATE TYPE "public"."space_mode" AS ENUM('text', 'video', 'both');--> statement-breakpoint
CREATE TYPE "public"."testimonial_origin" AS ENUM('form', 'import');--> statement-breakpoint
CREATE TYPE "public"."testimonial_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."wall_font" AS ENUM('inherit', 'system', 'serif', 'mono');--> statement-breakpoint
CREATE TYPE "public"."wall_layout" AS ENUM('grid', 'masonry', 'carousel', 'list', 'spotlight');--> statement-breakpoint
CREATE TYPE "public"."wall_sort" AS ENUM('featured', 'newest', 'oldest', 'rating', 'random');--> statement-breakpoint
CREATE TYPE "public"."wall_theme" AS ENUM('auto', 'light', 'dark');--> statement-breakpoint
CREATE TYPE "public"."workspace_role" AS ENUM('owner', 'admin', 'member');--> statement-breakpoint
CREATE TABLE "activity_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"actor_id" uuid,
	"action" text NOT NULL,
	"subject_type" text,
	"subject_id" text,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"ip" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "file_blobs" (
	"key" text PRIMARY KEY NOT NULL,
	"content_type" text NOT NULL,
	"data" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"workspace_id" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"ip" text,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "spaces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"headline" text NOT NULL,
	"message" text DEFAULT '' NOT NULL,
	"questions" text[] DEFAULT '{}'::text[] NOT NULL,
	"mode" "space_mode" DEFAULT 'text' NOT NULL,
	"max_video_seconds" integer DEFAULT 60 NOT NULL,
	"field_rating" "field_mode" DEFAULT 'optional' NOT NULL,
	"field_photo" "field_mode" DEFAULT 'optional' NOT NULL,
	"field_title" "field_mode" DEFAULT 'optional' NOT NULL,
	"field_email" "field_mode" DEFAULT 'optional' NOT NULL,
	"field_website" "field_mode" DEFAULT 'hidden' NOT NULL,
	"labels" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"brand_color" text NOT NULL,
	"logo_key" text,
	"logo_mime_type" text,
	"consent_text" text NOT NULL,
	"thank_you_message" text NOT NULL,
	"redirect_url" text,
	"auto_approve" "auto_approve" DEFAULT 'off' NOT NULL,
	"notify_by_email" boolean DEFAULT true NOT NULL,
	"webhook_url" text,
	"webhook_secret" text NOT NULL,
	"is_open" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "testimonials" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"space_id" uuid NOT NULL,
	"status" "testimonial_status" DEFAULT 'pending' NOT NULL,
	"origin" "testimonial_origin" DEFAULT 'form' NOT NULL,
	"source" text,
	"source_url" text,
	"body" text,
	"body_edited" boolean DEFAULT false NOT NULL,
	"rating" integer,
	"author_name" text NOT NULL,
	"author_title" text,
	"author_company" text,
	"author_email" text,
	"author_url" text,
	"avatar_key" text,
	"avatar_mime_type" text,
	"video_key" text,
	"video_mime_type" text,
	"video_bytes" integer,
	"video_duration_seconds" real,
	"featured" boolean DEFAULT false NOT NULL,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"consent_text" text,
	"consented_at" timestamp with time zone,
	"testimonial_date" timestamp with time zone DEFAULT now() NOT NULL,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"password_hash" text NOT NULL,
	"notify_new_testimonials" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "walls" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"space_id" uuid NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"heading" text DEFAULT '' NOT NULL,
	"layout" "wall_layout" DEFAULT 'grid' NOT NULL,
	"theme" "wall_theme" DEFAULT 'auto' NOT NULL,
	"sort" "wall_sort" DEFAULT 'featured' NOT NULL,
	"columns" integer DEFAULT 3 NOT NULL,
	"font" "wall_font" DEFAULT 'inherit' NOT NULL,
	"accent_color" text,
	"card_radius" integer DEFAULT 14 NOT NULL,
	"card_shadow" boolean DEFAULT true NOT NULL,
	"truncate_chars" integer DEFAULT 0 NOT NULL,
	"autoplay_seconds" integer DEFAULT 0 NOT NULL,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"min_rating" integer DEFAULT 0 NOT NULL,
	"featured_only" boolean DEFAULT false NOT NULL,
	"include_text" boolean DEFAULT true NOT NULL,
	"include_video" boolean DEFAULT true NOT NULL,
	"include_imported" boolean DEFAULT true NOT NULL,
	"max_items" integer DEFAULT 30 NOT NULL,
	"show_avatar" boolean DEFAULT true NOT NULL,
	"show_author_title" boolean DEFAULT true NOT NULL,
	"show_author_link" boolean DEFAULT true NOT NULL,
	"show_rating" boolean DEFAULT true NOT NULL,
	"show_date" boolean DEFAULT false NOT NULL,
	"show_source" boolean DEFAULT true NOT NULL,
	"show_collect_link" boolean DEFAULT false NOT NULL,
	"collect_link_label" text DEFAULT 'Add yours' NOT NULL,
	"show_branding" boolean DEFAULT true NOT NULL,
	"custom_css" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspace_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" "workspace_role" DEFAULT 'member' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspaces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "activity_events" ADD CONSTRAINT "activity_events_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activity_events" ADD CONSTRAINT "activity_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spaces" ADD CONSTRAINT "spaces_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "testimonials" ADD CONSTRAINT "testimonials_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "testimonials" ADD CONSTRAINT "testimonials_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."spaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "walls" ADD CONSTRAINT "walls_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "walls" ADD CONSTRAINT "walls_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."spaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_members" ADD CONSTRAINT "workspace_members_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_members" ADD CONSTRAINT "workspace_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "activity_by_workspace" ON "activity_events" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "sessions_by_user" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_by_expiry" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "spaces_by_slug" ON "spaces" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "spaces_by_workspace" ON "spaces" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "testimonials_for_inbox" ON "testimonials" USING btree ("workspace_id","status","created_at");--> statement-breakpoint
CREATE INDEX "testimonials_for_walls" ON "testimonials" USING btree ("space_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "users_by_email" ON "users" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "walls_by_slug" ON "walls" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "walls_by_workspace" ON "walls" USING btree ("workspace_id");--> statement-breakpoint
CREATE UNIQUE INDEX "workspace_members_once" ON "workspace_members" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "workspace_members_by_user" ON "workspace_members" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "workspaces_by_slug" ON "workspaces" USING btree ("slug");