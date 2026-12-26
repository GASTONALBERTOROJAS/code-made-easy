-- Idempotent, non-destructive migration for Weekly Direct Buy & TOWER LOG Escalations (in-app)

CREATE TABLE IF NOT EXISTS "03_entrega"."db_assignment_escalation_runs" (
  "id" text PRIMARY KEY NOT NULL,
  "week_key" text NOT NULL,
  "trigger_mode" text NOT NULL DEFAULT 'automatic',
  "triggered_by" text NOT NULL,
  "projects_evaluated" integer NOT NULL DEFAULT 0,
  "pending_projects_count" integer NOT NULL DEFAULT 0,
  "escalated_projects_count" integer NOT NULL DEFAULT 0,
  "pending_by_module" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "notified_users_count" integer NOT NULL DEFAULT 0,
  "escalated_users_count" integer NOT NULL DEFAULT 0,
  "summary_payload" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "idx_assignment_escalation_runs_week_mode"
  ON "03_entrega"."db_assignment_escalation_runs" ("week_key", "trigger_mode");

CREATE TABLE IF NOT EXISTS "03_entrega"."db_assignment_escalation_tracker" (
  "id" text PRIMARY KEY NOT NULL,
  "project_key" text NOT NULL,
  "project_name" text NOT NULL,
  "module_type" text NOT NULL,
  "first_detected_at" timestamp NOT NULL DEFAULT now(),
  "last_reminded_at" timestamp,
  "reminder_count" integer NOT NULL DEFAULT 0,
  "escalated_at" timestamp,
  "resolved_at" timestamp,
  "updated_at" timestamp NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "idx_assignment_escalation_tracker_proj_mod"
  ON "03_entrega"."db_assignment_escalation_tracker" ("project_key", "module_type");
