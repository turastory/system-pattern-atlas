import { describe, expect, it } from "vitest";

import { writeCsv, type Order } from "@/snippets/yagni/exportOrders";

const orders: Order[] = [
  { id: "o-1", customer: "Kim", amountCents: 1250 },
  { id: "o-2", customer: 'Lee, "J"', amountCents: 7 },
];

describe("yagni writeCsv", () => {
  it("writes a header and quotes fields that need it", async () => {
    const lines: string[] = [];
    expect(await writeCsv(orders, (line) => void lines.push(line))).toBe(2);
    expect(lines.join("")).toBe('id,customer,amount\no-1,Kim,12.50\no-2,"Lee, ""J""",0.07\n');
  });

  it("writes each row before the next one is read", async () => {
    const log: string[] = [];
    async function* pages() {
      for (const order of orders) {
        log.push(`read ${order.id}`);
        yield order;
      }
    }
    await writeCsv(pages(), (line) => void log.push(`wrote ${line.split(",")[0]}`));
    expect(log).toEqual(["wrote id", "read o-1", "wrote o-1", "read o-2", "wrote o-2"]);
  });
});
