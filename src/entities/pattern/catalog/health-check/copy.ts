import type { Outcome } from "@/entities/pattern/catalog/health-check/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the health check scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "Envoy 헬스 체크 실행 기록",
    setup: (path: string, unhealthy: number, healthy: number) =>
      `${path}, unhealthy ${unhealthy}, healthy ${healthy}`,
    failed: (n: number) => `실패 ${n}건`,
    probeFails: (n: number, of: number) => `헬스 체크 실패 ${n}/${of}`,
    removedAt: (s: string) => `제외 ${s}`,
    toB: "b로 간 요청",
    crashSteps: {
      steady: "요청과 헬스 체크 모두 정상",
      killed: "b SIGKILL, b로 간 요청은 503",
      removed: "b 제외, a와 c만 받음",
    },
    flapHeader: "b가 /healthz 5번 중 2번을 0.7초 늦게 응답",
    flapLegend: "timeout 0.5s를 넘긴 헬스 체크",
    thresholdRow: (unhealthy: number, healthy: number) =>
      `unhealthy ${unhealthy}, healthy ${healthy}`,
    removals: (n: number) => `제외 ${n}번`,
    served: (n: number) => `b 처리 ${n}건`,
    flapAxis: "26초",
    deepHeader: "b의 DB 연결이 끊김, b로 간 쓰기 요청",
    deepSteps: {
      before: "모든 쓰기 성공",
      broken: "b의 DB 연결 끊김",
    },
    panicHeader: "공유 DB 중단, 읽기는 DB가 필요 없음",
    panicRow: (value: number) =>
      value === 0 ? "healthy_panic_threshold 0" : `healthy_panic_threshold ${value} (기본)`,
    read: "읽기",
    write: "쓰기",
    readsOk: (n: number, of: number) => `읽기 성공 ${n}/${of}`,
    allRemoved: "정상 0/3",
    outcome: {
      removed: "제외 전까지 요청 실패",
      flapping: "임계값 1은 흔들림",
      "removed-by-deep": "깊은 체크가 b를 뺌",
      "fail-open": "fail open이 읽기를 살림",
    } satisfies Record<Outcome, string>,
  },
  en: {
    title: "Recorded Envoy health check runs",
    setup: (path: string, unhealthy: number, healthy: number) =>
      `${path}, unhealthy ${unhealthy}, healthy ${healthy}`,
    failed: (n: number) => `${n} failed`,
    probeFails: (n: number, of: number) => `failed checks ${n}/${of}`,
    removedAt: (s: string) => `out ${s}`,
    toB: "requests to b",
    crashSteps: {
      steady: "Requests and health checks pass",
      killed: "b killed: requests to b get 503",
      removed: "b out: only a and c serve",
    },
    flapHeader: "b answers 2 of every 5 /healthz probes 0.7 s late",
    flapLegend: "probe past the 0.5 s timeout",
    thresholdRow: (unhealthy: number, healthy: number) =>
      `unhealthy ${unhealthy}, healthy ${healthy}`,
    removals: (n: number) => `out ${n} times`,
    served: (n: number) => `b served ${n}`,
    flapAxis: "26 s",
    deepHeader: "b loses its database connection: writes to b",
    deepSteps: {
      before: "Every write succeeds",
      broken: "b lost its database connection",
    },
    panicHeader: "Shared database down; reads need no database",
    panicRow: (value: number) =>
      value === 0 ? "healthy_panic_threshold 0" : `healthy_panic_threshold ${value} (default)`,
    read: "read",
    write: "write",
    readsOk: (n: number, of: number) => `reads ok ${n}/${of}`,
    allRemoved: "0/3 healthy",
    outcome: {
      removed: "Requests fail until it is out",
      flapping: "Threshold 1 flaps",
      "removed-by-deep": "The deep check takes b out",
      "fail-open": "Failing open keeps reads",
    } satisfies Record<Outcome, string>,
  },
} as const satisfies Record<Locale, unknown>;
