import type { SceneId } from "@/entities/pattern/catalog/horizontal-pod-autoscaler/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the horizontal-pod-autoscaler scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "수평 파드 오토스케일러 로컬 실행 기록",
    header: {
      formula: "파드 1개, 초당 6건에서 30초에 16건으로",
      norequest: "CPU 요청값 없는 Deployment, 초당 10건",
      overload: "30초에 초당 40건, 파드 하나의 CPU 제한을 넘는 부하",
      down: "같은 실행, 180초에 다시 초당 6건",
      keepalive: "초당 16건을 keep-alive 연결 8개로",
    } satisfies Record<SceneId, string>,
    legend: "요청, 파드(파랑 준비, 점선 시작 중), 붉은 점선 desired",
    labels: {
      formula: "averageUtilization 50",
      norequest: "resources 없음",
      overload: "averageUtilization 50",
      down: "stabilizationWindowSeconds 60",
      keepalive: "8 keep-alive",
    } satisfies Record<SceneId, string>,
    bands: { latency: "p99 (로그 10ms~10s)", share: "가장 바쁜 파드의 몫" },
    marks: {
      loadUp: "부하 증가",
      loadDown: "부하 감소",
      ready: "모두 준비",
      scale: (n: number) => `desired ${n}`,
    },
    s: "초",
    outcome: {
      replicas: (from: number, to: number) => `파드 ${from}개에서 ${to}개`,
      blind: "ScalingActive False",
      p99: (s: string) => `p99 최대 ${s}초`,
      failed: (n: string) => `실패 ${n}건`,
      back: (n: number) => `다시 ${n}개`,
      share: (pct: number) => `한 파드가 ${pct}%`,
    },
    thumb: { pods: (n: number) => `파드 ${n}` },
  },
  en: {
    title: "Horizontal Pod Autoscaler local runs",
    header: {
      formula: "1 Pod, 6 req/s, up to 16 req/s at 30 s",
      norequest: "Deployment without CPU requests, 10 req/s",
      overload: "40 req/s at 30 s, past one Pod's CPU limit",
      down: "Same run, back to 6 req/s at 180 s",
      keepalive: "16 req/s over 8 keep-alive connections",
    } satisfies Record<SceneId, string>,
    legend: "requests, Pods (blue Ready, dashed starting), red dashes desired",
    labels: {
      formula: "averageUtilization 50",
      norequest: "no resources",
      overload: "averageUtilization 50",
      down: "stabilizationWindowSeconds 60",
      keepalive: "8 keep-alive",
    } satisfies Record<SceneId, string>,
    bands: { latency: "p99 (log 10ms to 10s)", share: "busiest Pod's share" },
    marks: {
      loadUp: "load up",
      loadDown: "load down",
      ready: "all Ready",
      scale: (n: number) => `desired ${n}`,
    },
    s: " s",
    outcome: {
      replicas: (from: number, to: number) => `${from} to ${to} Pods`,
      blind: "ScalingActive False",
      p99: (s: string) => `p99 up to ${s} s`,
      failed: (n: string) => `${n} failed`,
      back: (n: number) => `back to ${n}`,
      share: (pct: number) => `one Pod ${pct}%`,
    },
    thumb: { pods: (n: number) => `${n} Pods` },
  },
} as const satisfies Record<Locale, unknown>;
