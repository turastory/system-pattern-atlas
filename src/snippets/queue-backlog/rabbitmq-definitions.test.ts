import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import definitions from "@/snippets/queue-backlog/rabbitmq-definitions.json?raw";

/*
 * RabbitMQ itself loads this file in research/verify/queue-backlog/run.sh (rabbitmqctl
 * import_definitions on rabbitmq:4.1, 4.1.8) and pushes a burst through the jobs queue. This
 * test keeps the file to documented arguments and reads the recorded run.
 * x-message-ttl: non-negative integer in milliseconds, https://www.rabbitmq.com/docs/ttl
 * x-dead-letter-exchange: https://www.rabbitmq.com/docs/dlx (both read 2026-12-05).
 */

const KNOWN_ARGUMENTS = [
  "x-queue-type",
  "x-message-ttl",
  "x-dead-letter-exchange",
  "x-dead-letter-routing-key",
];

interface Definitions {
  exchanges: { name: string; type: string }[];
  queues: { name: string; durable: boolean; arguments: Record<string, unknown> }[];
  bindings: { source: string; destination: string; destination_type: string }[];
}

const doc = JSON.parse(definitions) as Definitions;
const jobs = doc.queues.find((queue) => queue.name === "jobs");

describe("queue backlog rabbitmq-definitions.json", () => {
  it("declares durable queues with only documented arguments", () => {
    for (const queue of doc.queues) {
      expect(queue.durable).toBe(true);
      for (const key of Object.keys(queue.arguments)) expect(KNOWN_ARGUMENTS).toContain(key);
    }
  });

  it("expires jobs after 900 ms into a bound dead-letter exchange", () => {
    const ttl = jobs?.arguments["x-message-ttl"];
    expect(Number.isInteger(ttl) && (ttl as number) >= 0).toBe(true);
    expect(ttl).toBe(900);
    const exchange = jobs?.arguments["x-dead-letter-exchange"];
    expect(doc.exchanges.map((item) => item.name)).toContain(exchange);
    expect(
      doc.bindings.some(
        (binding) => binding.source === exchange && binding.destination_type === "queue",
      ),
    ).toBe(true);
  });

  it("matches the recorded run", () => {
    const recorded = readFileSync(
      resolve(process.cwd(), "evidence/verify/queue-backlog/results.txt"),
      "utf8",
    );
    expect(recorded).toContain("rabbitmq_version=4.1.8");
    expect(recorded).toContain('["x-message-ttl","long",900]');
    expect(recorded).toMatch(/phase=ttl-80 .*expired=1\d\d /);
    expect(recorded).toContain("result=pass");
  });
});
