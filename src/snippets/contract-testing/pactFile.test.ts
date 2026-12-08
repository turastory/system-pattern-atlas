import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import raw from "@/snippets/contract-testing/order-web-order-api.json?raw";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const evidence = (file: string) =>
  readFileSync(resolve(process.cwd(), "evidence/verify/contract-testing", file), "utf8");
const results = Object.fromEntries(
  evidence("results.tsv")
    .trim()
    .split("\n")
    .map((line) => [line.slice(0, line.indexOf("\t")), line.slice(line.indexOf("\t") + 1)]),
);

interface Matcher {
  readonly match: string;
}
interface Interaction {
  readonly description: string;
  readonly providerStates: readonly { readonly name: string }[];
  readonly request: { readonly method: string; readonly path: string };
  readonly response: {
    readonly status: number;
    readonly body: { readonly content: Record<string, unknown>; readonly contentType: string };
    readonly matchingRules: {
      readonly body: Record<string, { readonly matchers: readonly Matcher[] }>;
    };
  };
}
const pact = JSON.parse(raw) as {
  readonly consumer: { readonly name: string };
  readonly provider: { readonly name: string };
  readonly interactions: readonly Interaction[];
  readonly metadata: {
    readonly pactSpecification: { readonly version: string };
    readonly "pact-js": { readonly version: string };
  };
};

describe("contract-testing order-web-order-api.json", () => {
  it("is the pact file the recorded consumer run wrote", () => {
    expect(pact).toEqual(JSON.parse(evidence("order-web-order-api.json")));
    expect(pact.metadata.pactSpecification.version).toBe("4.0");
    expect(pact.metadata["pact-js"].version).toBe(results.pact_js);
    expect(results.pact_file).toContain(`spec=4.0 interactions=${pact.interactions.length}`);
  });

  it("names the consumer and the provider the verifier looks up", () => {
    expect(pact.consumer.name).toBe("order-web");
    expect(pact.provider.name).toBe("order-api");
  });

  it("records one interaction, GET /orders/42, with the provider state it needs", () => {
    expect(pact.interactions).toHaveLength(1);
    const [get] = pact.interactions;
    expect(get?.request).toEqual({ method: "GET", path: "/orders/42" });
    expect(get?.providerStates).toEqual([{ name: "order 42 exists" }]);
    expect(get?.response.status).toBe(200);
  });

  it("asks only for the three fields the client reads, matched by type", () => {
    const response = pact.interactions[0]!.response;
    expect(Object.keys(response.body.content).sort()).toEqual(["currency", "id", "totalCents"]);
    expect(results.pact_file).toContain("fields=currency,id,totalCents");
    const rules = response.matchingRules.body;
    expect(rules["$.id"]?.matchers).toEqual([{ match: "integer" }]);
    expect(rules["$.totalCents"]?.matchers).toEqual([{ match: "integer" }]);
    expect(rules["$.currency"]?.matchers).toEqual([{ match: "type" }]);
  });

  it("failed verification against the release that renamed totalCents, and only that one", () => {
    expect(results.v2_pact_mismatch).toBe("Actual map is missing the following keys: totalCents");
    for (const version of ["v1", "v3", "v4"])
      expect(results[`${version}_pact_mismatch`]).toBe("none");
  });
});
