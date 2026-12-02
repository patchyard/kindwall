import path from "node:path";
import { tmpdir } from "node:os";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import { sql } from "drizzle-orm";
import { openDatabase } from "@kindwall/database";
import type { Account, PublicSpace, Space } from "@kindwall/shared";
import { buildApp } from "../src/app";
import { createDeps, type Deps } from "../src/deps";
import { MemoryStore } from "../src/files/store";
import type { Email } from "../src/mail";
import { loadSettings } from "../src/settings";
import { TEST_DATABASE_URL } from "./database-url";

export interface TestServer {
  app: FastifyInstance;
  deps: Deps;
  files: MemoryStore;
  /** Emails "sent" so far. */
  outbox: Email[];
  /** Webhook requests "sent" so far. */
  posted: Array<{ url: string; init: RequestInit }>;
  jobErrors: string[];
  close(): Promise<void>;
}

const nowhere = path.join(tmpdir(), "kindwall-test-nothing-here");

export async function startServer(
  env: Record<string, string> = {},
  options: {
    lookup?: (host: string) => Promise<string[]>;
    respond?: (url: string) => Response;
    files?: MemoryStore;
  } = {},
): Promise<TestServer> {
  const settings = loadSettings({
    NODE_ENV: "test",
    APP_URL: "http://kindwall.test",
    DATABASE_URL: TEST_DATABASE_URL,
    APP_SECRET: "test-secret-that-is-long-enough-to-pass-checks",
    MIN_FORM_SECONDS: "0",
    SUBMISSIONS_PER_HOUR: "1000",
    RATE_LIMIT_MAX: "100000",
    DASHBOARD_DIR: nowhere,
    WIDGET_DIR: nowhere,
    ...env,
  });
  const files = options.files ?? new MemoryStore();
  const outbox: Email[] = [];
  const posted: TestServer["posted"] = [];
  const jobErrors: string[] = [];
  const { deps, close } = createDeps(settings, {
    database: openDatabase(TEST_DATABASE_URL, { maxConnections: 4 }),
    files,
    mail: { enabled: true, send: async (email) => void outbox.push(email) },
    fetch: (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      posted.push({ url, init: init ?? {} });
      return options.respond?.(url) ?? new Response("ok");
    }) as typeof fetch,
    lookup: options.lookup ?? (async () => ["93.184.216.34"]),
    onJobError: (label, error) => jobErrors.push(`${label}: ${(error as Error).message}`),
  });
  const app = await buildApp(deps);
  return {
    app,
    deps,
    files,
    outbox,
    posted,
    jobErrors,
    async close() {
      await app.close();
      await close();
    },
  };
}

export async function resetDatabase(server: TestServer) {
  await server.deps.jobs.idle();
  await server.deps.db.execute(
    sql.raw(
      "truncate users, workspaces, workspace_members, sessions, spaces, testimonials, walls, activity_events, file_blobs cascade",
    ),
  );
  server.files.files.clear();
  server.outbox.length = 0;
  server.posted.length = 0;
  server.jobErrors.length = 0;
}

/* ── Requests ──────────────────────────────────────────────────────────────── */

export interface Reply {
  status: number;
  headers: LightMyRequestResponse["headers"];
  body: string;
  raw: LightMyRequestResponse;
  json<T = unknown>(): T;
}

const reply = (raw: LightMyRequestResponse): Reply => ({
  status: raw.statusCode,
  headers: raw.headers,
  body: raw.body,
  raw,
  json: <T>() => raw.json() as T,
});

/** A browser: keeps the session cookie and sends the dashboard header like the real client. */
export class Browser {
  cookie: string | null = null;

  constructor(private readonly app: FastifyInstance) {}

  async send(
    method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
    url: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ): Promise<Reply> {
    const isForm = body instanceof MultipartForm;
    const raw = await this.app.inject({
      method,
      url,
      payload: isForm ? body.payload : (body as object | undefined),
      headers: {
        ...(this.cookie ? { cookie: `kindwall_session=${this.cookie}` } : {}),
        ...(method === "GET" ? {} : { "x-kindwall-client": "dashboard" }),
        ...(isForm ? { "content-type": body.contentType } : {}),
        ...headers,
      },
    });
    const setCookie = ([] as string[]).concat(raw.headers["set-cookie"] ?? []);
    for (const line of setCookie) {
      const match = /^kindwall_session=([^;]*)/.exec(line);
      if (match) this.cookie = match[1] || null;
    }
    return reply(raw);
  }

  get = (url: string, headers?: Record<string, string>) =>
    this.send("GET", url, undefined, headers);
  post = (url: string, body?: unknown) => this.send("POST", url, body ?? {});
  put = (url: string, body?: unknown) => this.send("PUT", url, body ?? {});
  patch = (url: string, body?: unknown) => this.send("PATCH", url, body ?? {});
  delete = (url: string) => this.send("DELETE", url);
}

let people = 0;

/** Signs up a new person, who gets their own workspace. */
export async function signUp(server: TestServer, name = "Ada Lovelace") {
  const browser = new Browser(server.app);
  const email = `person${++people}@example.com`;
  const res = await browser.post("/api/account/signup", {
    name,
    email,
    password: "a long enough password",
  });
  if (res.status !== 201) throw new Error(`Sign-up failed: ${res.body}`);
  return { browser, email, account: res.json<Account>() };
}

export async function newSpace(
  browser: Browser,
  name = "Acme Analytics",
  settings: Partial<Space> = {},
) {
  const res = await browser.post("/api/spaces", { name });
  if (res.status !== 201) throw new Error(`Couldn't create a space: ${res.body}`);
  const space = res.json<Space>();
  if (Object.keys(settings).length === 0) return space;
  return configureSpace(browser, space, settings);
}

/** Saves a space with some settings changed. */
export async function configureSpace(browser: Browser, space: Space, changes: Partial<Space>) {
  const res = await browser.put(`/api/spaces/${space.id}`, { ...settingsOf(space), ...changes });
  if (res.status !== 200) throw new Error(`Couldn't save the space: ${res.body}`);
  return res.json<Space>();
}

export function settingsOf(space: Space) {
  const {
    id: _id,
    logoUrl: _logo,
    webhookSecret: _secret,
    counts: _counts,
    collectUrl: _collect,
    createdAt: _created,
    ...settings
  } = space;
  return settings;
}

/* ── Multipart ─────────────────────────────────────────────────────────────── */

export class MultipartForm {
  readonly payload: Buffer;
  readonly contentType: string;

  constructor(
    fields: Record<string, string | undefined>,
    files: Record<string, { data: Buffer; filename: string; type: string }> = {},
  ) {
    const boundary = `----kindwall${Math.random().toString(16).slice(2)}`;
    const parts: Buffer[] = [];
    for (const [name, value] of Object.entries(fields)) {
      if (value === undefined) continue;
      parts.push(
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`,
        ),
      );
    }
    for (const [name, file] of Object.entries(files)) {
      parts.push(
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="${name}"; filename="${file.filename}"\r\nContent-Type: ${file.type}\r\n\r\n`,
        ),
        file.data,
        Buffer.from("\r\n"),
      );
    }
    parts.push(Buffer.from(`--${boundary}--\r\n`));
    this.payload = Buffer.concat(parts);
    this.contentType = `multipart/form-data; boundary=${boundary}`;
  }
}

export const PNG = Buffer.from(
  "89504e470d0a1a0a0000000d4948445200000001000000010806000000" +
    "1f15c4890000000d49444154789c6360f8cfc0f01f0005000201e2b1" +
    "6c6b0000000049454e44ae426082",
  "hex",
);
export const WEBM = Buffer.concat([
  Buffer.from("1a45dfa39f4286810142f7810142f2", "hex"),
  Buffer.alloc(2048, 7),
]);
export const MP4 = Buffer.concat([
  Buffer.from("0000001866747970", "hex"),
  Buffer.from("isom"),
  Buffer.alloc(512, 1),
]);

export const image = (data = PNG) => ({ data, filename: "me.png", type: "image/png" });
export const video = (data = WEBM) => ({ data, filename: "clip.webm", type: "video/webm" });

/** Sends a testimonial the way the collection page does, with a fresh form token. */
export async function submit(
  server: TestServer,
  slug: string,
  fields: Record<string, string | undefined> = {},
  files: ConstructorParameters<typeof MultipartForm>[1] = {},
) {
  const visitor = new Browser(server.app);
  const page = await visitor.get(`/api/public/spaces/${slug}`);
  if (page.status !== 200) throw new Error(`No collection page ${slug}: ${page.body}`);
  const form = new MultipartForm(
    {
      body: "Kindwall saved us an afternoon every single week.",
      authorName: "Dana Scully",
      consent: "true",
      formToken: page.json<PublicSpace>().formToken,
      ...fields,
    },
    files,
  );
  return visitor.send("POST", `/api/public/spaces/${slug}/testimonials`, form);
}
