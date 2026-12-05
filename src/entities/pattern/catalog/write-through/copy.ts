import type { LaneId, SceneId } from "@/entities/pattern/catalog/write-through/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the write-through scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "라이트 스루 실행 기록",
    header: {
      dbOnly: "PostgreSQL만 갱신, Redis는 그대로",
      sync: "writeThrough: PostgreSQL 다음 SET",
      oomKeep: "61번째부터 SET 실패, 옛 값 유지",
      oomDelete: "61번째부터 SET 실패, 키 삭제",
      bypassTtl: "TTL 1000ms, 다른 쓰기가 DB 직접 갱신",
    } satisfies Record<SceneId, string>,
    lane: { app: "앱", pg: "PG", redis: "Redis" } satisfies Record<LaneId, string>,
    counter: (stale: number, total: number) => `옛 값 읽기 ${stale}/${total}`,
    seconds: (seconds: string) => `${seconds}초`,
    outcome: {
      dbOnly: (stale: number) => `읽기 ${stale}번 모두 옛 값`,
      sync: (writes: number) => `읽기 ${writes}번 모두 새 값`,
      oomKeep: (keys: number) => `키 ${keys}개가 옛 값으로 남음`,
      oomDelete: () => "실패한 키는 DB에서 읽음",
      bypassTtl: (ms: number) => `${ms}ms 뒤 TTL로 새 값`,
    },
    thumb: { fresh: "읽기마다 새 값" },
  },
  en: {
    title: "Write-through runs",
    header: {
      dbOnly: "PostgreSQL only, Redis left alone",
      sync: "writeThrough: PostgreSQL, then SET",
      oomKeep: "SET fails from write 61, old value kept",
      oomDelete: "SET fails from write 61, key deleted",
      bypassTtl: "TTL 1000 ms, another writer hits the DB",
    } satisfies Record<SceneId, string>,
    lane: { app: "app", pg: "PG", redis: "Redis" } satisfies Record<LaneId, string>,
    counter: (stale: number, total: number) => `stale reads ${stale}/${total}`,
    seconds: (seconds: string) => `${seconds} s`,
    outcome: {
      dbOnly: (stale: number) => `All ${stale} reads stale`,
      sync: (writes: number) => `All ${writes} reads fresh`,
      oomKeep: (keys: number) => `${keys} keys stay stale`,
      oomDelete: () => "Failed keys read from the DB",
      bypassTtl: (ms: number) => `Fresh after ${ms} ms, by TTL`,
    },
    thumb: { fresh: "every read fresh" },
  },
} as const satisfies Record<Locale, unknown>;
