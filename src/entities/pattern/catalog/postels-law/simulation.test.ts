import { describe, expect, it } from "vitest";

import {
  CORPUS,
  MISTAKES,
  rejectedAtEnd,
  SPLIT_EXAMPLE,
  WORLDS,
} from "@/entities/pattern/catalog/postels-law/simulation";
import { LENIENT, parseFields, STRICT } from "@/snippets/postels-law/headers";

// The lab's sender (research/verify/postels-law/lab/world.go Message) with every mistake on.
const allMistakes =
  "Host: api.example.com\n" +
  "Content-Type : application/json\n" +
  "X-Trace: dead\n beef\n" +
  `Content-Length: ${SPLIT_EXAMPLE.first}\n` +
  `Content-Length: ${SPLIT_EXAMPLE.last}\n\n`;

describe("postels-law model over the recorded runs", () => {
  it("headers.ts reads the lab's messages the way the Go lab did", () => {
    expect(parseFields(allMistakes, STRICT)).toMatchObject({ ok: false, mistake: "bare-lf" });
    expect(parseFields(allMistakes, LENIENT)).toMatchObject({
      ok: true,
      contentLength: SPLIT_EXAMPLE.first,
    });
    expect(parseFields(allMistakes, { ...LENIENT, contentLength: "last" })).toMatchObject({
      contentLength: SPLIT_EXAMPLE.last,
    });
  });

  it("keeps the corpus counts consistent", () => {
    expect(CORPUS.strictOk + CORPUS.quirky).toBe(CORPUS.size);
    expect(CORPUS.lenientOk).toBe(CORPUS.size);
    expect(CORPUS.disagree).toBe(CORPUS.byMistake["conflicting-content-length"]);
    expect(Object.keys(CORPUS.byMistake)).toEqual(MISTAKES);
  });

  it("ends the worlds in order of how strict they started", () => {
    const ends = [WORLDS.lenient, WORLDS.oneStrict, WORLDS.twoStrict, WORLDS.strict].map((w) =>
      w.quirky.at(-1)!,
    );
    expect(ends).toEqual([75, 38, 7, 0]);
    expect(rejectedAtEnd("lenient")).toBe(75);
    const by = WORLDS.lenient.breakageBy;
    expect(by["space-before-colon"] + by["obs-fold"] + by["bare-lf"]).toBe(75);
  });
});
