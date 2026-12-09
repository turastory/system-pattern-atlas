import type { SimulationParams } from "@/entities/pattern/catalog/change-data-capture/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/change-data-capture.tsv (guide.ts와 같은 주장만 씁니다)

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: SimulationParams;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const FLUSH_MS = 1_500;

const SCENES = {
  streamOnly: {
    snapshotMode: "no_data",
    offsetFlushIntervalMs: FLUSH_MS,
    tombstonesOnDelete: false,
    crashAtMs: null,
  },
  snapshot: {
    snapshotMode: "initial",
    offsetFlushIntervalMs: FLUSH_MS,
    tombstonesOnDelete: false,
    crashAtMs: null,
  },
  tombstone: {
    snapshotMode: "initial",
    offsetFlushIntervalMs: FLUSH_MS,
    tombstonesOnDelete: true,
    crashAtMs: null,
  },
  crash: {
    snapshotMode: "initial",
    offsetFlushIntervalMs: FLUSH_MS,
    tombstonesOnDelete: true,
    crashAtMs: 3_500,
  },
} as const satisfies Record<string, SimulationParams>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "변경 데이터 캡처",
        gloss: "CDC. DB의 커밋 로그에서 커밋된 행 변경을 읽어 Kafka 같은 곳으로 보냅니다.",
      },
      {
        term: "스냅샷",
        gloss: "커넥터가 테이블의 기존 행을 읽어 op가 r인 이벤트로 먼저 보냅니다.",
      },
      {
        term: "tombstone",
        gloss:
          "같은 키에 값이 null인 레코드로, Kafka 로그 컴팩션이 그 키의 이전 메시지를 지우게 합니다.",
      },
      {
        term: "오프셋",
        gloss:
          "커넥터가 보낸 마지막 binlog 위치입니다. 재시작한 커넥터는 마지막으로 기록된 오프셋부터 읽습니다.",
      },
      {
        term: "최소 한 번",
        gloss: "at-least-once. 변경이 빠지지 않는 대신 같은 변경이 두 번 올 수 있습니다.",
        slug: "delivery-semantics",
      },
    ],
    chapters: [
      {
        keyword: "변경 데이터 캡처",
        title: "커밋 로그를 따라 읽기",
        scene: SCENES.streamOnly,
        body: [
          "애플리케이션은 DB에만 쓰고, __Debezium 커넥터__가 MySQL binlog에서 커밋된 행 변경을 읽어 Kafka로 보냅니다. 이렇게 커밋 로그에서 변경을 읽어 내보내는 방식이 **변경 데이터 캡처(CDC)**입니다. 테이블마다 토픽이 하나이고, 기본 키가 메시지 키가 됩니다. 컨슈머는 토픽을 읽어 복제본을 만듭니다.",
          "Shopify는 updated_at으로 한 시간마다 조회하던 이전 방식이 하드 삭제를 모두 놓치고, 실행 사이의 중간 상태도 잃는다고 했습니다. 커밋 로그에는 행 변경이 모두 남습니다. 애플리케이션이 DB에만 쓰므로 [이중 쓰기](dual-write)처럼 두 저장소가 어긋날 일도 없습니다.",
        ],
        note: {
          kind: "limit",
          text: "binlog에는 전체 이력이 없습니다. MySQL은 보통 일정 기간 뒤 binlog를 지웁니다. 이 시뮬레이션에서 snapshot.mode=no_data로 지금 위치부터 읽으면, 한 번도 바뀌지 않은 행 2가 복제본에 없습니다. 그렇다면 로그가 남기 전부터 있던 행은 어떻게 옮길까요?",
        },
      },
      {
        keyword: "스냅샷",
        title: "기존 행을 스냅샷으로 먼저 보내기",
        scene: SCENES.snapshot,
        body: [
          "snapshot.mode=initial이면 Debezium MySQL 커넥터는 스트리밍 전에 **스냅샷**을 찍습니다. 전역 읽기 잠금 아래 현재 binlog 위치를 읽고, REPEATABLE READ 트랜잭션으로 행을 읽어 op가 r인 이벤트로 보냅니다. 모든 read 이벤트는 같은 binlog 위치를 담고, 커넥터는 그 위치부터 스트리밍합니다.",
          "이 시뮬레이션에서 복제본은 테이블과 같은 행으로 끝납니다.",
        ],
        note: {
          kind: "cost",
          text: "스냅샷은 읽기 잠금을 잡아서, Shopify는 [읽기 복제본](read-replica)에서 실행합니다. 커넥터가 오래 멈춘 사이 binlog가 지워지면 저장된 위치에서 이어 읽을 수 없고, snapshot.mode=when_needed면 새 스냅샷을 찍습니다. 넣고 바꾼 행은 이렇게 옮겨집니다. 그렇다면 지운 행은 토픽에 어떻게 남을까요?",
        },
      },
      {
        keyword: "tombstone",
        title: "두 레코드로 오는 삭제",
        scene: SCENES.tombstone,
        body: [
          "행을 지우면 delete 이벤트의 before에 지운 행이 담기고, 이어서 같은 키에 값이 null인 **tombstone**이 나갑니다(tombstones.on.delete, 기본 true). 토픽의 점선 칸이 tombstone입니다.",
          "Kafka __로그 컴팩션__은 tombstone을 보고 그 키의 이전 메시지를 지우고, 일정 시간 뒤 tombstone도 지웁니다.",
        ],
        note: {
          kind: "cost",
          text: "PostgreSQL은 테이블의 REPLICA IDENTITY가 DEFAULT면 delete 이벤트의 before에 기본 키 컬럼만 담습니다. 지운 행 전체가 필요하면 FULL로 바꿉니다. 남은 문제는 커넥터가 죽을 때입니다. 다시 시작한 커넥터는 어디부터 읽을까요?",
        },
      },
      {
        keyword: "오프셋",
        title: "커넥터가 죽으면 기록된 위치부터 다시 읽기",
        scene: SCENES.crash,
        body: [
          "Kafka Connect는 커넥터가 보낸 마지막 binlog 위치를 **오프셋**으로 기록합니다. 기록 주기는 워커 설정 offset.flush.interval.ms(기본 60000ms)입니다. 프로세스가 죽으면 재시작한 커넥터는 마지막으로 기록된 오프셋부터 다시 읽습니다.",
          "이 시뮬레이션에서 3초에 위치 1100을 기록하고 3.5초에 죽으면, 재시작 뒤 위치 1200의 삭제와 tombstone이 한 번 더 나갑니다. 복제본은 행마다 마지막으로 반영한 binlog 위치를 기억해, 그 위치를 넘지 않는 이벤트를 건너뜁니다.",
        ],
        note: {
          kind: "cost",
          text: "Debezium은 정상 운영에서는 변경을 정확히 한 번 전달하지만, 장애에서 복구하는 동안 일부를 반복합니다. 그때 전달은 **최소 한 번**입니다. 컨슈머는 이벤트의 binlog 파일, 위치, GTID로 중복을 가려야 합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Change data capture",
        gloss:
          "CDC. Reads committed row changes from the database's commit log and sends them on, for example to Kafka.",
      },
      {
        term: "Snapshot",
        gloss:
          "The connector reads a table's existing rows first and sends them as events with op r.",
      },
      {
        term: "Tombstone",
        gloss:
          "A record with the same key and a null value, which lets Kafka log compaction remove the earlier messages for that key.",
      },
      {
        term: "Offset",
        gloss:
          "The last binlog position the connector sent. A restarted connector reads from the last recorded offset.",
      },
      {
        term: "At-least-once",
        gloss: "No change goes missing, but the same change can arrive twice.",
        slug: "delivery-semantics",
      },
    ],
    chapters: [
      {
        keyword: "Change data capture",
        title: "Follow the commit log",
        scene: SCENES.streamOnly,
        body: [
          "The application writes only to the database, and a __Debezium connector__ reads committed row changes from the MySQL binlog and sends them to Kafka. Reading changes from the commit log and sending them on like this is **change data capture (CDC)**. Each table gets one topic, and the primary key becomes the message key. A consumer reads the topic and builds a replica.",
          "Shopify said its earlier approach, querying by updated_at every hour, missed every hard delete and lost the states in between runs. The commit log keeps every row change. Since the application writes only to the database, the two stores can't drift apart the way they do with a [dual write](dual-write).",
        ],
        note: {
          kind: "limit",
          text: "The binlog doesn't hold the full history. MySQL usually purges binlogs after a while. In this simulation, reading from the current position with snapshot.mode=no_data leaves row 2, which never changed, out of the replica. So how do rows that existed before the log get across?",
        },
      },
      {
        keyword: "Snapshot",
        title: "Existing rows come first, in a snapshot",
        scene: SCENES.snapshot,
        body: [
          "With snapshot.mode=initial, the Debezium MySQL connector takes a **snapshot** before streaming. It reads the current binlog position under a global read lock, reads the rows in a REPEATABLE READ transaction and sends them as events with op r. Every read event carries that same binlog position, and the connector streams from there.",
          "In this simulation the replica ends with the same rows as the table.",
        ],
        note: {
          kind: "cost",
          text: "The snapshot takes a read lock, so Shopify runs it on a [read replica](read-replica). If the binlog is purged while the connector is stopped for long, it can't resume from the stored position, and snapshot.mode=when_needed takes a new snapshot. Inserted and updated rows get across this way. So how does a deleted row show up in the topic?",
        },
      },
      {
        keyword: "Tombstone",
        title: "A delete arrives as two records",
        scene: SCENES.tombstone,
        body: [
          "Deleting a row sends a delete event whose before holds the deleted row, then a **tombstone** with the same key and a null value (tombstones.on.delete, default true). The dashed cell in the topic is the tombstone.",
          "Kafka __log compaction__ reads the tombstone as a delete, removes the earlier messages for that key, and removes the tombstone itself after a while.",
        ],
        note: {
          kind: "cost",
          text: "On PostgreSQL, a table whose REPLICA IDENTITY is DEFAULT puts only the primary key columns in a delete event's before. Switch it to FULL when you need the whole deleted row. What remains is a connector that dies. Where does it start reading again?",
        },
      },
      {
        keyword: "Offset",
        title: "A crashed connector rereads from the recorded offset",
        scene: SCENES.crash,
        body: [
          "Kafka Connect records the last binlog position the connector sent as its **offset**, every offset.flush.interval.ms, a worker setting that defaults to 60000 ms. When the process dies, the restarted connector reads again from the last recorded offset.",
          "In this simulation, with position 1100 recorded at 3 s and a crash at 3.5 s, the delete and tombstone at position 1200 go out once more after the restart. The replica remembers the last binlog position it applied for each row and skips events that don't go past it.",
        ],
        note: {
          kind: "cost",
          text: "Debezium delivers each change exactly once in normal operation, but repeats some while recovering from a fault. **At-least-once** is what the consumer gets then, so it has to spot duplicates by the event's binlog file, position or GTID.",
        },
      },
    ],
  },
};
