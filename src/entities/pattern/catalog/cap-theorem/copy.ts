import type { SceneId } from "@/entities/pattern/catalog/cap-theorem/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the cap-theorem scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "CAP 정리 모델 실행",
    header: {
      connected: "모델: 복제본 3개, 분할 없음",
      cp: "모델: r3 분리, CP (과반이 있어야 응답)",
      lww: "모델: r3 분리, AP, 마지막 쓰기 승리",
      merge: "모델: r3 분리, AP, 복제본별 개수 합치기",
      partitionMode: "모델: r3 분리, 증가는 과반에서만",
    } satisfies Record<SceneId, string>,
    cut: "분할",
    answered: (answered: number, requests: number) => `응답 ${answered}/${requests}`,
    stale: (count: number) => `옛 값 ${count}`,
    lost: (count: number) => `잃은 증가 ${count}`,
    outcome: {
      connected: "일관성과 가용성 모두",
      cp: "일관성 유지, r3는 응답 없음",
      lww: "모두 응답, 증가 1개 잃음",
      merge: "모두 응답, 분할 중 옛 값",
      partitionMode: "읽기는 응답, 증가는 거부",
    } satisfies Record<SceneId, string>,
    thumb: { cp: "CP: 응답 없음", ap: "AP: 옛 값" },
  },
  en: {
    title: "CAP theorem model runs",
    header: {
      connected: "Model: 3 replicas, no partition",
      cp: "Model: r3 cut off, CP (answer with a majority)",
      lww: "Model: r3 cut off, AP, last writer wins",
      merge: "Model: r3 cut off, AP, merge per-replica counts",
      partitionMode: "Model: r3 cut off, increments need a majority",
    } satisfies Record<SceneId, string>,
    cut: "partition",
    answered: (answered: number, requests: number) => `answered ${answered}/${requests}`,
    stale: (count: number) => `stale ${count}`,
    lost: (count: number) => `lost increments ${count}`,
    outcome: {
      connected: "Consistent and available",
      cp: "Consistent, r3 doesn't answer",
      lww: "All answered, 1 increment lost",
      merge: "All answered, stale during the cut",
      partitionMode: "Reads answered, increments refused",
    } satisfies Record<SceneId, string>,
    thumb: { cp: "CP: no answer", ap: "AP: stale" },
  },
} as const satisfies Record<Locale, unknown>;
