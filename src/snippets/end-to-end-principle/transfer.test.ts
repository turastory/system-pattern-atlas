import { describe, expect, it } from "vitest";

import { digest, expectedAttempts, sendVerified } from "@/snippets/end-to-end-principle/transfer";

const bytes = (text: string) => new TextEncoder().encode(text);

describe("end-to-end-principle sendVerified", () => {
  it("hashes with SHA-256", async () => {
    expect(await digest(bytes("abc"))).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("retries until the stored copy matches", async () => {
    let calls = 0;
    const attempts = await sendVerified(
      bytes("source file of the operating system"),
      async (file) => {
        calls++;
        const stored = file.slice();
        if (calls === 1) [stored[3], stored[4]] = [stored[4]!, stored[3]!]; // a byte pair swapped
        if (calls === 2) throw new Error("no acknowledgement");
        return digest(stored);
      },
      5,
    );
    expect(attempts).toBe(3);
  });

  it("gives up after maxAttempts", async () => {
    await expect(sendVerified(bytes("x"), async () => "0", 3)).rejects.toThrow(/every attempt/);
  });

  it("predicts exponential growth with length", () => {
    // One message in a hundred dropped, the paper's example: a 100-packet file needs 2.73 attempts.
    expect(expectedAttempts(100, 0.01)).toBeCloseTo(2.732, 3);
    expect(expectedAttempts(200, 0.01)).toBeGreaterThan(2 * expectedAttempts(100, 0.01));
    expect(expectedAttempts(64, 0)).toBe(1);
  });
});
