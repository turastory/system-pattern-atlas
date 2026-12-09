import type { SceneId } from "@/entities/pattern/catalog/pacelc/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the pacelc scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "PACELC 모델 실행",
    header: {
      replicate: "모델: 리더 A, 비동기 복제, 분할 없음",
      asyncNearest: "모델: 비동기 복제, 읽기는 가까운 C",
      asyncLeader: "모델: 비동기 복제, 읽기는 리더 A",
      syncAllNearest: "모델: 팔로워 모두 반영 뒤 응답, 읽기는 C",
      quorum: "모델: 팔로워 1개 반영 뒤 응답, 읽기는 C와 B",
    } satisfies Record<SceneId, string>,
    write: (ms: number) => `쓰기 ${ms} ms`,
    read: (ms: number) => `읽기 ${ms} ms`,
    stale: (count: number, of: number) => `옛 값 ${count}/${of}`,
    lag: (lane: string, ms: number) => `${lane} 반영 +${ms} ms`,
    span: (ms: number) => `${ms} ms`,
    outcome: {
      replicate: "분할 없이도 C는 60 ms 늦음",
      asyncNearest: "빠르지만 옛 값",
      asyncLeader: "옛 값 없음, 읽기가 WAN 왕복",
      syncAllNearest: "옛 값 없음, 쓰기가 WAN 왕복",
      quorum: "옛 값 없음, 겹치는 복제본 읽기",
    } satisfies Record<SceneId, string>,
    thumb: { leader: "리더", replica: "C", stale: "옛 값", fresh: "새 값" },
  },
  en: {
    title: "PACELC model runs",
    header: {
      replicate: "Model: leader A, async replication, no partition",
      asyncNearest: "Model: async replication, reads from nearby C",
      asyncLeader: "Model: async replication, reads from leader A",
      syncAllNearest: "Model: ack after all followers apply, reads C",
      quorum: "Model: ack after 1 follower applies, reads C and B",
    } satisfies Record<SceneId, string>,
    write: (ms: number) => `write ${ms} ms`,
    read: (ms: number) => `read ${ms} ms`,
    stale: (count: number, of: number) => `stale ${count}/${of}`,
    lag: (lane: string, ms: number) => `${lane} applies +${ms} ms`,
    span: (ms: number) => `${ms} ms`,
    outcome: {
      replicate: "No partition, still C is 60 ms behind",
      asyncNearest: "Fast, but stale",
      asyncLeader: "No stale reads, reads cross the WAN",
      syncAllNearest: "No stale reads, writes cross the WAN",
      quorum: "No stale reads, reads overlap the acks",
    } satisfies Record<SceneId, string>,
    thumb: { leader: "leader", replica: "C", stale: "stale", fresh: "fresh" },
  },
} as const satisfies Record<Locale, unknown>;
