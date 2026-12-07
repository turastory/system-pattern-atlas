import type { SceneId } from "@/entities/pattern/catalog/resource-requests-limits/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the resource-requests-limits scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "리소스 요청과 제한 로컬 실행 기록",
    header: {
      schedule: "할당 가능 CPU 4개 노드에 requests cpu 1500m 복제본 3개",
      throttle: "같은 요청(초당 10건, 각 약 20ms CPU)을 60초",
      procs: "같은 요청, 같은 CPU 제한 500m",
      oom: "250ms마다 8MiB씩 96MiB까지 잡는 파드",
      qos: "요청과 제한이 다른 유휴 파드 3개",
    } satisfies Record<SceneId, string>,
    schedule: {
      axis: "노드 할당 가능 CPU 4000m 중 요청값",
      system: "kube-system",
      replica: (n: number) => `복제본 ${n}`,
      pending: "Pending",
      usage: (cpu: string) => `실제 노드 사용 ${cpu}`,
    },
    rows: {
      nolimit: "CPU 제한 없음",
      limit: "limits cpu 500m",
      procs2: (n: number) => `cpu 500m, GOMAXPROCS ${n}`,
      oomLimit: "limits memory 64Mi",
      oomNolimit: "메모리 제한 없음",
    },
    latencyAxis: "지연 (로그 10ms~1s)",
    throttledAxis: "초당 스로틀링된 주기",
    p99: (ms: string) => `p99 ${ms}ms`,
    cpus: (m: string) => `평균 ${m}m`,
    oom: {
      killed: (n: number, reason: string) => `${reason} ${n}번`,
      held: (mib: number) => `${mib}MiB 유지`,
      limit: "64Mi",
    },
    qos: { axis: "oom_score_adj (높을수록 OOM 킬러가 먼저 고름)" },
    thumb: { nolimit: "제한 없음", limit: "500m" },
  },
  en: {
    title: "Resource requests and limits local runs",
    header: {
      schedule: "3 replicas of cpu 1500m on a 4-CPU node",
      throttle: "The same requests (10 req/s, ~20 ms CPU each) for 60 s",
      procs: "The same requests, the same 500m CPU limit",
      oom: "A Pod taking 8 MiB every 250 ms up to 96 MiB",
      qos: "3 idle Pods with different requests and limits",
    } satisfies Record<SceneId, string>,
    schedule: {
      axis: "Requests out of the node's 4000m allocatable CPU",
      system: "kube-system",
      replica: (n: number) => `replica ${n}`,
      pending: "Pending",
      usage: (cpu: string) => `node actually uses ${cpu}`,
    },
    rows: {
      nolimit: "no CPU limit",
      limit: "limits cpu 500m",
      procs2: (n: number) => `cpu 500m, GOMAXPROCS ${n}`,
      oomLimit: "limits memory 64Mi",
      oomNolimit: "no memory limit",
    },
    latencyAxis: "latency (log 10ms to 1s)",
    throttledAxis: "throttled periods per second",
    p99: (ms: string) => `p99 ${ms} ms`,
    cpus: (m: string) => `avg ${m}m`,
    oom: {
      killed: (n: number, reason: string) => `${reason} ${n} times`,
      held: (mib: number) => `holds ${mib} MiB`,
      limit: "64Mi",
    },
    qos: { axis: "oom_score_adj (higher: the OOM killer picks it first)" },
    thumb: { nolimit: "no limit", limit: "500m" },
  },
} as const satisfies Record<Locale, unknown>;
