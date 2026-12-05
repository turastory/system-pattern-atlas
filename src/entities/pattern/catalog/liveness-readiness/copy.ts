import type { Outcome } from "@/entities/pattern/catalog/liveness-readiness/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the probe scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "Kubernetes 프로브 실행 기록",
    setup: (period: number, failures: number) =>
      `periodSeconds ${period}, timeoutSeconds 1, failureThreshold ${failures}`,
    container: "컨테이너",
    endpoint: "EndpointSlice",
    restarts: (n: number) => `재시작 ${n}`,
    restartsTotal: (n: number, pods: number) => `파드 ${pods}개 재시작 ${n}`,
    hangSteps: {
      passing: "두 프로브 모두 통과",
      hung: "/livez 응답 없음",
      restarted: "컨테이너 재시작",
    },
    blipSteps: {
      passing: "/readyz 통과, 엔드포인트에 있음",
      failing: "/readyz 503",
      out: "엔드포인트에서 빠짐, 재시작 없음",
      back: "/readyz 다시 200, 엔드포인트 복귀",
    },
    startupRow: (withProbe: boolean) =>
      withProbe ? "startupProbe failureThreshold 20" : "startupProbe 없음",
    startNeeds: "앱 시작에 30초",
    readyAt: (s: string) => `Ready ${s}`,
    neverReady: "Ready 못 됨",
    depLane: "의존성",
    depDown: "중단",
    depRow: (id: string) =>
      id === "live-dep" ? "라이브니스가 의존성 확인" : "레디니스만 의존성 확인",
    readyPods: "Ready 파드",
    outcome: {
      restarted: "멈춘 컨테이너 재시작",
      "out-not-restarted": "재시작 없이 트래픽만 뺌",
      "started-once": "한 번에 시작",
      "restarted-for-nothing": "재시작해도 복구는 같음",
    } satisfies Record<Outcome, string>,
  },
  en: {
    title: "Recorded Kubernetes probe runs",
    setup: (period: number, failures: number) =>
      `periodSeconds ${period}, timeoutSeconds 1, failureThreshold ${failures}`,
    container: "container",
    endpoint: "EndpointSlice",
    restarts: (n: number) => `${n} restarts`,
    restartsTotal: (n: number, pods: number) => `${pods} pods, ${n} restarts`,
    hangSteps: {
      passing: "Both probes pass",
      hung: "/livez does not answer",
      restarted: "Container restarted",
    },
    blipSteps: {
      passing: "/readyz passes: in the endpoints",
      failing: "/readyz answers 503",
      out: "Out of the endpoints, no restart",
      back: "/readyz 200 again: back in",
    },
    startupRow: (withProbe: boolean) =>
      withProbe ? "startupProbe failureThreshold 20" : "no startupProbe",
    startNeeds: "the app needs 30 s to start",
    readyAt: (s: string) => `Ready ${s}`,
    neverReady: "never Ready",
    depLane: "dependency",
    depDown: "down",
    depRow: (id: string) =>
      id === "live-dep" ? "liveness checks the dependency" : "only readiness checks it",
    readyPods: "Ready pods",
    outcome: {
      restarted: "Stuck container restarted",
      "out-not-restarted": "Out of traffic, not restarted",
      "started-once": "Started in one go",
      "restarted-for-nothing": "Restarts, same recovery",
    } satisfies Record<Outcome, string>,
  },
} as const satisfies Record<Locale, unknown>;
