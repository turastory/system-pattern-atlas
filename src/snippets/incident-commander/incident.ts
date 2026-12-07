/*
 * Incident command rules and a minute-by-minute model of one incident.
 *
 * The rules are what a response board or chat bot can enforce for an incident commander:
 * - every task has one owner (`assign` refuses a task someone else holds),
 * - one change to the system at a time, made only with the commander's approval (`startChange`),
 * - stakeholder questions go to the communications lead when there is one (`whoAnswers`),
 * - command changes hands only when the new commander acknowledges it (`handOff`).
 *
 * `simulateIncident` runs one incident with and without those rules. Its durations are
 * assumptions passed in, not measurements: the result shows what the rules change in the
 * timeline under those assumptions.
 */

export type Mode =
  /** No one coordinates: every responder investigates and fixes on their own. */
  | "freelance"
  /** One incident commander assigns the work and decides; stakeholders ask the commander. */
  | "commander"
  /** The commander plus a communications lead who answers stakeholders. */
  | "roles";

export interface Task {
  readonly id: string;
  readonly minutes: number;
}

export type ChangeAction = "rollback" | "restart";

export interface IncidentParams {
  readonly mode: Mode;
  /** Hands-on responders. The commander and the communications lead are extra people. */
  readonly responders: number;
  /** Responder i joins at minute i * joinEveryMin (paged one after another). */
  readonly joinEveryMin: number;
  /** Investigation tasks, in the order a responder working alone would try them. */
  readonly tasks: readonly Task[];
  /** The task that finds the cause: a bad deploy, so only a rollback fixes it. */
  readonly causeTask: string;
  readonly rollbackMinutes: number;
  readonly restartMinutes: number;
  /** The fix each freelancing responder reaches for, by responder index, cycling. */
  readonly freelanceFixes: readonly ChangeAction[];
  /** A stakeholder asks for status at every multiple of this minute until mitigation. */
  readonly questionEveryMin: number;
  readonly questionMinutes: number;
  /** Commander time to brief and assign one responder. */
  readonly assignMinutes: number;
  /** Commander time to decide on a fix once the cause is reported. */
  readonly decideMinutes: number;
  /** After a change fails to mitigate, the people on the call talk this long before retrying. */
  readonly syncMinutes: number;
  /**
   * The commander changes at `atMin`. `explicit`: the outgoing one briefs the next for
   * `briefMinutes` and keeps command until the next one acknowledges. Otherwise the outgoing one
   * leaves without a handoff and nobody holds command for `gapMin` minutes.
   */
  readonly handoff?: {
    readonly atMin: number;
    readonly explicit: boolean;
    readonly briefMinutes: number;
    readonly gapMin: number;
  };
  /** Stop the run here if nothing mitigates the incident. */
  readonly maxMinutes: number;
}

export type WorkKind =
  | "task"
  | "duplicate"
  | "answer"
  | "assign"
  | "decide"
  | "brief"
  | "nocommand"
  | "change"
  | "conflict"
  | "sync";

/** One stretch of one person's time. */
export interface Segment {
  readonly person: string;
  readonly from: number;
  readonly to: number;
  readonly kind: WorkKind;
  readonly label: string;
}

export type EventKind =
  | "join"
  | "question"
  | "assign"
  | "cause"
  | "decide"
  | "change"
  | "conflict"
  | "handoff"
  | "mitigated";

export interface IncidentEvent {
  readonly at: number;
  readonly kind: EventKind;
  readonly person: string;
  readonly detail: string;
}

export interface IncidentResult {
  readonly people: readonly string[];
  readonly segments: readonly Segment[];
  readonly events: readonly IncidentEvent[];
  /** Minute the incident was mitigated, or null when it was not within maxMinutes. */
  readonly mitigatedAt: number | null;
  /** Changes that started while another change was running. */
  readonly conflicts: number;
  /** Responder minutes spent on a task someone else had already started. */
  readonly duplicateMinutes: number;
  /** Minutes hands-on responders spent answering stakeholders. */
  readonly responderAnswerMinutes: number;
  /** Minutes between the cause being found and a fix being chosen. */
  readonly decisionWaitMinutes: number;
}

/* ---------- Board rules ---------- */

export interface Board {
  /** Task id to the one person who owns it. */
  readonly owners: ReadonlyMap<string, string>;
  /** The change in progress, if any. */
  readonly change: { readonly person: string; readonly action: ChangeAction } | null;
  readonly commander: string | null;
  readonly commsLead: string | null;
}

export type Refusal = { readonly ok: false; readonly reason: string };
export type Accepted = { readonly ok: true; readonly board: Board };

export const emptyBoard = (commander: string | null, commsLead: string | null = null): Board => ({
  owners: new Map(),
  change: null,
  commander,
  commsLead,
});

/** Give a task to one person; a task already owned stays with its owner. */
export function assign(board: Board, task: string, person: string): Accepted | Refusal {
  const owner = board.owners.get(task);
  if (owner && owner !== person) return { ok: false, reason: `${task} is owned by ${owner}` };
  return { ok: true, board: { ...board, owners: new Map(board.owners).set(task, person) } };
}

/** Start a change with the commander's approval, one change at a time. */
export function startChange(
  board: Board,
  person: string,
  action: ChangeAction,
  approvedBy: string | null,
): Accepted | Refusal {
  if (!board.commander || approvedBy !== board.commander)
    return { ok: false, reason: "a change needs the incident commander's approval" };
  if (board.change)
    return {
      ok: false,
      reason: `${board.change.person} is already running ${board.change.action}`,
    };
  return { ok: true, board: { ...board, change: { person, action } } };
}

export const endChange = (board: Board): Board => ({ ...board, change: null });

/** Who answers a stakeholder: the communications lead, else the commander. */
export const whoAnswers = (board: Board): string | null => board.commsLead ?? board.commander;

/** Offer command to `to`; the current commander keeps it until `to` acknowledges. */
export const handOff = (board: Board, to: string, acknowledged: boolean): Board =>
  acknowledged ? { ...board, commander: to } : board;

/** The commander leaves without a handoff: nobody holds command until someone takes it. */
export const leaveCommand = (board: Board): Board => ({ ...board, commander: null });

/* ---------- Model ---------- */

export const COMMANDER = "IC";
export const COMMS = "CL";
export const responderName = (index: number) => `R${index + 1}`;

interface Work {
  readonly kind: WorkKind;
  readonly label: string;
  remaining: number;
  readonly task?: string;
  readonly action?: ChangeAction;
  /** For an assignment: the responder being assigned. */
  readonly target?: string;
  /** A change another change ran into; it no longer fixes anything. */
  spoiled?: boolean;
}

interface Person {
  readonly name: string;
  readonly joinAt: number;
  readonly responder: boolean;
  current: Work | null;
  /** Responders put their work aside to answer; coordinators queue work first in, first out. */
  readonly queue: Work[];
  readonly done: Set<string>;
  knowsCause: boolean;
  madeChange: boolean;
}

/** Run one incident minute by minute. Deterministic: the same params give the same result. */
export function simulateIncident(params: IncidentParams): IncidentResult {
  const coordinated = params.mode !== "freelance";
  const make = (name: string, joinAt: number, responder: boolean): Person => ({
    name,
    joinAt,
    responder,
    current: null,
    queue: [],
    done: new Set(),
    knowsCause: false,
    madeChange: false,
  });
  const people: Person[] = [];
  if (coordinated) people.push(make(COMMANDER, 0, false));
  if (params.mode === "roles") people.push(make(COMMS, 0, false));
  for (let i = 0; i < params.responders; i += 1)
    people.push(make(responderName(i), i * params.joinEveryMin, true));
  const byName = (name: string | null) => people.find((p) => p.name === name);
  const commander = byName(COMMANDER);
  const responders = people.filter((p) => p.responder);

  let board = emptyBoard(coordinated ? COMMANDER : null, params.mode === "roles" ? COMMS : null);
  const segments: Segment[] = [];
  const events: IncidentEvent[] = [];
  const started = new Set<string>();
  const changing: Work[] = [];
  let mitigatedAt: number | null = null;
  let conflicts = 0;
  let duplicateMinutes = 0;
  let responderAnswerMinutes = 0;
  let causeAt: number | null = null;
  let decidedAt: number | null = null;
  let causeFinder: Person | null = null;
  let retryBy: Person | null = null;
  let questions = 0;

  const beginChange = (p: Person, action: ChangeAction, t: number) => {
    const minutes = action === "rollback" ? params.rollbackMinutes : params.restartMinutes;
    const work: Work = { kind: "change", label: action, remaining: minutes, action };
    if (changing.length > 0) {
      conflicts += 1;
      work.spoiled = true;
      for (const other of changing) other.spoiled = true;
    }
    events.push({
      at: t,
      kind: work.spoiled ? "conflict" : "change",
      person: p.name,
      detail: action,
    });
    changing.push(work);
    p.current = work;
    p.madeChange = true;
  };

  /** Coordinator work done: what it sets off. */
  const finishCoordination = (work: Work, t: number) => {
    if (work.kind === "assign") {
      const target = byName(work.target ?? null);
      const next = params.tasks.find((task) => !board.owners.has(task.id));
      if (!target || !next) return;
      const result = assign(board, next.id, target.name);
      if (!result.ok) return;
      board = result.board;
      started.add(next.id);
      target.current = { kind: "task", label: next.id, remaining: next.minutes, task: next.id };
      events.push({ at: t, kind: "assign", person: target.name, detail: next.id });
    }
    if (work.kind === "decide" && causeFinder) {
      decidedAt = t;
      events.push({ at: t, kind: "decide", person: COMMANDER, detail: "rollback" });
      const result = startChange(board, causeFinder.name, "rollback", board.commander);
      if (result.ok) {
        board = result.board;
        beginChange(causeFinder, "rollback", t);
      }
    }
    if (work.kind === "brief" || work.kind === "nocommand") {
      board = handOff(board, COMMANDER, true);
      events.push({ at: t, kind: "handoff", person: COMMANDER, detail: "acknowledged" });
    }
  };

  for (let t = 0; t < params.maxMinutes && mitigatedAt === null; t += 1) {
    // Joins: under a commander, each new responder waits to be briefed and assigned.
    for (const p of responders) {
      if (p.joinAt !== t) continue;
      events.push({ at: t, kind: "join", person: p.name, detail: "" });
      if (commander)
        commander.queue.push({
          kind: "assign",
          label: p.name,
          remaining: params.assignMinutes,
          target: p.name,
        });
    }

    // Handoff: the next commander is briefed, or the outgoing one leaves and nobody is in charge.
    if (commander && params.handoff && t === params.handoff.atMin) {
      const { explicit, briefMinutes, gapMin } = params.handoff;
      board = explicit ? handOff(board, COMMANDER, false) : leaveCommand(board);
      events.push({
        at: t,
        kind: "handoff",
        person: COMMANDER,
        detail: explicit ? "brief" : "unclear",
      });
      const pause: Work = explicit
        ? { kind: "brief", label: "handoff", remaining: briefMinutes }
        : { kind: "nocommand", label: "no commander", remaining: gapMin };
      if (commander.current) commander.queue.unshift(commander.current);
      commander.current = pause;
    }

    // A stakeholder asks for status.
    if (params.questionEveryMin > 0 && t > 0 && t % params.questionEveryMin === 0) {
      const answer: Work = { kind: "answer", label: "status", remaining: params.questionMinutes };
      if (coordinated) {
        const who = byName(whoAnswers(board) ?? COMMANDER);
        who?.queue.push(answer);
        if (who) events.push({ at: t, kind: "question", person: who.name, detail: "" });
      } else {
        const here = responders.filter((p) => p.joinAt <= t && p.current?.kind !== "change");
        const who = here[questions % Math.max(1, here.length)];
        if (who) {
          if (who.current) who.queue.unshift(who.current);
          who.current = answer;
          events.push({ at: t, kind: "question", person: who.name, detail: "" });
        }
      }
      questions += 1;
    }

    // Pick up work.
    for (const p of people) {
      if (p.joinAt > t || p.current) continue;
      const queued = p.queue.shift();
      if (queued) {
        p.current = queued;
        continue;
      }
      if (!p.responder || coordinated) continue;
      // Freelance: retry after a failed fix, fix what you found, or try the next task.
      if (retryBy === p && changing.length === 0) {
        retryBy = null;
        p.current = { kind: "sync", label: "sync", remaining: params.syncMinutes };
        continue;
      }
      if (p.knowsCause && !p.madeChange) {
        const fixes = params.freelanceFixes;
        beginChange(p, fixes[responders.indexOf(p) % fixes.length] ?? "rollback", t);
        continue;
      }
      const next = params.tasks.find((task) => !p.done.has(task.id));
      if (!next) continue;
      const kind: WorkKind = started.has(next.id) ? "duplicate" : "task";
      started.add(next.id);
      p.current = { kind, label: next.id, remaining: next.minutes, task: next.id };
    }

    // Spend this minute.
    for (const p of people) {
      const work = p.current;
      if (!work) continue;
      const kind: WorkKind = work.kind === "change" && work.spoiled ? "conflict" : work.kind;
      const previous = segments.findLast((s) => s.person === p.name);
      if (previous && previous.to === t && previous.kind === kind && previous.label === work.label)
        segments[segments.lastIndexOf(previous)] = { ...previous, to: t + 1 };
      else segments.push({ person: p.name, from: t, to: t + 1, kind, label: work.label });
      if (kind === "duplicate") duplicateMinutes += 1;
      if (kind === "answer" && p.responder) responderAnswerMinutes += 1;
      work.remaining -= 1;
    }

    // Finish what ended this minute.
    const end = t + 1;
    for (const p of people) {
      const work = p.current;
      if (!work || work.remaining > 0) continue;
      p.current = null;
      if (!p.responder) {
        finishCoordination(work, end);
        continue;
      }
      if (work.kind === "task" || work.kind === "duplicate") {
        p.done.add(work.task ?? "");
        const unowned = params.tasks.some((task) => !board.owners.has(task.id));
        if (commander && work.task !== params.causeTask && !causeFinder && unowned)
          commander.queue.push({
            kind: "assign",
            label: p.name,
            remaining: params.assignMinutes,
            target: p.name,
          });
        if (work.task === params.causeTask) {
          p.knowsCause = true;
          events.push({ at: end, kind: "cause", person: p.name, detail: work.task });
          if (causeAt === null) causeAt = end;
          if (commander && !causeFinder) {
            causeFinder = p;
            commander.queue.push({
              kind: "decide",
              label: "rollback",
              remaining: params.decideMinutes,
            });
          }
        }
      }
      if (work.kind === "sync") beginChange(p, "rollback", end);
      if (work.kind === "change") {
        changing.splice(changing.indexOf(work), 1);
        board = endChange(board);
        if (work.action === "rollback" && !work.spoiled) {
          mitigatedAt = end;
          events.push({ at: end, kind: "mitigated", person: p.name, detail: "rollback" });
        } else if (changing.length === 0 && retryBy === null) retryBy = p;
      }
    }
    if (!coordinated && decidedAt === null) {
      const firstFix = events.find((e) => e.kind === "change" || e.kind === "conflict");
      if (firstFix) decidedAt = firstFix.at;
    }
  }

  return {
    people: people.map((p) => p.name),
    segments,
    events,
    mitigatedAt,
    conflicts,
    duplicateMinutes,
    responderAnswerMinutes,
    decisionWaitMinutes: causeAt !== null && decidedAt !== null ? decidedAt - causeAt : 0,
  };
}
