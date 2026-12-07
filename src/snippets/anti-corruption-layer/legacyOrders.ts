/**
 * An anti-corruption layer in front of a legacy order API. The legacy record uses status codes,
 * dollars as a float, one "FAMILY, GIVEN" name field and "YYYYMMDD" dates. The service's own code
 * sees only `Order`; this module is the one place that reads the legacy fields.
 */

/** An order as the legacy order system returns it. */
export interface LegacyOrder {
  readonly ORD_NO: string;
  /** "01" placed, "02" paid, "05" shipped, "09" cancelled. */
  readonly ORD_ST: string;
  /** Order total in dollars as a float, such as 19.99. */
  readonly AMT: number;
  /** "FAMILY, GIVEN". */
  readonly CUST_NM: string;
  /** "YYYYMMDD". */
  readonly ORD_DT: string;
}

/** The order in this service's own model. */
export type OrderStatus = "placed" | "paid" | "shipped" | "cancelled";

export interface Order {
  readonly id: string;
  readonly status: OrderStatus;
  readonly totalCents: number;
  readonly customer: { readonly givenName: string; readonly familyName: string };
  /** "YYYY-MM-DD". */
  readonly placedOn: string;
}

const FROM_LEGACY_STATUS: Readonly<Record<string, OrderStatus>> = {
  "01": "placed",
  "02": "paid",
  "05": "shipped",
  "09": "cancelled",
};

const TO_LEGACY_STATUS: Readonly<Record<OrderStatus, string>> = {
  placed: "01",
  paid: "02",
  shipped: "05",
  cancelled: "09",
};

export class LegacyTranslationError extends Error {}

/**
 * Dollars as a float to whole cents. 19.99 * 100 is 1998.9999999999998 in binary floating point,
 * so truncating (Math.floor) loses a cent; rounding to the nearest cent does not.
 */
export function centsFromDollars(dollars: number): number {
  if (!Number.isFinite(dollars) || dollars < 0)
    throw new LegacyTranslationError(`bad amount ${dollars}`);
  return Math.round(dollars * 100);
}

/** Legacy record to Order. Unknown codes fail here instead of spreading as wrong states. */
export function toOrder(legacy: LegacyOrder): Order {
  const status = FROM_LEGACY_STATUS[legacy.ORD_ST];
  if (!status) throw new LegacyTranslationError(`unknown legacy status ${legacy.ORD_ST}`);
  const match = /^([^,]+), (.+)$/.exec(legacy.CUST_NM);
  if (!match) throw new LegacyTranslationError(`bad customer name ${legacy.CUST_NM}`);
  const date = /^(\d{4})(\d{2})(\d{2})$/.exec(legacy.ORD_DT);
  if (!date) throw new LegacyTranslationError(`bad order date ${legacy.ORD_DT}`);
  return {
    id: legacy.ORD_NO,
    status,
    totalCents: centsFromDollars(legacy.AMT),
    customer: { familyName: match[1] ?? "", givenName: match[2] ?? "" },
    placedOn: `${date[1]}-${date[2]}-${date[3]}`,
  };
}

/** The legacy API's search, as the service calls it: by its own status names. */
export interface LegacyOrderApi {
  get(orderNo: string): Promise<LegacyOrder>;
  search(query: { ORD_ST: string; ORD_DT: string }): Promise<readonly LegacyOrder[]>;
}

/** The service's port to orders, implemented by translating both ways around the legacy API. */
export class LegacyOrders {
  constructor(private readonly api: LegacyOrderApi) {}

  async get(id: string): Promise<Order> {
    return toOrder(await this.api.get(id));
  }

  async placedOn(day: string, status: OrderStatus): Promise<Order[]> {
    const rows = await this.api.search({
      ORD_ST: TO_LEGACY_STATUS[status],
      ORD_DT: day.replaceAll("-", ""),
    });
    return rows.map(toOrder);
  }
}
