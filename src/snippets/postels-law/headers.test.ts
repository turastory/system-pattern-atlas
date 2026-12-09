import { describe, expect, it } from "vitest";

import { LENIENT, parseFields, STRICT, type Tolerance } from "@/snippets/postels-law/headers";

describe("postels-law parseFields", () => {
  it("reads a well-formed section strictly", () => {
    expect(parseFields("Host: example.com\r\nContent-Length: 5\r\n\r\n", STRICT)).toEqual({
      ok: true,
      fields: [
        { name: "Host", value: "example.com" },
        { name: "Content-Length", value: "5" },
      ],
      contentLength: 5,
    });
  });

  it.each([
    ["Host : example.com\r\n\r\n", "space-before-colon"],
    ["X-Note: one\r\n two\r\n\r\n", "obs-fold"],
    ["Host: example.com\n\n", "bare-lf"],
    ["Content-Length: 5\r\nContent-Length: 50\r\n\r\n", "conflicting-content-length"],
  ] as const)("rejects %j strictly as %s and accepts it leniently", (raw, mistake) => {
    expect(parseFields(raw, STRICT)).toMatchObject({ ok: false, mistake });
    expect(parseFields(raw, LENIENT).ok).toBe(true);
  });

  it("repairs what it accepts", () => {
    const result = parseFields("Host : example.com\r\nX-Note: one\r\n two\r\n\r\n", LENIENT);
    expect(result.ok && result.fields).toEqual([
      { name: "Host", value: "example.com" },
      { name: "X-Note", value: "one two" },
    ]);
  });

  it("gives two tolerant readers two different body lengths (RFC 9112 section 11.2)", () => {
    const raw = "Content-Length: 5\r\nContent-Length: 50\r\n\r\n";
    const last: Tolerance = { ...LENIENT, contentLength: "last" };
    expect(parseFields(raw, LENIENT)).toMatchObject({ ok: true, contentLength: 5 });
    expect(parseFields(raw, last)).toMatchObject({ ok: true, contentLength: 50 });
    expect(parseFields("Content-Length: 5\r\nContent-Length: 5\r\n\r\n", STRICT)).toMatchObject({
      ok: true,
      contentLength: 5,
    });
  });
});
