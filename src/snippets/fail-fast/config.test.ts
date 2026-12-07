import { describe, expect, it } from "vitest";

import { boot, ConfigError, loadConfig, type Env } from "@/snippets/fail-fast/config";

const good = { REFUND_WEBHOOK_URL: "https://hooks.example.com/refund", DISCOUNT_RATE: "0.15" };

function problemsOf(settings: Env): readonly string[] {
  try {
    loadConfig(settings);
  } catch (error) {
    if (error instanceof ConfigError) return error.problems;
    throw error;
  }
  return [];
}

describe("fail-fast config.ts", () => {
  it("accepts a complete, valid environment", () => {
    const config = loadConfig(good);
    expect(config.refundWebhookUrl.host).toBe("hooks.example.com");
    expect(config.discountRate).toBe(0.15);
  });

  it("rejects a webhook URL without a scheme, naming the variable", () => {
    expect(problemsOf({ ...good, REFUND_WEBHOOK_URL: "hooks.example.com/refund" })).toEqual([
      'REFUND_WEBHOOK_URL="hooks.example.com/refund": not an absolute URL',
    ]);
    expect(problemsOf({ ...good, REFUND_WEBHOOK_URL: "ftp://hooks.example.com" })[0]).toContain(
      "want http or https",
    );
  });

  it("rejects a percentage where a fraction is expected", () => {
    for (const raw of ["15", "-0.1", "1", "abc", ""])
      expect(problemsOf({ ...good, DISCOUNT_RATE: raw }), raw).toHaveLength(1);
    expect(problemsOf({ ...good, DISCOUNT_RATE: "0" })).toEqual([]);
  });

  it("reports every bad variable at once", () => {
    expect(problemsOf({ DISCOUNT_RATE: "15" })).toEqual([
      "REFUND_WEBHOOK_URL is required",
      'DISCOUNT_RATE="15": want a fraction in [0, 1), such as 0.15 for 15%',
    ]);
  });

  it("returns exit code 1 without serving when the config is bad", () => {
    const messages: string[] = [];
    let served = 0;
    const serve = () => {
      served += 1;
    };
    const report = (message: string) => {
      messages.push(message);
    };
    expect(boot({ DISCOUNT_RATE: "15" }, serve, report)).toBe(1);
    expect(served).toBe(0);
    expect(messages[0]).toContain("DISCOUNT_RATE");
    expect(boot(good, serve, report)).toBe(0);
    expect(served).toBe(1);
  });
});
