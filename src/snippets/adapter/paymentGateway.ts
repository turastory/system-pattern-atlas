/**
 * Object adapters: checkout is written against `PaymentGateway` (the target), and each adapter
 * wraps one payment SDK's client (the adaptee) to fit it. Swapping SDKs means writing another
 * adapter and changing the line that builds it; checkout code does not change.
 */

/** The interface checkout expects. */
export interface PaymentGateway {
  charge(reference: string, cents: number): Promise<string>;
  refund(chargeId: string, cents: number): Promise<void>;
}

/** The shape of the SDK in use today: one call creates and settles a payment. */
export interface AcmeClient {
  createPayment(req: { amountCents: number; currency: string; reference: string }): Promise<{
    id: string;
    status: "succeeded" | "failed";
  }>;
  refundPayment(paymentId: string, amountCents: number): Promise<void>;
}

/** The shape of the SDK being moved to: authorize, then capture; money in minor units. */
export interface ZetaApi {
  authorize(money: { minor: number; currency: string }, idempotencyKey: string): Promise<string>;
  capture(authorizationId: string): Promise<string>;
  reverse(chargeRef: string, money: { minor: number; currency: string }): Promise<void>;
}

export class AcmeGateway implements PaymentGateway {
  constructor(private readonly client: AcmeClient) {}

  async charge(reference: string, cents: number): Promise<string> {
    const payment = await this.client.createPayment({
      amountCents: cents,
      currency: "USD",
      reference,
    });
    if (payment.status !== "succeeded") throw new Error(`payment ${payment.status}`);
    return payment.id;
  }

  refund(chargeId: string, cents: number): Promise<void> {
    return this.client.refundPayment(chargeId, cents);
  }
}

export class ZetaGateway implements PaymentGateway {
  constructor(private readonly api: ZetaApi) {}

  /** One charge is an authorization and a capture; the reference doubles as idempotency key. */
  async charge(reference: string, cents: number): Promise<string> {
    const authorization = await this.api.authorize({ minor: cents, currency: "USD" }, reference);
    return this.api.capture(authorization);
  }

  refund(chargeId: string, cents: number): Promise<void> {
    return this.api.reverse(chargeId, { minor: cents, currency: "USD" });
  }
}

/** Checkout code: it knows the gateway, not the SDK behind it. */
export async function placeOrder(
  gateway: PaymentGateway,
  orderId: string,
  cents: number,
): Promise<string> {
  return gateway.charge(`order-${orderId}`, cents);
}
