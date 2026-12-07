import { describe, expect, it } from "vitest";

import {
  ConfiguredNotifier,
  createMailer,
  Notifier,
  SendApiMailer,
  SmtpMailer,
  type MailConfig,
  type Mailer,
  type SmtpOptions,
} from "@/snippets/factory-method/mailer";

const config: MailConfig = {
  provider: "smtp",
  from: "shop@example.com",
  smtpHost: "relay",
  smtpPort: 2525,
  smtpTimeoutMs: 1000,
  sendApiUrl: "https://mail.example.com/send",
};

/** A test creator: overriding the factory method is all it takes to swap the product. */
class RecordingNotifier extends Notifier {
  readonly sent: string[] = [];

  protected createMailer(): Mailer {
    return {
      send: async (to, subject) => {
        this.sent.push(`${to}|${subject}`);
      },
    };
  }
}

describe("factory method", () => {
  it("lets a subclass decide which mailer the creator uses", async () => {
    const notifier = new RecordingNotifier();
    await notifier.sendWelcome("kim@example.com");
    await notifier.sendInvoice("kim@example.com");
    expect(notifier.sent).toEqual(["kim@example.com|Welcome", "kim@example.com|Your invoice"]);
  });

  it("builds the configured product in one place", () => {
    const smtp = createMailer(config);
    expect(smtp).toBeInstanceOf(SmtpMailer);
    expect((smtp as SmtpMailer).options).toEqual({
      host: "relay",
      port: 2525,
      from: "shop@example.com",
      timeoutMs: 1000,
    });
    const api = createMailer({ ...config, provider: "sendapi" });
    expect(api).toBeInstanceOf(SendApiMailer);
    expect((api as SendApiMailer).url).toBe("https://mail.example.com/send");
  });

  it("is what the production creator calls", () => {
    class Probe extends ConfiguredNotifier {
      mailer(): Mailer {
        return this.createMailer();
      }
    }
    expect(new Probe(config).mailer()).toBeInstanceOf(SmtpMailer);
  });

  it("rejects an options literal that leaves out a required field", () => {
    // @ts-expect-error timeoutMs is missing; TypeScript requires every non-optional property.
    const options: SmtpOptions = { host: "relay", port: 2525, from: "shop@example.com" };
    expect(options).not.toHaveProperty("timeoutMs");
  });
});
