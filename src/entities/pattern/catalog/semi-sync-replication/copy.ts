import type {
  BandKind,
  LaneId,
  MarkId,
  ResultId,
  SceneId,
} from "@/entities/pattern/catalog/semi-sync-replication/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the semi-sync-replication scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "반동기 복제 실행 기록",
    header: {
      asyncCut: "MySQL 8.4.13, 비동기, source 강제 종료",
      afterSyncCut: "MySQL 8.4.13, AFTER_SYNC, source 강제 종료",
      afterCommit: "MySQL 8.4.13, AFTER_COMMIT, 복제본 일시 정지",
      timeout: "MySQL 8.4.13, timeout = 2000ms, 복제본 일시 정지",
      mysqlDelayed: "MySQL 8.4.13, 확인 지연 r1 5ms, r2 10ms",
      pgDelayed: "PostgreSQL 17.12, standby s1 응답 5ms 지연",
      pgHang: "PostgreSQL 17.12, synchronous_standby_names = 's1'",
    } satisfies Record<SceneId, string>,
    lane: {
      app: "app",
      A: "A",
      B: "B",
      source: "source",
      replicas: "r1, r2",
      s1: "s1",
    } satisfies Record<LaneId, string>,
    band: {
      paused: "일시 정지",
      cut: "분리됨",
      killed: "종료됨",
      async: "비동기",
    } satisfies Record<BandKind, string>,
    result: {
      ok: "응답",
      lost: "연결 끊김",
      visible: "행 보임",
    } satisfies Record<ResultId, string>,
    mark: {
      ackedRows: (value: string) => `응답한 행 ${value}/5`,
      unackedRow: (value: string) => `미응답 행 ${value}개`,
      afterRestart: (value: string) => `재시작 후 ${value}행`,
    } satisfies Record<MarkId, (value: string) => string>,
    span: (ms: string) => `${ms} ms`,
    median: "커밋 시간 중앙값",
    outcome: {
      asyncCut: "응답한 커밋 5개 유실",
      afterSyncCut: "응답한 커밋 유실 없음",
      afterCommit: "확인 전에 B가 행을 봄",
      timeout: "2초 대기 뒤 비동기로 전환",
      mysqlDelayed: "확인할 복제본이 많을수록 느림",
      pgDelayed: "동기 단계는 왕복만큼 느림",
      pgHang: "standby가 돌아올 때까지 대기",
    } satisfies Record<SceneId, string>,
    thumb: { async: "비동기", wait: "확인 대기" },
  },
  en: {
    title: "Semi-synchronous replication runs",
    header: {
      asyncCut: "MySQL 8.4.13, async, source killed",
      afterSyncCut: "MySQL 8.4.13, AFTER_SYNC, source killed",
      afterCommit: "MySQL 8.4.13, AFTER_COMMIT, replicas paused",
      timeout: "MySQL 8.4.13, timeout = 2000 ms, replicas paused",
      mysqlDelayed: "MySQL 8.4.13, acks delayed: r1 5 ms, r2 10 ms",
      pgDelayed: "PostgreSQL 17.12, standby s1 replies 5 ms late",
      pgHang: "PostgreSQL 17.12, synchronous_standby_names = 's1'",
    } satisfies Record<SceneId, string>,
    lane: {
      app: "app",
      A: "A",
      B: "B",
      source: "source",
      replicas: "r1, r2",
      s1: "s1",
    } satisfies Record<LaneId, string>,
    band: {
      paused: "paused",
      cut: "cut off",
      killed: "killed",
      async: "async",
    } satisfies Record<BandKind, string>,
    result: {
      ok: "ok",
      lost: "connection lost",
      visible: "row visible",
    } satisfies Record<ResultId, string>,
    mark: {
      ackedRows: (value: string) => `acked rows ${value}/5`,
      unackedRow: (value: string) => `unacked rows: ${value}`,
      afterRestart: (value: string) => `${value} row after restart`,
    } satisfies Record<MarkId, (value: string) => string>,
    span: (ms: string) => `${ms} ms`,
    median: "Median commit time",
    outcome: {
      asyncCut: "5 acknowledged commits lost",
      afterSyncCut: "No acknowledged commit lost",
      afterCommit: "B saw the row before any ack",
      timeout: "Waited 2 s, then went async",
      mysqlDelayed: "More acks to wait for, slower",
      pgDelayed: "Sync levels pay the round trip",
      pgHang: "Waited until the standby returned",
    } satisfies Record<SceneId, string>,
    thumb: { async: "async", wait: "waiting for ack" },
  },
} as const satisfies Record<Locale, unknown>;
