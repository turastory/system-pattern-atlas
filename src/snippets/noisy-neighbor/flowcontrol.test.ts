import { describe, expect, it } from "vitest";
import { parseAllDocuments } from "yaml";

import config from "@/snippets/noisy-neighbor/flowcontrol.yaml?raw";
import { PROTECTED_PARAMS } from "@/entities/pattern/catalog/noisy-neighbor/simulation";

/*
 * kubeconform validates this file against the Kubernetes 1.34 schemas in strict mode in
 * research/verify/noisy-neighbor/run.sh. This test keeps it in line with the simulation.
 * Fields: https://kubernetes.io/docs/reference/kubernetes-api/policy-resources/priority-level-configuration-v1/
 * and https://kubernetes.io/docs/reference/kubernetes-api/policy-resources/flow-schema-v1/
 * (read 2026-12-01).
 */

const [level, schema] = parseAllDocuments(config).map((doc) => doc.toJS());

describe("noisy neighbor flowcontrol.yaml", () => {
  it("queues with the simulation's queues, handSize and queueLengthLimit", () => {
    expect(level.kind).toBe("PriorityLevelConfiguration");
    expect(level.spec.limited.limitResponse.type).toBe("Queue");
    expect(level.spec.limited.limitResponse.queuing).toEqual({
      queues: PROTECTED_PARAMS.queues,
      handSize: PROTECTED_PARAMS.handSize,
      queueLengthLimit: PROTECTED_PARAMS.queueLengthLimit,
    });
  });

  it("makes each user its own flow at that priority level", () => {
    expect(schema.kind).toBe("FlowSchema");
    expect(schema.spec.priorityLevelConfiguration.name).toBe(level.metadata.name);
    expect(schema.spec.distinguisherMethod.type).toBe("ByUser");
  });
});
