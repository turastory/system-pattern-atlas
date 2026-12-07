import { describe, expect, it } from "vitest";

import {
  nextIndex,
  pick,
  watchService,
  type Instance,
} from "@/snippets/service-discovery/discovery";

const entry = (address: string) => ({ Service: { Address: address, Port: 8080 } });

describe("nextIndex", () => {
  it("follows X-Consul-Index, resets when it goes backwards and never blocks on 0", () => {
    expect(nextIndex(1, 42)).toBe(42);
    expect(nextIndex(42, 40)).toBe(1);
    expect(nextIndex(1, 0)).toBe(1);
  });
});

describe("pick", () => {
  it("goes round robin and returns undefined for an empty list", () => {
    expect([0, 1, 2, 3].map((n) => pick(["a", "b"], n))).toEqual(["a", "b", "a", "b"]);
    expect(pick([], 0)).toBeUndefined();
  });
});

describe("watchService", () => {
  it("sends the last index back and reports every list it gets", async () => {
    const answers = [
      { index: "10", body: [entry("10.89.0.11"), entry("10.89.0.12")] },
      { index: "11", body: [entry("10.89.0.11")] },
    ];
    const urls: string[] = [];
    const seen: Instance[][] = [];
    const controller = new AbortController();
    const fakeFetch = (async (url: string) => {
      urls.push(url);
      const answer = answers.shift();
      if (!answer) {
        controller.abort();
        throw new Error("aborted");
      }
      return new Response(JSON.stringify(answer.body), {
        headers: { "X-Consul-Index": answer.index },
      });
    }) as typeof fetch;
    await watchService({
      consul: "http://consul:8500",
      service: "web",
      onChange: (list) => seen.push(list),
      signal: controller.signal,
      fetch: fakeFetch,
    });
    expect(urls.map((url) => new URL(url).searchParams.get("index"))).toEqual(["1", "10", "11"]);
    expect(urls[0]).toContain("passing=true");
    expect(seen.map((list) => list.map((item) => item.address))).toEqual([
      ["10.89.0.11", "10.89.0.12"],
      ["10.89.0.11"],
    ]);
  });
});
