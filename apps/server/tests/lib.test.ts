import { describe, expect, it } from "vitest";
import { parseRange } from "../src/files/send";
import {
  checkFormToken,
  checkPassword,
  hashPassword,
  issueFormToken,
  sameString,
} from "../src/lib/crypto";
import { csvCell, csvRow } from "../src/lib/csv";
import { Jobs } from "../src/lib/jobs";
import { imageType, videoType } from "../src/lib/sniff";
import { freeSlug, isUniqueViolation } from "../src/lib/slug";
import { isInternalAddress, signature } from "../src/webhooks";
import { verifyKindwallSignature } from "./verify-signature";
import { MP4, PNG, WEBM } from "./helpers";

describe("passwords", () => {
  it("accepts the right password and refuses others", async () => {
    const stored = await hashPassword("correct horse battery");
    expect(stored).toMatch(/^scrypt:32768:8:1:/);
    expect(await checkPassword("correct horse battery", stored)).toBe(true);
    expect(await checkPassword("correct horse batterY", stored)).toBe(false);
    expect(await checkPassword("anything", "md5:abc")).toBe(false);
  });

  it("gives the same password a different hash each time", async () => {
    expect(await hashPassword("same")).not.toBe(await hashPassword("same"));
  });

  it("compares strings in constant time without throwing on different lengths", () => {
    expect(sameString("abc", "abc")).toBe(true);
    expect(sameString("abc", "abcd")).toBe(false);
  });
});

describe("form tokens", () => {
  const secret = "s".repeat(40);
  const t0 = Date.UTC(2026, 11, 1);

  it("is accepted between the minimum time and a day later", () => {
    const formToken = issueFormToken(secret, "space-1", t0);
    expect(checkFormToken(secret, "space-1", formToken, 4, t0 + 1000)).toBe("too_fast");
    expect(checkFormToken(secret, "space-1", formToken, 4, t0 + 5000)).toBe("ok");
    expect(checkFormToken(secret, "space-1", formToken, 4, t0 + 25 * 3600 * 1000)).toBe("expired");
  });

  it("only works for its own space and its own server", () => {
    const formToken = issueFormToken(secret, "space-1", t0);
    expect(checkFormToken(secret, "space-2", formToken, 0, t0)).toBe("invalid");
    expect(checkFormToken("x".repeat(40), "space-1", formToken, 0, t0)).toBe("invalid");
    expect(checkFormToken(secret, "space-1", "garbage", 0, t0)).toBe("invalid");
    expect(checkFormToken(secret, "space-1", formToken.replace(/^\w+/, "zzzzzzzz"), 0, t0)).toBe(
      "invalid",
    );
  });
});

describe("file types", () => {
  it("recognises images and videos by their first bytes", () => {
    expect(imageType(PNG)).toBe("image/png");
    expect(imageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(imageType(Buffer.from("RIFF0000WEBPVP8 "))).toBe("image/webp");
    expect(imageType(Buffer.from("<svg onload=alert(1)>"))).toBeNull();
    expect(videoType(WEBM)).toBe("video/webm");
    expect(videoType(MP4)).toBe("video/mp4");
    expect(videoType(PNG)).toBeNull();
  });
});

describe("CSV", () => {
  it("quotes where needed and defuses spreadsheet formulas", () => {
    expect(csvCell('He said "wow", twice')).toBe('"He said ""wow"", twice"');
    expect(csvCell('=HYPERLINK("http://evil")')).toBe('"\'=HYPERLINK(""http://evil"")"');
    expect(csvCell("+1 555")).toBe("'+1 555");
    expect(csvCell(null)).toBe("");
    expect(csvRow(["a", ["x", "y"], 3])).toBe("a,x; y,3");
  });
});

describe("ranges", () => {
  it("reads single byte ranges, open-ended ranges and suffixes", () => {
    expect(parseRange(undefined, 100)).toBeNull();
    expect(parseRange("bytes=0-9", 100)).toEqual({ start: 0, end: 9 });
    expect(parseRange("bytes=90-", 100)).toEqual({ start: 90, end: 99 });
    expect(parseRange("bytes=-10", 100)).toEqual({ start: 90, end: 99 });
    expect(parseRange("bytes=50-500", 100)).toEqual({ start: 50, end: 99 });
    expect(parseRange("bytes=100-", 100)).toBe("unsatisfiable");
    expect(parseRange("bytes=0-1,5-6", 100)).toBeNull();
  });
});

describe("webhook addresses", () => {
  it("treats private, local and reserved addresses as internal", () => {
    for (const address of [
      "127.0.0.1",
      "10.1.2.3",
      "172.16.0.1",
      "192.168.1.1",
      "169.254.169.254",
      "100.64.0.1",
      "0.0.0.0",
      "224.0.0.1",
      "::1",
      "fd00::1",
      "fe80::1",
      "::ffff:127.0.0.1",
      "not-an-ip",
    ]) {
      expect(isInternalAddress(address), address).toBe(true);
    }
    for (const address of ["93.184.216.34", "1.1.1.1", "2606:4700:4700::1111", "172.32.0.1"]) {
      expect(isInternalAddress(address), address).toBe(false);
    }
  });

  it("signs payloads in a way receivers can check", () => {
    const now = Math.floor(Date.now() / 1000);
    const header = signature("whsec_test", '{"event":"test"}', now);
    expect(header).toMatch(/^t=\d+,v1=[\w-]+$/);
    expect(verifyKindwallSignature("whsec_test", '{"event":"test"}', header)).toBe(true);
    expect(verifyKindwallSignature("whsec_other", '{"event":"test"}', header)).toBe(false);
    expect(verifyKindwallSignature("whsec_test", '{"event":"tampered"}', header)).toBe(false);
    const old = signature("whsec_test", "{}", now - 3600);
    expect(verifyKindwallSignature("whsec_test", "{}", old)).toBe(false);
  });
});

describe("slugs", () => {
  it("uses the name, then adds a suffix when it's taken", async () => {
    expect(await freeSlug("Acme Analytics", async () => false, "space")).toBe("acme-analytics");
    const taken = new Set(["acme-analytics"]);
    const slug = await freeSlug("Acme Analytics", async (s) => taken.has(s), "space");
    expect(slug).toMatch(/^acme-analytics-[a-z0-9]{4}$/);
    expect(await freeSlug("!!", async () => false, "space")).toBe("space");
  });

  it("spots unique violations, also when wrapped", () => {
    expect(isUniqueViolation({ code: "23505" })).toBe(true);
    expect(isUniqueViolation({ cause: { code: "23505" } })).toBe(true);
    expect(isUniqueViolation(new Error("nope"))).toBe(false);
  });
});

describe("background jobs", () => {
  it("reports failures instead of throwing, and can be waited for", async () => {
    const failures: string[] = [];
    const jobs = new Jobs((label) => failures.push(label));
    let done = false;
    jobs.run("slow", async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      done = true;
    });
    jobs.run("broken", async () => {
      throw new Error("nope");
    });
    await jobs.idle();
    expect(done).toBe(true);
    expect(failures).toEqual(["broken"]);
  });
});
