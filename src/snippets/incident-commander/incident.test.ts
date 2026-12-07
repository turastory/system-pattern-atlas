import { describe, expect, it } from "vitest";

import {
  assign,
  emptyBoard,
  endChange,
  handOff,
  leaveCommand,
  simulateIncident,
  startChange,
  whoAnswers,
  type IncidentParams,
} from "@/snippets/incident-commander/incident";

describe("board rules", () => {
  it("gives a task to one owner", () => {
    const first = assign(emptyBoard("IC"), "deploys", "R1");
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(assign(first.board, "deploys", "R2")).toEqual({
      ok: false,
      reason: "deploys is owned by R1",
    });
    expect(assign(first.board, "deploys", "R1").ok).toBe(true);
  });

  it("runs one approved change at a time", () => {
    const board = emptyBoard("IC");
    expect(startChange(board, "R2", "rollback", null).ok).toBe(false);
    const started = startChange(board, "R2", "rollback", "IC");
    expect(started.ok).toBe(true);
    if (!started.ok) return;
    expect(startChange(started.board, "R3", "restart", "IC")).toEqual({
      ok: false,
      reason: "R2 is already running rollback",
    });
    expect(startChange(endChange(started.board), "R3", "restart", "IC").ok).toBe(true);
  });

  it("sends questions to the communications lead, else the commander", () => {
    expect(whoAnswers(emptyBoard("IC"))).toBe("IC");
    expect(whoAnswers(emptyBoard("IC", "CL"))).toBe("CL");
  });

  it("keeps the outgoing commander until the handoff is acknowledged", () => {
    expect(handOff(emptyBoard("IC"), "IC2", false).commander).toBe("IC");
    expect(handOff(emptyBoard("IC"), "IC2", true).commander).toBe("IC2");
    expect(leaveCommand(emptyBoard("IC")).commander).toBeNull();
  });
});

const base: IncidentParams = {
  mode: "freelance",
  responders: 4,
  joinEveryMin: 1,
  tasks: [
    { id: "graphs", minutes: 4 },
    { id: "deploys", minutes: 3 },
    { id: "logs", minutes: 5 },
  ],
  causeTask: "deploys",
  rollbackMinutes: 5,
  restartMinutes: 3,
  freelanceFixes: ["rollback", "restart"],
  questionEveryMin: 3,
  questionMinutes: 2,
  assignMinutes: 1,
  decideMinutes: 1,
  syncMinutes: 2,
  maxMinutes: 40,
};

describe("simulateIncident", () => {
  it("is deterministic", () => {
    expect(simulateIncident(base)).toEqual(simulateIncident(base));
  });

  it("repeats work and collides changes when everyone freelances", () => {
    const result = simulateIncident(base);
    expect(result.mitigatedAt).toBe(23);
    expect(result.conflicts).toBe(3);
    expect(result.duplicateMinutes).toBe(31);
    expect(result.responderAnswerMinutes).toBe(12);
  });

  it("is mitigated at 22 min by one responder alone", () => {
    const result = simulateIncident({ ...base, responders: 1 });
    expect(result.mitigatedAt).toBe(22);
    expect(result.responderAnswerMinutes).toBe(10);
  });

  it("assigns each task once and runs one rollback under a commander", () => {
    const result = simulateIncident({ ...base, mode: "commander" });
    expect(result.mitigatedAt).toBe(12);
    expect(result.conflicts).toBe(0);
    expect(result.duplicateMinutes).toBe(0);
    expect(result.decisionWaitMinutes).toBe(2);
    expect(result.events.filter((event) => event.kind === "change")).toHaveLength(1);
  });

  it("decides as soon as the cause is reported when a comms lead takes the questions", () => {
    const result = simulateIncident({ ...base, mode: "roles" });
    expect(result.mitigatedAt).toBe(11);
    expect(result.decisionWaitMinutes).toBe(1);
    const answering = result.segments.filter((s) => s.kind === "answer").map((s) => s.person);
    expect(new Set(answering)).toEqual(new Set(["CL"]));
  });

  it("loses the commander's minutes during an unclear handoff", () => {
    const explicit = simulateIncident({
      ...base,
      mode: "roles",
      handoff: { atMin: 4, explicit: true, briefMinutes: 1, gapMin: 0 },
    });
    const unclear = simulateIncident({
      ...base,
      mode: "roles",
      handoff: { atMin: 4, explicit: false, briefMinutes: 1, gapMin: 4 },
    });
    expect(explicit.mitigatedAt).toBe(11);
    expect(unclear.mitigatedAt).toBe(14);
  });

  it("gives a finished responder the next task when tasks outnumber responders", () => {
    const result = simulateIncident({
      ...base,
      mode: "commander",
      responders: 2,
      causeTask: "logs",
    });
    expect(result.mitigatedAt).not.toBeNull();
    expect(result.duplicateMinutes).toBe(0);
  });
});
