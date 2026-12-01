import { describe, expect, it } from "vitest";
import { parse, type Tags } from "yaml";

import template from "@/snippets/dead-letter-queue/orders-queue.yaml?raw";

/**
 * cfn-lint (research/verify/dead-letter-queue/run.sh) checks the resource properties, but
 * RedrivePolicy and RedriveAllowPolicy are free-form Json there, so their keys are checked here.
 * Key names and ranges: AWS::SQS::Queue in the CloudFormation Template Reference
 * https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-sqs-queue.html
 * and the SQS console guide (Maximum receives 1 to 1,000), read 2026-12-01.
 */
const REDRIVE_POLICY_KEYS = new Set(["deadLetterTargetArn", "maxReceiveCount"]);
const REDRIVE_ALLOW_POLICY_KEYS = new Set(["redrivePermission", "sourceQueueArns"]);
const REDRIVE_PERMISSIONS = new Set(["allowAll", "denyAll", "byQueue"]);

/** CloudFormation short-form tags, kept as plain values so the template parses. */
const cfnTags: Tags = ["!Ref", "!Sub", "!GetAtt"].map((tag) => ({
  tag,
  resolve: (value: string) => ({ [tag]: value }),
}));

type Properties = Record<string, unknown>;
const resources = parse(template, { customTags: cfnTags }).Resources as Record<
  string,
  { Type: string; Properties: Properties }
>;
const source = resources.OrdersQueue!.Properties;
const deadLetter = resources.OrdersDeadLetterQueue!.Properties;
const alarm = resources.OrdersDeadLetterAlarm!.Properties;
const redrive = source.RedrivePolicy as Record<string, unknown>;
const allow = deadLetter.RedriveAllowPolicy as Record<string, unknown>;

describe("orders-queue.yaml", () => {
  it("uses only documented keys inside the Json policies", () => {
    expect(Object.keys(redrive).filter((key) => !REDRIVE_POLICY_KEYS.has(key))).toEqual([]);
    expect(Object.keys(allow).filter((key) => !REDRIVE_ALLOW_POLICY_KEYS.has(key))).toEqual([]);
    expect(REDRIVE_PERMISSIONS.has(String(allow.redrivePermission))).toBe(true);
  });

  it("pairs a FIFO queue with a FIFO dead-letter queue", () => {
    expect(source.FifoQueue).toBe(true);
    expect(deadLetter.FifoQueue).toBe(true);
    expect(String(source.QueueName)).toMatch(/\.fifo$/);
    expect(String(deadLetter.QueueName)).toMatch(/\.fifo$/);
    expect(redrive.deadLetterTargetArn).toEqual({ "!GetAtt": "OrdersDeadLetterQueue.Arn" });
  });

  it("retries a few times, but not once", () => {
    const max = Number(redrive.maxReceiveCount);
    expect(max).toBeGreaterThan(1);
    expect(max).toBeLessThanOrEqual(1000);
  });

  it("keeps dead letters longer than the source keeps messages", () => {
    expect(Number(deadLetter.MessageRetentionPeriod)).toBeGreaterThan(
      Number(source.MessageRetentionPeriod),
    );
  });

  it("lets only the source queue use the dead-letter queue", () => {
    expect(allow.redrivePermission).toBe("byQueue");
    const arns = allow.sourceQueueArns as unknown[];
    expect(arns.length).toBeLessThanOrEqual(10);
    expect(JSON.stringify(arns)).toContain(`:${String(source.QueueName)}`);
  });

  it("alarms on the dead-letter queue's visible messages", () => {
    // NumberOfMessagesSent doesn't count messages the redrive policy moves.
    expect(alarm.Namespace).toBe("AWS/SQS");
    expect(alarm.MetricName).toBe("ApproximateNumberOfMessagesVisible");
    expect(alarm.Dimensions).toEqual([
      { Name: "QueueName", Value: { "!GetAtt": "OrdersDeadLetterQueue.QueueName" } },
    ]);
    expect(alarm.Threshold).toBe(0);
    expect(alarm.ComparisonOperator).toBe("GreaterThanThreshold");
  });
});
