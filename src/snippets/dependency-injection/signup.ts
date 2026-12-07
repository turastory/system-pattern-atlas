/*
 * Constructor injection: SignupService declares what it needs (a store, a mailer, a clock) and
 * never builds them. `composeSignup` is the composition root, the one place that picks the
 * implementations; a test passes fakes instead.
 */

export interface UserStore {
  has(email: string): Promise<boolean>;
  add(email: string, trialEndsAt: Date): Promise<void>;
}

export interface Mailer {
  send(to: string, template: string): Promise<boolean>;
}

export interface Clock {
  now(): Date;
}

export const TRIAL_DAYS = 14;

export type SignupResult =
  | { readonly status: "created"; readonly trialEndsAt: Date; readonly mailSent: boolean }
  | { readonly status: "rejected"; readonly reason: "invalid_email" | "duplicate" };

export class SignupService {
  private readonly store: UserStore;
  private readonly mailer: Mailer;
  private readonly clock: Clock;

  constructor(store: UserStore, mailer: Mailer, clock: Clock) {
    this.store = store;
    this.mailer = mailer;
    this.clock = clock;
  }

  async signup(rawEmail: string): Promise<SignupResult> {
    const email = rawEmail.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+$/.test(email)) return { status: "rejected", reason: "invalid_email" };
    if (await this.store.has(email)) return { status: "rejected", reason: "duplicate" };
    const trialEndsAt = new Date(this.clock.now().getTime() + TRIAL_DAYS * 86_400_000);
    await this.store.add(email, trialEndsAt);
    const mailSent = await this.mailer.send(email, "welcome");
    return { status: "created", trialEndsAt, mailSent };
  }
}

/* ---------- Implementations ---------- */

export class MemoryUserStore implements UserStore {
  readonly users = new Map<string, Date>();
  async has(email: string): Promise<boolean> {
    return this.users.has(email);
  }
  async add(email: string, trialEndsAt: Date): Promise<void> {
    this.users.set(email, trialEndsAt);
  }
}

/** Posts to a mail API. The URL comes from the composition root, not from the environment. */
export class HttpMailer implements Mailer {
  private readonly url: string;
  constructor(url: string) {
    this.url = url;
  }
  async send(to: string, template: string): Promise<boolean> {
    const res = await fetch(`${this.url}/messages`, {
      method: "POST",
      body: JSON.stringify({ to, template }),
    });
    return res.ok;
  }
}

export const systemClock: Clock = { now: () => new Date() };

/* ---------- Composition root ---------- */

/** The one place that reads settings and builds the graph. Swap an implementation here. */
export function composeSignup(settings: { readonly mailUrl: string }): SignupService {
  return new SignupService(new MemoryUserStore(), new HttpMailer(settings.mailUrl), systemClock);
}
