import type { Policy } from "@/entities/pattern/catalog/lb-algorithms/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the load balancing scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "부하 분산 알고리즘 시뮬레이션",
    lb: "LB",
    policy: {
      "round-robin": "라운드 로빈",
      "least-request": "최소 요청",
      "two-choices": "두 개 중 고르기",
      random: "무작위",
    } satisfies Record<Policy, string>,
    stale: (ms: number) => `진행 수를 ${ms}ms마다 갱신 (파란 눈금)`,
    rate: (rate: number) => `초당 ${rate}건`,
    service: (ms: number) => `${ms}ms`,
    peak: (n: number) => `최대 ${n}`,
    seen: "LB가 본 값",
    caption: {
      running: "진행 중인 요청 (색: 대기열)",
      stale: "LB는 갱신 전의 값으로 고름",
    },
    outcome: (p99: number, peak: number) => `p99 ${p99}ms, 최대 진행 ${peak}`,
    hash: {
      title: "백엔드를 하나 더할 때 옮겨 가는 키",
      modulo: "hash mod n",
      ring: "해시 링",
      before: "백엔드 a, b, c, d",
      added: "e 추가",
      moved: (moved: number, total: number) => `이동 ${moved}/${total}`,
      outcome: "링은 새 백엔드 몫만 옮김",
    },
    thumb: { roundRobin: "RR", twoChoices: "P2C" },
  },
  en: {
    title: "Load balancing algorithm simulation",
    lb: "LB",
    policy: {
      "round-robin": "round robin",
      "least-request": "least request",
      "two-choices": "two random choices",
      random: "random",
    } satisfies Record<Policy, string>,
    stale: (ms: number) => `counts refreshed every ${ms} ms (blue tick)`,
    rate: (rate: number) => `${rate} per second`,
    service: (ms: number) => `${ms}ms`,
    peak: (n: number) => `max ${n}`,
    seen: "what the LB sees",
    caption: {
      running: "requests in flight (colour: queued)",
      stale: "the LB picks by counts from the last refresh",
    },
    outcome: (p99: number, peak: number) => `p99 ${p99}ms, max in flight ${peak}`,
    hash: {
      title: "Keys that move when one backend is added",
      modulo: "hash mod n",
      ring: "hash ring",
      before: "backends a, b, c, d",
      added: "e added",
      moved: (moved: number, total: number) => `moved ${moved}/${total}`,
      outcome: "The ring moves only the new backend's share",
    },
    thumb: { roundRobin: "RR", twoChoices: "P2C" },
  },
} as const satisfies Record<Locale, unknown>;
