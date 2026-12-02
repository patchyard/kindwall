import {
  createHash,
  createHmac,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
  type BinaryLike,
  type ScryptOptions,
} from "node:crypto";

const scrypt = (password: BinaryLike, salt: BinaryLike, length: number, options: ScryptOptions) =>
  new Promise<Buffer>((resolve, reject) =>
    scryptCallback(password, salt, length, options, (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  );

/** A random, URL-safe token with `bytes` of entropy. */
export function token(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function hmac(secret: string, value: string): string {
  return createHmac("sha256", secret).update(value).digest("base64url");
}

/** Compares two strings in constant time. */
export function sameString(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/* ── Passwords ─────────────────────────────────────────────────────────────── */

const COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEY_LENGTH = 32;

/** `scrypt:<N>:<r>:<p>:<salt>:<key>`, so the cost can be raised later without breaking logins. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password.normalize("NFKC"), salt, KEY_LENGTH, COST);
  return [
    "scrypt",
    COST.N,
    COST.r,
    COST.p,
    salt.toString("base64url"),
    key.toString("base64url"),
  ].join(":");
}

export async function checkPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, n, r, p, salt, key] = stored.split(":");
  if (scheme !== "scrypt" || !salt || !key) return false;
  const expected = Buffer.from(key, "base64url");
  const actual = await scrypt(
    password.normalize("NFKC"),
    Buffer.from(salt, "base64url"),
    expected.length,
    {
      N: Number(n),
      r: Number(r),
      p: Number(p),
      maxmem: COST.maxmem,
    },
  );
  return timingSafeEqual(actual, expected);
}

/** A hash to compare against when the email is unknown, so both paths take as long. */
export const UNKNOWN_USER_HASH = await hashPassword(token());

/* ── Collection form tokens ────────────────────────────────────────────────── */

/**
 * The collection page gets a signed token naming the space and when the form was loaded. A
 * submission must bring it back: too soon means a bot, too late means a stale tab.
 */
export function issueFormToken(secret: string, spaceId: string, nowMs: number): string {
  const issued = nowMs.toString(36);
  return `${issued}.${hmac(secret, `form|${spaceId}|${issued}`)}`;
}

export type FormTokenCheck = "ok" | "invalid" | "expired" | "too_fast";

const FORM_TOKEN_LIFETIME_MS = 24 * 60 * 60 * 1000;

export function checkFormToken(
  secret: string,
  spaceId: string,
  formToken: string,
  minSeconds: number,
  nowMs: number,
): FormTokenCheck {
  const [issued, signature] = formToken.split(".");
  if (!issued || !signature || !sameString(signature, hmac(secret, `form|${spaceId}|${issued}`))) {
    return "invalid";
  }
  const issuedMs = parseInt(issued, 36);
  if (!Number.isFinite(issuedMs) || issuedMs > nowMs + 60_000) return "invalid";
  const age = nowMs - issuedMs;
  if (age > FORM_TOKEN_LIFETIME_MS) return "expired";
  if (age < minSeconds * 1000) return "too_fast";
  return "ok";
}
