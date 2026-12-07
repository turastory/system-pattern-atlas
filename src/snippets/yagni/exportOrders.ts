// YAGNI: the monthly export as it stands after the change that actually came. It writes CSV,
// the only format anyone uses, and takes rows one at a time because a month stopped fitting in
// memory. There is no format registry, options object or field list for formats nobody asked
// for; when a second format arrives, it gets its own function and a switch in the caller.

export interface Order {
  readonly id: string;
  readonly customer: string;
  readonly amountCents: number;
}

const HEADER = ["id", "customer", "amount"];

/** RFC 4180 quoting: wrap a field that holds a comma, quote or line break, doubling quotes. */
function field(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

function amount(cents: number): string {
  return `${Math.trunc(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
}

/** Writes a header and one CSV line per order as each order arrives. */
export async function writeCsv(
  rows: AsyncIterable<Order> | Iterable<Order>,
  write: (line: string) => void | Promise<void>,
): Promise<number> {
  await write(`${HEADER.join(",")}\n`);
  let count = 0;
  for await (const order of rows) {
    await write(`${[order.id, order.customer, amount(order.amountCents)].map(field).join(",")}\n`);
    count += 1;
  }
  return count;
}
