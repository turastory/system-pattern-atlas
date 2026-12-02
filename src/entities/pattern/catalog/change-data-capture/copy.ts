import type { SnapshotMode } from "@/entities/pattern/catalog/change-data-capture/simulation";
import type { Hop, Outcome } from "@/entities/pattern/catalog/change-data-capture/stage";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the change data capture stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "변경 데이터 캡처 시뮬레이션",
    nodes: {
      app: "애플리케이션",
      db: "MySQL",
      connector: "Debezium 커넥터",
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
    snapshotRead: "스냅샷 SELECT",
    flush: "기록된 오프셋",
    readMark: "읽음",
    replica: "복제본",
    replayed: "재전송",
    skipped: (count: number) => `건너뜀 ${count}`,
    readAt: (pos: number | null) => (pos === null ? "읽은 위치 없음" : `읽은 위치 ${pos}`),
    outcome: "결과",
    phases: {
      snapshot: "스냅샷 중",
      down: "커넥터 중단",
    },
    outcomes: {
      consistent: "일치",
      replayed: "재전송 후 일치",
      mismatch: "불일치",
    } satisfies Record<Outcome, string>,
    /** Tooltip on the outcome. */
    outcomeTip: {
      consistent: "복제본이 테이블과 같은 행으로 끝났습니다. 레코드는 한 번씩 나갔습니다.",
      replayed:
        "커넥터가 기록된 오프셋부터 다시 읽어 일부 레코드를 두 번 보냈습니다. 복제본은 binlog 위치로 중복을 건너뛰고 테이블과 같아졌습니다.",
      mismatch:
        "복제본이 테이블과 다릅니다. 스냅샷 없이 시작하면 바뀌지 않은 행이 오지 않습니다. 오프셋을 기록하기 전에 커넥터가 죽으면 스냅샷을 다시 찍고, 그 사이 지워진 행의 삭제는 오지 않습니다.",
    } satisfies Record<Outcome, string>,
    topicTip:
      "회색은 한 번 보낸 레코드, 주황은 재시작 뒤 다시 보낸 레코드, 점선은 삭제 뒤의 tombstone, 사선은 복제본이 건너뛴 중복입니다.",
    connectorTitle: "커넥터",
    connectorTip:
      "initial은 기존 행을 스냅샷으로 먼저 읽고 그 binlog 위치부터 따라갑니다. no_data는 지금 위치부터 따라가 기존 행을 보내지 않습니다.",
    snapshotModes: {
      initial: "initial",
      no_data: "no_data",
    } satisfies Record<SnapshotMode, string>,
    snapshotMode: "스냅샷",
    tombstones: "삭제 뒤 tombstone",
    workerTitle: "Kafka Connect 워커",
    workerTip:
      "커넥터가 보낸 마지막 binlog 위치를 이 간격으로 기록합니다. 재시작하면 여기부터 읽습니다. 기본값은 60000ms이고, 여기 값은 시뮬레이션용입니다.",
    flushInterval: "오프셋 기록 간격",
    crashTitle: "커넥터 장애",
    crashTip:
      "고른 시각에 커넥터 프로세스가 죽고 0.8초 뒤 재시작합니다. 점 색은 그 장애에서 복제본이 어떻게 끝나는지입니다.",
    crashNone: "없음",
    crashDetail: (seconds: string) => `${seconds}s 중단, 0.8s 뒤 재시작`,
    noCrash: "중단 없음",
    /** Short names for the story scenes. */
    scene: { connector: "커넥터", table: "테이블", recorded: "기록" },
  },
  en: {
    title: "Change data capture simulation",
    nodes: {
      app: "Application",
      db: "MySQL",
      connector: "Debezium",
      kafka: "Kafka",
      consumer: "Consumer",
    },
    steps: {
      commit: "COMMIT",
      read: "read binlog",
      produce: "produce",
      consume: "apply",
    } satisfies Record<Hop, string>,
    snapshotRead: "snapshot SELECT",
    flush: "Recorded offset",
    readMark: "read",
    replica: "Replica",
    replayed: "Resent",
    skipped: (count: number) => `skipped ${count}`,
    readAt: (pos: number | null) => (pos === null ? "no read position" : `read up to ${pos}`),
    outcome: "Outcome",
    phases: {
      snapshot: "Snapshotting",
      down: "Connector down",
    },
    outcomes: {
      consistent: "Consistent",
      replayed: "Consistent after resend",
      mismatch: "Mismatch",
    } satisfies Record<Outcome, string>,
    outcomeTip: {
      consistent: "The replica ended with the same rows as the table. Each record went out once.",
      replayed:
        "The connector re-read from the recorded offset and sent some records twice. The replica skipped them by binlog position and matches the table.",
      mismatch:
        "The replica differs from the table. Without a snapshot, rows that never change are never sent. If the connector dies before any offset is recorded, it takes a new snapshot, and rows deleted in between never get a delete event.",
    } satisfies Record<Outcome, string>,
    topicTip:
      "Grey: sent once. Amber: sent again after the restart. Dashed: the tombstone after a delete. Struck: a duplicate the replica skipped.",
    connectorTitle: "Connector",
    connectorTip:
      "initial reads the existing rows as a snapshot first, then follows the binlog from that position. no_data follows from the current position and never sends existing rows.",
    snapshotModes: {
      initial: "initial",
      no_data: "no_data",
    } satisfies Record<SnapshotMode, string>,
    snapshotMode: "Snapshot",
    tombstones: "Tombstone after delete",
    workerTitle: "Kafka Connect worker",
    workerTip:
      "Records the last binlog position the connector sent at this interval. A restart reads from there. The default is 60000 ms; the values here are for the simulation.",
    flushInterval: "Offset flush",
    crashTitle: "Connector crash",
    crashTip:
      "The connector process dies at the chosen time and restarts 0.8 s later. Each dot shows how the replica ends under that crash.",
    crashNone: "None",
    crashDetail: (seconds: string) => `Down at ${seconds}s, restarts 0.8s later`,
    noCrash: "No crash",
    scene: { connector: "Debezium", table: "Table", recorded: "Recorded" },
  },
} as const satisfies Record<Locale, unknown>;

export type StageCopy = (typeof COPY)[Locale];
