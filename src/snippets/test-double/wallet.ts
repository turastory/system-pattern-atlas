/*
 * A fake that stays true to the real implementation. FileAccountStore is the real store and
 * FakeAccountStore its in-memory stand-in; wallet.test.ts runs the same contract tests on both,
 * so a change to the store's rules has to reach the fake, and the wallet tests that use the fake
 * see it. Wallet takes its store and notifier through the constructor, the seam where a test
 * puts its doubles.
 */
import { readFile, writeFile } from "node:fs/promises";

export class NotFoundError extends Error {
  constructor(id: string) {
    super(`account not found: ${id}`);
    this.name = "NotFoundError";
  }
}

export class InsufficientFundsError extends Error {
  constructor() {
    super("insufficient funds");
    this.name = "InsufficientFundsError";
  }
}

export interface AccountStore {
  /** The balance in cents; rejects with NotFoundError for an account never written. */
  balance(id: string): Promise<number>;
  /** Writes a balance, creating the account when it is new; rejects a negative one. */
  setBalance(id: string, cents: number): Promise<void>;
}

/** The real store: a JSON file of balances, read and rewritten on every call. */
export class FileAccountStore implements AccountStore {
  private readonly path: string;

  constructor(path: string) {
    this.path = path;
  }

  private async load(): Promise<Record<string, number>> {
    try {
      return JSON.parse(await readFile(this.path, "utf8")) as Record<string, number>;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
      throw error;
    }
  }

  async balance(id: string): Promise<number> {
    const balances = await this.load();
    const cents = balances[id];
    if (cents === undefined) throw new NotFoundError(id);
    return cents;
  }

  async setBalance(id: string, cents: number): Promise<void> {
    if (cents < 0) throw new RangeError("negative balance");
    const balances = await this.load();
    balances[id] = cents;
    await writeFile(this.path, JSON.stringify(balances));
  }
}

/** In-memory stand-in for FileAccountStore; it must pass the same contract tests. */
export class FakeAccountStore implements AccountStore {
  private readonly balances = new Map<string, number>();

  async balance(id: string): Promise<number> {
    const cents = this.balances.get(id);
    if (cents === undefined) throw new NotFoundError(id);
    return cents;
  }

  async setBalance(id: string, cents: number): Promise<void> {
    if (cents < 0) throw new RangeError("negative balance");
    this.balances.set(id, cents);
  }
}

export interface Notifier {
  notify(id: string, message: string): Promise<void>;
}

export class Wallet {
  private readonly store: AccountStore;
  private readonly notifier: Notifier;

  constructor(store: AccountStore, notifier: Notifier) {
    this.store = store;
    this.notifier = notifier;
  }

  /** Reads an account, treating one that was never written as 0. */
  private async balance(id: string): Promise<number> {
    try {
      return await this.store.balance(id);
    } catch (error) {
      if (error instanceof NotFoundError) return 0;
      throw error;
    }
  }

  async deposit(id: string, cents: number): Promise<void> {
    await this.store.setBalance(id, (await this.balance(id)) + cents);
  }

  async transfer(from: string, to: string, cents: number): Promise<void> {
    if (from === to) throw new RangeError("same account");
    const fromBalance = await this.balance(from);
    const toBalance = await this.balance(to);
    if (fromBalance < cents) throw new InsufficientFundsError();
    await this.store.setBalance(from, fromBalance - cents);
    await this.store.setBalance(to, toBalance + cents);
    await this.notifier.notify(to, `received ${cents} cents from ${from}`);
  }
}
