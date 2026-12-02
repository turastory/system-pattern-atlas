import type { Hop, Outcome } from "@/entities/pattern/catalog/change-data-capture/stage";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the change data capture stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "변경 데이터 캡처 시뮬레이션",
    nodes: {
      db: "MySQL",
      kafka: "Kafka",
      consumer: "컨슈머",
    },
    /** Step names on the wires. */
    steps: {
      commit: "COMMIT",
      read: "binlog 읽기",
      produce: "produce",
      consume: "적용",
    } satisfies Record<Hop, string>,
    replica: "복제본",
    replayed: "재전송",
    skipped: (count: number) => `건너뜀 ${count}`,
    phases: {
      snapshot: "스냅샷 중",
      down: "커넥터 중단",
    },
    outcomes: {
      consistent: "일치",
      replayed: "재전송 후 일치",
      mismatch: "불일치",
    } satisfies Record<Outcome, string>,
    /** Short names for the story scenes. */
    scene: { connector: "커넥터", table: "테이블", recorded: "기록" },
  },
  en: {
    title: "Change data capture simulation",
    nodes: {
      db: "MySQL",
      kafka: "Kafka",
      consumer: "Consumer",
    },
    steps: {
      commit: "COMMIT",
      read: "read binlog",
      produce: "produce",
      consume: "apply",
    } satisfies Record<Hop, string>,
    replica: "Replica",
    replayed: "Resent",
    skipped: (count: number) => `skipped ${count}`,
    phases: {
      snapshot: "Snapshotting",
      down: "Connector down",
    },
    outcomes: {
      consistent: "Consistent",
      replayed: "Consistent after resend",
      mismatch: "Mismatch",
    } satisfies Record<Outcome, string>,
    scene: { connector: "Debezium", table: "Table", recorded: "Recorded" },
  },
} as const satisfies Record<Locale, unknown>;
