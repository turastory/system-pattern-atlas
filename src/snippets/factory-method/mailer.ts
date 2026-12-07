/*
 * Factory Method in TypeScript, in the class form GoF describe and in the function form.
 * Notifier (the creator) sends mail through createMailer(), the factory method; a subclass
 * decides which Mailer (the product) to build. createMailer(config) is the one place that names
 * the concrete classes, so a new required option or a new provider changes this file, not the
 * code that sends.
 */
import { connect } from "node:net";

/** The product: what the sending code needs. */
export interface Mailer {
  send(to: string, subject: string): Promise<void>;
}

export interface MailConfig {
  readonly provider: "smtp" | "sendapi";
  readonly from: string;
  readonly smtpHost: string;
  readonly smtpPort: number;
  readonly smtpTimeoutMs: number;
  readonly sendApiUrl: string;
}

/** Every option is required: an object literal that leaves one out doesn't compile. */
export interface SmtpOptions {
  readonly host: string;
  readonly port: number;
  readonly from: string;
  readonly timeoutMs: number;
}

export class SmtpMailer implements Mailer {
  constructor(readonly options: SmtpOptions) {}

  send(to: string, subject: string): Promise<void> {
    const { host, port, from, timeoutMs } = this.options;
    return new Promise((resolve, reject) => {
      const socket = connect({ host, port, timeout: timeoutMs }, () => {
        socket.end(`FROM ${from}\nTO ${to}\nSUBJECT ${subject}\n`, () => resolve());
      });
      socket.on("timeout", () => socket.destroy(new Error("smtp: timed out")));
      socket.on("error", reject);
    });
  }
}

export class SendApiMailer implements Mailer {
  constructor(
    readonly url: string,
    readonly from: string,
  ) {}

  async send(to: string, subject: string): Promise<void> {
    const res = await fetch(this.url, {
      method: "POST",
      body: new URLSearchParams({ from: this.from, to, subject }),
    });
    if (res.status !== 202) throw new Error(`sendapi: status ${res.status}`);
  }
}

/** The function form: callers get the interface and never name a concrete class. */
export function createMailer(config: MailConfig): Mailer {
  if (config.provider === "sendapi") return new SendApiMailer(config.sendApiUrl, config.from);
  return new SmtpMailer({
    host: config.smtpHost,
    port: config.smtpPort,
    from: config.from,
    timeoutMs: config.smtpTimeoutMs,
  });
}

/** The creator. Its operations call the factory method instead of `new`. */
export abstract class Notifier {
  protected abstract createMailer(): Mailer;

  sendWelcome(to: string): Promise<void> {
    return this.createMailer().send(to, "Welcome");
  }

  sendInvoice(to: string): Promise<void> {
    return this.createMailer().send(to, "Your invoice");
  }
}

/** The concrete creator used in production: it builds from the loaded config. */
export class ConfiguredNotifier extends Notifier {
  constructor(private readonly config: MailConfig) {
    super();
  }

  protected createMailer(): Mailer {
    return createMailer(this.config);
  }
}
