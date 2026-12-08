import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  FakeAccountStore,
  FileAccountStore,
  InsufficientFundsError,
  NotFoundError,
  Wallet,
  type AccountStore,
} from "@/snippets/test-double/wallet";

const dirs: string[] = [];
afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function fileStore(): Promise<AccountStore> {
  const dir = await mkdtemp(join(tmpdir(), "test-double-"));
  dirs.push(dir);
  return new FileAccountStore(join(dir, "balances.json"));
}

// The contract: the real store and the fake must both pass it.
describe.each([
  ["FileAccountStore", fileStore],
  ["FakeAccountStore", async (): Promise<AccountStore> => new FakeAccountStore()],
])("%s contract", (_name, make) => {
  it("reads back what it wrote", async () => {
    const store = await make();
    await store.setBalance("kim", 1200);
    expect(await store.balance("kim")).toBe(1200);
  });

  it("rejects an unknown account with NotFoundError", async () => {
    await expect((await make()).balance("nobody")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("rejects a negative balance", async () => {
    await expect((await make()).setBalance("kim", -1)).rejects.toBeInstanceOf(RangeError);
  });
});

describe("Wallet on the fake (state verification)", () => {
  it("moves money to a new account and notifies the receiver", async () => {
    const store = new FakeAccountStore();
    await store.setBalance("kim", 1000);
    const notify = vi.fn(async () => {}); // a spy: records the calls, answers nothing
    await new Wallet(store, { notify }).transfer("kim", "park", 300);
    expect([await store.balance("kim"), await store.balance("park")]).toEqual([700, 300]);
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it("leaves both balances alone when funds are short", async () => {
    const store = new FakeAccountStore();
    await store.setBalance("kim", 100);
    const notify = vi.fn(async () => {});
    await expect(new Wallet(store, { notify }).transfer("kim", "lee", 300)).rejects.toBeInstanceOf(
      InsufficientFundsError,
    );
    await expect(store.balance("lee")).rejects.toBeInstanceOf(NotFoundError);
    expect(await store.balance("kim")).toBe(100);
    expect(notify).not.toHaveBeenCalled();
  });
});

describe("Wallet with a stub", () => {
  it("passes on a store error other than not found", async () => {
    // A stub: canned answers for a failure that is hard to cause with the real file.
    const store: AccountStore = {
      balance: vi.fn(async () => 1000),
      setBalance: vi.fn(async () => {
        throw new Error("disk full");
      }),
    };
    await expect(
      new Wallet(store, { notify: vi.fn(async () => {}) }).deposit("kim", 1),
    ).rejects.toThrow("disk full");
  });
});
