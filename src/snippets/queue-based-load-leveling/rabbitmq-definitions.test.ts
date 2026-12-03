import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import definitions from "@/snippets/queue-based-load-leveling/rabbitmq-definitions.json?raw";

/*
 * RabbitMQ itself loads this file in research/verify/queue-based-load-leveling/run.sh
 * (rabbitmqctl import_definitions on rabbitmq:4.1, 4.1.8) and a publisher with confirms checks
 * the overflow. This test keeps the file to the documented arguments and reads the recorded run.
 * Arguments: x-max-length (non-negative integer), x-overflow (drop-head, reject-publish,
 * reject-publish-dlx) in https://www.rabbitmq.com/docs/maxlength (read 2026-12-03).
 */

const OVERFLOW = ["drop-head", "reject-publish", "reject-publish-dlx"];
const KNOWN_ARGUMENTS = ["x-queue-type", "x-max-length", "x-max-length-bytes", "x-overflow"];

const doc = JSON.parse(definitions) as {
  queues: { name: string; durable: boolean; arguments: Record<string, unknown> }[];
};
const orders = doc.queues.find((queue) => queue.name === "orders")!;

describe("queue-based load leveling rabbitmq-definitions.json", () => {
  it("declares a durable orders queue with only documented arguments", () => {
    expect(orders.durable).toBe(true);
    for (const key of Object.keys(orders.arguments)) expect(KNOWN_ARGUMENTS).toContain(key);
  });

  it("caps the queue at 40 and nacks new messages past it", () => {
    expect(orders.arguments["x-max-length"]).toBe(40);
    expect(OVERFLOW).toContain(orders.arguments["x-overflow"]);
    expect(orders.arguments["x-overflow"]).toBe("reject-publish");
  });

  it("matches the recorded run: 40 acked, the next 5 nacked", () => {
    const recorded = readFileSync(
      resolve(process.cwd(), "evidence/verify/queue-based-load-leveling/results.txt"),
      "utf8",
    );
    expect(recorded).toContain("rabbitmq_version=4.1.8");
    expect(recorded).toContain("publish=40 result=ack");
    expect(recorded).toContain("publish=41 result=nack");
    expect(recorded).toContain("acked=40 nacked=5 queue_messages=40");
    expect(recorded).toContain("result=pass");
  });
});
