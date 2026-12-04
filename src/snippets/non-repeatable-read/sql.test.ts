import { describe, expect, it } from "vitest";

import script from "@/snippets/non-repeatable-read/checkout.sql?raw";

/**
 * Static checks only. The script itself ran on postgres:17.12 in Docker: an order at the shown
 * price went in, and after another session changed the price the same call raised P0001
 * (research/verify/non-repeatable-read/verify-config.sh).
 * PL/pgSQL syntax: https://www.postgresql.org/docs/17/plpgsql-statements.html (SELECT INTO),
 * https://www.postgresql.org/docs/17/plpgsql-errors-and-messages.html (RAISE ... USING ERRCODE).
 */
describe("checkout.sql", () => {
  it("reads the price once, with FOR UPDATE", () => {
    const reads = [...script.matchAll(/SELECT price INTO[^;]*;/g)].map((match) => match[0]);
    expect(reads).toHaveLength(1);
    expect(reads[0]).toMatch(/FOR UPDATE;$/);
  });

  it("raises when the price differs, treating a missing product as different", () => {
    expect(script).toContain("IF v_price IS DISTINCT FROM p_shown_price THEN");
    expect(script).toMatch(/RAISE EXCEPTION[^;]*USING ERRCODE = 'P0001';/);
  });

  it("writes the order with the locked price", () => {
    expect(script).toContain(
      "INSERT INTO orders (product_id, price) VALUES (p_product_id, v_price)",
    );
  });
});
