import { describe, expect, it } from "vitest";

import {
  composeSignup,
  MemoryUserStore,
  SignupService,
  type Clock,
  type Mailer,
} from "@/snippets/dependency-injection/signup";

class FakeMailer implements Mailer {
  readonly sent: string[] = [];
  private readonly accepts: boolean;
  constructor(accepts = true) {
    this.accepts = accepts;
  }
  async send(to: string, template: string): Promise<boolean> {
    if (this.accepts) this.sent.push(`${to}:${template}`);
    return this.accepts;
  }
}
const at = (iso: string): Clock => ({ now: () => new Date(iso) });
const signupAt = at("2024-02-20T10:00:00.000Z");

describe("dependency-injection signup.ts", () => {
  it("stores a new user under a normalised email", async () => {
    const store = new MemoryUserStore();
    const service = new SignupService(store, new FakeMailer(), signupAt);
    expect((await service.signup(" Kim@Example.com ")).status).toBe("created");
    expect(store.users.has("kim@example.com")).toBe(true);
  });

  it("rejects a duplicate and an invalid email", async () => {
    const store = new MemoryUserStore();
    await store.add("kim@example.com", new Date(0));
    const service = new SignupService(store, new FakeMailer(), signupAt);
    expect(await service.signup("kim@example.com")).toEqual({
      status: "rejected",
      reason: "duplicate",
    });
    expect(await service.signup("kim")).toEqual({ status: "rejected", reason: "invalid_email" });
  });

  it("sends a welcome mail", async () => {
    const mailer = new FakeMailer();
    await new SignupService(new MemoryUserStore(), mailer, signupAt).signup("lee@example.com");
    expect(mailer.sent).toEqual(["lee@example.com:welcome"]);
  });

  it("ends the trial 14 days later across a leap day, with a fixed clock", async () => {
    const result = await new SignupService(
      new MemoryUserStore(),
      new FakeMailer(),
      signupAt,
    ).signup("park@example.com");
    expect(result.status === "created" && result.trialEndsAt.toISOString()).toBe(
      "2024-03-05T10:00:00.000Z",
    );
  });

  it("keeps the user when the mailer fails", async () => {
    const store = new MemoryUserStore();
    const result = await new SignupService(store, new FakeMailer(false), signupAt).signup(
      "choi@example.com",
    );
    expect(result).toMatchObject({ status: "created", mailSent: false });
    expect(store.users.has("choi@example.com")).toBe(true);
  });

  it("builds the production graph in the composition root without touching the network", () => {
    expect(composeSignup({ mailUrl: "http://mail.internal" })).toBeInstanceOf(SignupService);
  });
});
