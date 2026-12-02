import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, request, toApiError, withQuery } from "../lib/api";

function stubFetch(response: Response) {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe("request", () => {
  it("sends JSON with the dashboard header on changes, and the cookie", async () => {
    const fetchMock = stubFetch(new Response(JSON.stringify({ id: "s1" }), { status: 201 }));
    const result = await request<{ id: string }>("/api/spaces", { json: { name: "Acme" } });
    expect(result).toEqual({ id: "s1" });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/spaces");
    expect(init?.method).toBe("POST");
    expect(init?.credentials).toBe("same-origin");
    const headers = init?.headers as Record<string, string>;
    expect(headers["x-kindwall-client"]).toBe("dashboard");
    expect(headers["Content-Type"]).toBe("application/json");
    expect(init?.body).toBe('{"name":"Acme"}');
  });

  it("leaves the header off reads", async () => {
    const fetchMock = stubFetch(new Response("{}", { status: 200 }));
    await request("/api/spaces");
    const headers = fetchMock.mock.calls[0]![1]?.headers as Record<string, string>;
    expect(headers["x-kindwall-client"]).toBeUndefined();
  });

  it("sends uploads as multipart, with the header and no JSON content type", async () => {
    const fetchMock = stubFetch(new Response("{}", { status: 200 }));
    const form = new FormData();
    form.set("file", new Blob(["x"], { type: "image/png" }), "logo.png");
    await request("/api/spaces/s1/logo", { method: "PUT", form });
    const init = fetchMock.mock.calls[0]![1]!;
    expect(init.body).toBe(form);
    const headers = init.headers as Record<string, string>;
    expect(headers["Content-Type"]).toBeUndefined();
    expect(headers["x-kindwall-client"]).toBe("dashboard");
  });

  it("returns nothing for 204", async () => {
    stubFetch(new Response(null, { status: 204 }));
    await expect(request("/api/account/logout", { method: "POST" })).resolves.toBeUndefined();
  });

  it("turns error bodies into ApiError with field messages", async () => {
    stubFetch(
      new Response(
        JSON.stringify({
          error: {
            code: "invalid_input",
            message: "Check the highlighted fields.",
            fields: { name: "Name the space." },
          },
        }),
        { status: 400 },
      ),
    );
    const error = await request("/api/spaces", { json: {} }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe("invalid_input");
    expect((error as ApiError).field("name")).toBe("Name the space.");
  });

  it("explains a failed connection", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))),
    );
    const error = (await request("/api/account").catch((e: unknown) => e)) as ApiError;
    expect(error.code).toBe("network");
    expect(error.message).toMatch(/Can't reach the server/);
  });
});

describe("toApiError", () => {
  it("falls back to a readable message when the body isn't ours", () => {
    const error = toApiError(413, "<html>Payload Too Large</html>");
    expect(error.status).toBe(413);
    expect(error.message).toBe("That file is too large.");
    expect(error.fields).toEqual({});
  });
});

describe("withQuery", () => {
  it("skips empty values", () => {
    expect(
      withQuery("/api/testimonials", { status: "pending", q: "", before: undefined, limit: 30 }),
    ).toBe("/api/testimonials?status=pending&limit=30");
  });
});
