import type { Answer, SceneId } from "@/entities/pattern/catalog/paxos/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the Paxos scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "팍소스 실행 기록",
    header: {
      basic: "수락자 3개, 제안자 P1",
      oneDown: "a3를 멈추고 P1이 제안, 이어서 a2도 멈춤",
      broken: "P2가 a2의 보고를 무시하는 실행",
      repropose: "P1의 accept가 a1, a2에만 닿은 뒤 P2가 제안",
      restart: "a1이 1.2를 약속한 뒤 재시작",
      duel: "P1과 P2가 번갈아 prepare",
      multi: "값 5개를 정하는 요청 수, 수락자 3개",
    } satisfies Record<SceneId, string>,
    answer: {
      promise: "약속",
      accepted: "수락",
      refused: "거절",
      none: "응답 없음",
    } satisfies Record<Answer, string>,
    down: "정지",
    restarted: "재시작",
    stopped: "멈춤",
    promised: (ballot: string) => `약속 ${ballot}`,
    event: (node: string, verb: string) =>
      ({
        stop: `${node} 정지`,
        start: `${node} 다시 시작`,
        restart: `${node} 재시작`,
        stops: `${node} 멈춤`,
      })[verb] ?? `${node} ${verb}`,
    chosen: (values: readonly string[]) =>
      values[0] === "none" ? "선택된 값 없음" : `선택: ${values.join(", ")}`,
    decision: (value: string, own: string) =>
      value === own ? `P2: 보고를 무시하고 ${own} 제안` : `P2: ${own} 대신 ${value} 제안`,
    blocked: "약속 1개로는 2단계 불가",
    skipped: (steps: number) => `(${steps}단계 생략)`,
    count: {
      basic: "값마다 두 단계",
      leader: "리더가 1단계 한 번",
      requests: (n: number) => `요청 ${n}`,
      phase1: "1단계",
      phase2: "2단계",
    },
    outcome: {
      basic: "과반이 1.1=A 수락: A 선택",
      oneDown: "하나 멈춰도 선택, 둘 멈추면 진행 못 함",
      broken: "1.1=A 다음 1.2=B도 과반 수락: 두 값 선택",
      repropose: "P2가 A를 다시 제안: A 유지",
      restart: "재시작한 a1이 약속을 지켜 1.1 거절",
      duel: "번갈아 막다가 P1 혼자 남자 A 선택",
      multi: "리더가 1단계를 한 번만 하면 요청 18개",
    } satisfies Record<SceneId, string>,
  },
  en: {
    title: "Paxos runs",
    header: {
      basic: "3 acceptors, proposer P1",
      oneDown: "a3 stopped, P1 proposes; then a2 stops too",
      broken: "A run where P2 ignores what a2 reported",
      repropose: "P1's accept reached a1 and a2 only; then P2",
      restart: "a1 promised 1.2, then restarted",
      duel: "P1 and P2 take turns to prepare",
      multi: "Requests to choose 5 values, 3 acceptors",
    } satisfies Record<SceneId, string>,
    answer: {
      promise: "promise",
      accepted: "accepted",
      refused: "refused",
      none: "no answer",
    } satisfies Record<Answer, string>,
    down: "stopped",
    restarted: "restarted",
    stopped: "stopped",
    promised: (ballot: string) => `promised ${ballot}`,
    event: (node: string, verb: string) =>
      ({
        stop: `${node} stopped`,
        start: `${node} started again`,
        restart: `${node} restarted`,
        stops: `${node} stops`,
      })[verb] ?? `${node} ${verb}`,
    chosen: (values: readonly string[]) =>
      values[0] === "none" ? "Nothing chosen" : `Chosen: ${values.join(", ")}`,
    decision: (value: string, own: string) =>
      value === own ? `P2 ignores the report, proposes ${own}` : `P2 proposes ${value}, not ${own}`,
    blocked: "One promise: no phase 2",
    skipped: (steps: number) => `(${steps} steps skipped)`,
    count: {
      basic: "Both phases per value",
      leader: "Leader, phase 1 once",
      requests: (n: number) => `${n} requests`,
      phase1: "phase 1",
      phase2: "phase 2",
    },
    outcome: {
      basic: "A majority accepted 1.1=A: A chosen",
      oneDown: "Chosen with one down; stuck with two",
      broken: "1.1=A, then 1.2=B accepted: two values",
      repropose: "P2 reproposes A: A stays chosen",
      restart: "Restarted a1 keeps its promise, refuses 1.1",
      duel: "They block each other until P1 is alone",
      multi: "18 requests when phase 1 runs once",
    } satisfies Record<SceneId, string>,
  },
} as const satisfies Record<Locale, unknown>;
