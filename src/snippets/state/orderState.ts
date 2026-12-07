/*
 * An order lifecycle as a state machine. The order is a discriminated union on `status`, so each
 * state carries only its own data, and `fire` is the one place that decides which event each
 * state accepts. An event a state doesn't list is rejected, and the order stays as it was. The
 * `never` assignments stop compiling when a status or an event is added and not handled.
 */

export type Order =
  | { readonly status: "created" }
  | { readonly status: "paid"; readonly paymentId: string }
  | { readonly status: "packed"; readonly paymentId: string; readonly parcelId: string }
  | { readonly status: "shipped"; readonly trackingNo: string }
  | { readonly status: "delivered" }
  | { readonly status: "cancelled"; readonly refund?: string };

export type OrderEvent =
  | { readonly type: "pay"; readonly paymentId: string }
  | { readonly type: "pack"; readonly parcelId: string }
  | { readonly type: "ship"; readonly trackingNo: string }
  | { readonly type: "deliver" }
  | { readonly type: "cancel" };

export type Fired =
  | { readonly ok: true; readonly order: Order }
  | { readonly ok: false; readonly order: Order; readonly reason: string };

const rejected = (order: Order, event: OrderEvent): Fired => ({
  ok: false,
  order,
  reason: `${event.type} in ${order.status}`,
});

/** Applies an event to an order and returns the next order, or the same one with a reason. */
export function fire(order: Order, event: OrderEvent): Fired {
  switch (order.status) {
    case "created":
      if (event.type === "pay")
        return { ok: true, order: { status: "paid", paymentId: event.paymentId } };
      if (event.type === "cancel") return { ok: true, order: { status: "cancelled" } };
      return rejected(order, event);
    case "paid":
      if (event.type === "pack")
        return {
          ok: true,
          order: { status: "packed", paymentId: order.paymentId, parcelId: event.parcelId },
        };
      if (event.type === "cancel")
        return { ok: true, order: { status: "cancelled", refund: order.paymentId } };
      return rejected(order, event);
    case "packed":
      if (event.type === "ship")
        return { ok: true, order: { status: "shipped", trackingNo: event.trackingNo } };
      return rejected(order, event);
    case "shipped":
      if (event.type === "deliver") return { ok: true, order: { status: "delivered" } };
      return rejected(order, event);
    case "delivered":
    case "cancelled":
      return rejected(order, event);
    default: {
      const unhandled: never = order;
      return unhandled;
    }
  }
}

/** The label shown to the customer; one case per status. */
export function label(order: Order): string {
  switch (order.status) {
    case "created":
      return "주문 접수";
    case "paid":
      return "결제 완료";
    case "packed":
      return "포장 완료";
    case "shipped":
      return `배송 중 ${order.trackingNo}`;
    case "delivered":
      return "배송 완료";
    case "cancelled":
      return order.refund ? "취소, 환불 진행" : "취소";
    default: {
      const unhandled: never = order;
      return unhandled;
    }
  }
}
