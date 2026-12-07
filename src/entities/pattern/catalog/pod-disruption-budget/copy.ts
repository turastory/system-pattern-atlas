import type { SceneId } from "@/entities/pattern/catalog/pod-disruption-budget/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the pod-disruption-budget scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "파드 중단 예산 로컬 실행 기록",
    header: {
      none: "한 노드의 파드 3개, 초당 100건, 3초에 노드 드레인",
      budget: "같은 드레인, PDB maxUnavailable 1",
      zero: "같은 드레인, PDB minAvailable 3",
      unhealthy: "준비되지 않는 파드 3개, minAvailable 2",
      involuntary: "PDB maxUnavailable 1, 축출 없이 중단",
    } satisfies Record<SceneId, string>,
    rows: {
      none: "PDB 없음",
      max1: "maxUnavailable 1",
      min3: "minAvailable 3",
      ifHealthy: "IfHealthyBudget (기본값)",
      always: "AlwaysAllow",
      delete: "kubectl delete pod",
      nodefail: "노드 컨테이너 중단",
    },
    marker: {
      drain: "드레인",
      delete: "삭제",
      nodefail: "노드 중단",
      done: "끝",
      gaveUp: "시간 초과",
    },
    failed: (n: string) => `실패 ${n}건`,
    timeouts: (n: string) => `(+시간 초과 ${n})`,
    refused: (n: number) => `429 ${n}번`,
    took: (s: string) => `${s}초`,
    strip: "준비된 파드 (회색 기존 노드, 파랑 다른 노드)",
    stripPods: "파드 (점선은 준비 안 됨)",
    thumb: { ready: (n: number) => `준비 ${n}` },
  },
  en: {
    title: "Pod disruption budget local runs",
    header: {
      none: "3 Pods on one node, 100 req/s, node drained at 3 s",
      budget: "Same drain, PDB maxUnavailable 1",
      zero: "Same drain, PDB minAvailable 3",
      unhealthy: "3 Pods that never turn Ready, minAvailable 2",
      involuntary: "PDB maxUnavailable 1, no eviction",
    } satisfies Record<SceneId, string>,
    rows: {
      none: "no PDB",
      max1: "maxUnavailable 1",
      min3: "minAvailable 3",
      ifHealthy: "IfHealthyBudget (default)",
      always: "AlwaysAllow",
      delete: "kubectl delete pod",
      nodefail: "node container killed",
    },
    marker: {
      drain: "drain",
      delete: "delete",
      nodefail: "node down",
      done: "done",
      gaveUp: "timed out",
    },
    failed: (n: string) => `${n} failed`,
    timeouts: (n: string) => `(+${n} timed out)`,
    refused: (n: number) => `${n} × 429`,
    took: (s: string) => `${s} s`,
    strip: "Ready Pods (grey first node, blue other node)",
    stripPods: "Pods (dashed: not Ready)",
    thumb: { ready: (n: number) => `${n} Ready` },
  },
} as const satisfies Record<Locale, unknown>;
