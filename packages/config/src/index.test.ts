import { describe, expect, it } from "vitest";
import { ConfigError, readConfig } from "./index";

const minimal = {
  APP_URL: "https://kindwall.example.com",
  DATABASE_URL: "postgres://kindwall:secret@db:5432/kindwall",
};

function problemsWith(env: Record<string, string>): string[] {
  try {
    readConfig(env);
  } catch (error) {
    if (error instanceof ConfigError) return error.problems;
    throw error;
  }
  return [];
}

describe("readConfig", () => {
  it("needs only the address and the database", () => {
    const config = readConfig(minimal);
    expect(config).toMatchObject({
      PORT: 3000,
      STORAGE_DRIVER: "local",
      ALLOW_SIGNUP: true,
      MIN_FORM_SECONDS: 4,
      MAX_VIDEO_BYTES: 40 * 1024 * 1024,
      videoEnabled: true,
      emailEnabled: false,
      isProduction: false,
    });
  });

  it("treats empty variables as not set, and reads switches loosely", () => {
    const config = readConfig({ ...minimal, PORT: "", ALLOW_SIGNUP: "No", TRUST_PROXY: "on" });
    expect(config.PORT).toBe(3000);
    expect(config.ALLOW_SIGNUP).toBe(false);
    expect(config.TRUST_PROXY).toBe(true);
    expect(problemsWith({ ...minimal, ALLOW_SIGNUP: "maybe" })).toEqual([
      'ALLOW_SIGNUP "maybe" isn\'t true or false',
    ]);
  });

  it("lists every problem at once", () => {
    const problems = problemsWith({
      DATABASE_URL: "mysql://nope",
      PORT: "eighty",
      MAX_VIDEO_BYTES: "-1",
    });
    expect(problems.map((p) => p.split(" ")[0]).sort()).toEqual([
      "APP_URL",
      "DATABASE_URL",
      "MAX_VIDEO_BYTES",
      "PORT",
    ]);
  });

  it("turns video off with MAX_VIDEO_BYTES=0", () => {
    expect(readConfig({ ...minimal, MAX_VIDEO_BYTES: "0" }).videoEnabled).toBe(false);
  });

  it("checks settings that go together", () => {
    expect(problemsWith({ ...minimal, STORAGE_DRIVER: "s3", S3_BUCKET: "b" })).toEqual([
      "STORAGE_DRIVER=s3 also needs S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY",
    ]);
    expect(problemsWith({ ...minimal, SMTP_URL: "smtp://mail.example.com" })[0]).toMatch(
      /SMTP_FROM/,
    );
    expect(problemsWith({ ...minimal, SMTP_URL: "https://mail" })[0]).toMatch(/smtp:\/\//);
    expect(
      readConfig({
        ...minimal,
        SMTP_URL: "smtps://u:p@mail.example.com",
        SMTP_FROM: "K <k@example.com>",
      }).emailEnabled,
    ).toBe(true);
    expect(problemsWith({ ...minimal, APP_SECRET: "too-short" })[0]).toMatch(/32 characters/);
    expect(problemsWith({ ...minimal, AUTO_GENERATE_SECRETS: "false" })[0]).toMatch(/APP_SECRET/);
  });

  it("uses Render's public address when APP_URL isn't set", () => {
    const config = readConfig({
      DATABASE_URL: minimal.DATABASE_URL,
      RENDER_EXTERNAL_URL: "https://kindwall.onrender.com",
    });
    expect(config.APP_URL).toBe("https://kindwall.onrender.com");
  });
});
