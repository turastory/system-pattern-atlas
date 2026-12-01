import { describe, expect, it } from "vitest";

import request from "@/snippets/optimistic-locking/update-item.json";

/**
 * Request parameters and valid values from the Amazon DynamoDB API Reference, UpdateItem
 * (https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_UpdateItem.html, read
 * 2026-12-01). The file itself ran with `aws dynamodb update-item --cli-input-json` against
 * DynamoDB Local 3.3.2 (research/verify/optimistic-locking/verify-config.sh).
 */
const PARAMETERS = [
  "Key",
  "TableName",
  "AttributeUpdates",
  "ConditionalOperator",
  "ConditionExpression",
  "Expected",
  "ExpressionAttributeNames",
  "ExpressionAttributeValues",
  "ReturnConsumedCapacity",
  "ReturnItemCollectionMetrics",
  "ReturnValues",
  "ReturnValuesOnConditionCheckFailure",
  "UpdateExpression",
];
const RETURN_VALUES = ["NONE", "ALL_OLD", "UPDATED_OLD", "ALL_NEW", "UPDATED_NEW"];
const RETURN_VALUES_ON_FAILURE = ["ALL_OLD", "NONE"];

const placeholders = (text: string, mark: "#" | ":") =>
  new Set(text.match(mark === "#" ? /#\w+/g : /:\w+/g) ?? []);

describe("optimistic locking update-item.json", () => {
  it("uses documented UpdateItem parameters and values", () => {
    for (const key of Object.keys(request)) expect(PARAMETERS, key).toContain(key);
    expect(RETURN_VALUES).toContain(request.ReturnValues);
    expect(RETURN_VALUES_ON_FAILURE).toContain(request.ReturnValuesOnConditionCheckFailure);
  });

  it("defines exactly the placeholders the expressions use", () => {
    const expressions = `${request.UpdateExpression} ${request.ConditionExpression}`;
    expect(new Set(Object.keys(request.ExpressionAttributeNames))).toEqual(
      placeholders(expressions, "#"),
    );
    expect(new Set(Object.keys(request.ExpressionAttributeValues))).toEqual(
      placeholders(expressions, ":"),
    );
  });

  it("writes only if the version is still the one read, and bumps it", () => {
    expect(request.ConditionExpression).toBe("#version = :expected");
    expect(request.UpdateExpression).toContain("#version = #version + :one");
    expect(request.ExpressionAttributeNames["#version"]).toBe("version");
  });
});
