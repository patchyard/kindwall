import { z } from "zod";

/*
 * Kindwall is configured with environment variables. `readConfig` checks all of them at once
 * when the server starts, so a typo shows up as a clear list of problems instead of a crash
 * the first time someone sends a testimonial. docs/configuration.md describes each variable.
 */

const MEGABYTE = 1024 * 1024;

/** On/off switches accept true/false, yes/no, on/off and 1/0. */
function onOff(fallback: boolean) {
  return z
    .string()
    .optional()
    .transform((raw, ctx) => {
      if (raw === undefined) return fallback;
      const value = raw.trim().toLowerCase();
      if (["true", "yes", "on", "1"].includes(value)) return true;
      if (["false", "no", "off", "0"].includes(value)) return false;
      ctx.addIssue({ code: "custom", message: `"${raw}" isn't true or false` });
      return z.NEVER;
    });
}

function wholeNumber(fallback: number, min: number, max = Number.MAX_SAFE_INTEGER) {
  return z.coerce
    .number({ error: "must be a number" })
    .int("must be a whole number")
    .min(min, `must be at least ${min}`)
    .max(max, `must be at most ${max}`)
    .default(fallback);
}

const words = z.string().optional();

const variables = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.url({
    error: "must be the address people use to reach Kindwall, like https://kindwall.example.com",
  }),
  DATABASE_URL: z
    .string({ error: "is missing" })
    .refine((url) => /^postgres(ql)?:\/\//.test(url), "must start with postgres://"),
  HOST: z.string().default("0.0.0.0"),
  PORT: wholeNumber(3000, 1, 65_535),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  TRUST_PROXY: onOff(false),

  APP_SECRET: words,
  AUTO_GENERATE_SECRETS: onOff(true),
  DATA_DIR: z.string().default("./data"),

  ALLOW_SIGNUP: onOff(true),
  MIGRATE_ON_START: onOff(false),
  SEED_DEMO_DATA: onOff(false),
  /** Built dashboard (apps/dashboard/dist). The Docker image sets it. */
  DASHBOARD_DIR: words,
  /** Built widget (packages/widget/dist), served as /embed.js. The Docker image sets it. */
  WIDGET_DIR: words,
  /** SQL migrations (packages/database/migrations). The Docker image sets it. */
  MIGRATIONS_DIR: words,

  STORAGE_DRIVER: z.enum(["local", "s3", "postgres"]).default("local"),
  STORAGE_LOCAL_DIR: words,
  S3_ENDPOINT: words,
  S3_REGION: z.string().default("us-east-1"),
  S3_BUCKET: words,
  S3_ACCESS_KEY_ID: words,
  S3_SECRET_ACCESS_KEY: words,
  S3_FORCE_PATH_STYLE: onOff(true),
  /** Largest photo or logo. */
  MAX_IMAGE_BYTES: wholeNumber(3 * MEGABYTE, 16 * 1024, 20 * MEGABYTE),
  /** Largest video. 0 turns video testimonials off. */
  MAX_VIDEO_BYTES: wholeNumber(40 * MEGABYTE, 0, 500 * MEGABYTE),

  MIN_FORM_SECONDS: wholeNumber(4, 0, 120),
  SUBMISSIONS_PER_HOUR: wholeNumber(20, 1, 1000),
  RATE_LIMIT_MAX: wholeNumber(300, 1),

  /** e.g. smtps://user:password@smtp.example.com:465. Empty turns email off. */
  SMTP_URL: words,
  SMTP_FROM: words,
  /** Let webhooks reach private network addresses (only for servers you alone use). */
  WEBHOOKS_ALLOW_PRIVATE: onOff(false),
});

export type ConfigVariables = z.infer<typeof variables>;

export interface ResolvedConfig extends ConfigVariables {
  isProduction: boolean;
  videoEnabled: boolean;
  emailEnabled: boolean;
}

/** Thrown with every problem found, one line each. */
export class ConfigError extends Error {
  constructor(readonly problems: string[]) {
    super(
      [
        "Kindwall can't start because of its configuration:",
        ...problems.map((p) => `  - ${p}`),
      ].join("\n"),
    );
    this.name = "ConfigError";
  }
}

/** Checks that need more than one variable. */
function crossChecks(config: ConfigVariables): string[] {
  const problems: string[] = [];
  if (config.STORAGE_DRIVER === "s3") {
    const missing = (["S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"] as const).filter(
      (name) => !config[name],
    );
    if (missing.length) problems.push(`STORAGE_DRIVER=s3 also needs ${missing.join(", ")}`);
  }
  if (config.SMTP_URL) {
    if (!/^smtps?:\/\//.test(config.SMTP_URL))
      problems.push("SMTP_URL must start with smtp:// or smtps://");
    if (!config.SMTP_FROM) {
      problems.push('SMTP_FROM is needed with SMTP_URL, e.g. "Kindwall <kindwall@example.com>"');
    }
  }
  if (config.APP_SECRET !== undefined && config.APP_SECRET.length < 32) {
    problems.push("APP_SECRET must be at least 32 characters (try: openssl rand -base64 48)");
  }
  if (config.APP_SECRET === undefined && !config.AUTO_GENERATE_SECRETS) {
    problems.push("APP_SECRET is needed when AUTO_GENERATE_SECRETS is off");
  }
  return problems;
}

export function readConfig(env: Record<string, string | undefined>): ResolvedConfig {
  // A variable set to nothing (`KEY=` in a .env file) counts as not set.
  const given: Record<string, string> = {};
  for (const [name, value] of Object.entries(env)) {
    if (value !== undefined && value.trim() !== "") given[name] = value.trim();
  }
  // Render tells each service its public address; use it unless APP_URL says otherwise.
  given.APP_URL ??= given.RENDER_EXTERNAL_URL!;
  if (!given.APP_URL) delete given.APP_URL;

  const parsed = variables.safeParse(given);
  if (!parsed.success) {
    throw new ConfigError(
      parsed.error.issues.map((issue) => `${issue.path.join(".")} ${issue.message}`),
    );
  }
  const problems = crossChecks(parsed.data);
  if (problems.length) throw new ConfigError(problems);

  return {
    ...parsed.data,
    isProduction: parsed.data.NODE_ENV === "production",
    videoEnabled: parsed.data.MAX_VIDEO_BYTES > 0,
    emailEnabled: Boolean(parsed.data.SMTP_URL),
  };
}
