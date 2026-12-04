import type { SimulationParams } from "@/entities/pattern/catalog/write-ahead-log/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/write-ahead-log.tsv (guide.ts와 같은 주장만 씁니다)
// 장면은 simulation.ts의 모델이고("이 시뮬레이션에서"), 실제 서버 값은
// research/verify/write-ahead-log의 실행 결과입니다 (postgres:17.12).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The model run the chapter's animation loops. */
  readonly scene: SimulationParams;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const SCENES = {
  inPlace: { scenario: "in-place" },
  wal: { scenario: "wal" },
  checkpoint: { scenario: "checkpoint" },
  async: { scenario: "async" },
} as const satisfies Record<string, SimulationParams>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "WAL",
        gloss:
          "데이터 파일을 고치기 전에 변경을 설명하는 레코드를 로그에 먼저 디스크로 내리는 방식입니다. 커밋은 로그만 flush하면 됩니다.",
      },
      {
        term: "REDO",
        gloss:
          "장애 뒤 데이터 페이지에 아직 반영되지 않은 변경을 WAL 레코드로 다시 적용하는 복구입니다. roll-forward 복구라고도 합니다.",
      },
      {
        term: "체크포인트",
        gloss:
          "그 전에 기록된 변경이 모두 데이터 파일에 반영됐다고 보장되는 지점입니다. 복구는 마지막 체크포인트의 redo 레코드부터 시작합니다.",
      },
      {
        term: "full_page_writes",
        gloss:
          "체크포인트 뒤 페이지를 처음 고칠 때 페이지 전체를 WAL에 쓰는 PostgreSQL 설정입니다. 쓰다 만 페이지를 복구하기 위해서입니다.",
      },
      {
        term: "synchronous_commit",
        gloss:
          "커밋이 성공을 알리기 전에 WAL 처리를 어디까지 기다릴지 정하는 PostgreSQL 설정입니다. off면 flush를 기다리지 않습니다.",
      },
    ],
    chapters: [
      {
        keyword: "데이터 파일",
        title: "커밋마다 데이터 파일 고치기",
        scene: SCENES.inPlace,
        body: [
          "가장 단순한 방법은 커밋할 때 트랜잭션이 바꾼 __데이터 페이지__를 모두 데이터 파일에 쓰는 것입니다. 바뀐 페이지는 테이블과 인덱스 파일 여기저기에 흩어져 있습니다.",
          "이 장면에서 T1은 페이지 A와 B를 고치고 커밋하면서 A부터 씁니다. B를 쓰기 전에 서버가 죽으면, 이 시뮬레이션에서 데이터 파일에는 A만 바뀌어 남습니다. 무엇을 되돌리거나 마저 써야 하는지 알려 줄 기록이 없습니다.",
        ],
        note: {
          kind: "limit",
          text: "페이지마다 따로 쓰면 장애 시점에 따라 트랜잭션이 절반만 남습니다. 그렇다면 페이지를 고치기 전에 변경 내용을 한 파일에 순서대로 먼저 적어 두면 어떨까요? 이것이 **WAL(선행 기록 로그)**입니다.",
        },
      },
      {
        keyword: "WAL",
        title: "로그를 먼저 디스크에 내리기",
        scene: SCENES.wal,
        body: [
          "**WAL**의 핵심은 데이터 파일의 변경이 그 변경을 설명하는 로그 레코드가 영구 저장소에 flush된 뒤에만 쓰인다는 것입니다. PostgreSQL 문서는 커밋을 보장하려면 바뀐 데이터 파일 전부가 아니라 WAL 파일만 flush하면 되고, WAL은 순차로 쓰여 데이터 페이지를 flush하는 것보다 싸다고 설명합니다. 데이터 페이지에 아직 반영되지 않은 변경은 장애 뒤 **REDO**로 다시 적용합니다.",
          "PostgreSQL 17.12에서 실행한 결과 빈 테이블에 한 행을 INSERT한 커밋이 WAL 288바이트, 레코드 4개(Heap INSERT, Btree NEWROOT, Btree INSERT_LEAF, Transaction COMMIT)를 남겼습니다. 첫 행이라 인덱스 루트 페이지를 만드는 NEWROOT(90바이트)가 들어 있어, 288바이트는 한 행 INSERT의 보통 크기가 아닙니다. 이때 테이블 파일에는 그 행이 없었습니다. 서버를 kill -9로 죽이고 다시 띄우자 로그에 automatic recovery in progress와 redo starts at 0/1532230이 찍혔고, 행은 남아 있었습니다.",
        ],
        note: {
          kind: "limit",
          text: "로그는 계속 쌓이고, 복구는 어디서부터 다시 적용할지 알아야 합니다. 그렇다면 그 전의 변경은 데이터 파일에 다 있다고 표시해 두면 어떨까요? 이 지점이 **체크포인트**입니다.",
        },
      },
      {
        keyword: "체크포인트",
        title: "체크포인트로 재실행 범위 줄이기",
        scene: SCENES.checkpoint,
        body: [
          "**체크포인트**는 그 전에 기록된 변경이 모두 데이터 파일에 반영됐다고 보장되는 지점입니다. PostgreSQL은 체크포인트 때 더티 페이지를 모두 디스크에 쓰고, 복구는 마지막 체크포인트의 redo 레코드부터 시작합니다. 그보다 앞의 WAL 세그먼트는 재활용하거나 지울 수 있습니다. 이 시뮬레이션에서 복구는 체크포인트 뒤의 T3 변경 하나만 다시 적용했습니다.",
          "PostgreSQL 17.12에서 실행한 결과 CHECKPOINT 직후 redo_lsn은 0/1532230이었고, kill -9 뒤 재시작 로그의 redo starts at도 같은 위치였습니다. 체크포인트는 기본으로 5분(checkpoint_timeout)마다, 또는 WAL이 max_wal_size(1GB)를 넘기려 할 때 시작합니다.",
        ],
        note: {
          kind: "cost",
          text: "**full_page_writes**가 켜져 있으면 체크포인트 뒤 페이지를 처음 고칠 때 페이지 전체를 WAL에 씁니다. PostgreSQL 17.12에서 실행한 결과 체크포인트 직후 한 행 UPDATE가 WAL 12,584바이트, 같은 행의 다음 UPDATE가 176바이트를 썼습니다. 한 번 더 반복하자 4,288바이트와 176바이트여서, 첫 UPDATE의 크기는 반복마다 달랐습니다. 체크포인트를 자주 하면 복구는 빨라지지만 WAL이 늘어납니다. 그렇다면 커밋마다 기다리는 flush 자체를 건너뛰면 어떨까요?",
        },
      },
      {
        keyword: "synchronous_commit",
        title: "flush를 기다리지 않는 비동기 커밋",
        scene: SCENES.async,
        body: [
          "PostgreSQL에서 **synchronous_commit**을 off로 두면 커밋은 WAL flush를 기다리지 않고 성공을 알립니다. 남은 레코드는 WAL writer가 wal_writer_delay(기본 200ms)마다 flush하고, 잃을 수 있는 구간은 최대 wal_writer_delay의 세 배입니다. 이 시뮬레이션에서 T2와 T3은 응답을 받았지만 flush 전에 서버가 죽어 사라졌습니다.",
          "PostgreSQL 17.12에서 wal_writer_delay를 10s로 늘리고 실행한 결과, synchronous_commit = off로 커밋한 INSERT 3건이 다른 세션에 보였고 flush되지 않은 WAL이 600바이트 남아 있었습니다. kill -9 뒤 재시작하자 3건 모두 없었고, 세 번 반복해도 같았습니다. 운영체제는 계속 돌았지만 이 레코드들은 아직 운영체제에 write되지 않고 서버 공유 메모리의 WAL 버퍼에 있었습니다. 재시작 로그의 redo도 INSERT보다 앞인 체크포인트 레코드에서 끝났습니다. synchronous_commit = on으로 같은 일을 하면 flush 안 된 WAL은 0바이트였고 3건이 남았습니다.",
        ],
        note: {
          kind: "cost",
          text: "잃는 것은 응답한 최근 커밋입니다. PostgreSQL 문서는 데이터 불일치 위험은 없고, 그 트랜잭션들이 깨끗이 중단된 것과 같은 상태가 된다고 설명합니다. MySQL InnoDB는 innodb_flush_log_at_trx_commit을 0이나 2로 두면 최대 약 1초 분량의 트랜잭션을 잃을 수 있습니다. 이 실행의 장애는 프로세스 종료였고, 운영체제 캐시까지 잃는 전원 장애는 확인하지 않았습니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "WAL",
        gloss:
          "Flush a log record describing each change to durable storage before the data file is changed. A commit only has to flush the log.",
      },
      {
        term: "REDO",
        gloss:
          "Recovery that reapplies, from WAL records, the changes the data pages don't have yet after a crash. Also called roll-forward recovery.",
      },
      {
        term: "Checkpoint",
        gloss:
          "A point before which every logged change is guaranteed to be in the data files. Recovery starts at the latest checkpoint's redo record.",
      },
      {
        term: "full_page_writes",
        gloss:
          "The PostgreSQL setting that writes a whole page to the WAL the first time the page changes after a checkpoint, so a partly written page can be repaired.",
      },
      {
        term: "synchronous_commit",
        gloss:
          "The PostgreSQL setting for how much WAL processing a commit waits for before it reports success. With off, it doesn't wait for the flush.",
      },
    ],
    chapters: [
      {
        keyword: "Data files",
        title: "Write the data files at every commit",
        scene: SCENES.inPlace,
        body: [
          "The simplest way is to write every __data page__ a transaction changed to the data files when it commits. Those pages are scattered across table and index files.",
          "In this scene T1 changes pages A and B and, at commit, writes A first. If the server dies before B is written, in this simulation the data file is left with only A changed. Nothing records what to undo or finish.",
        ],
        note: {
          kind: "limit",
          text: "Writing page by page leaves a transaction half applied, depending on when the crash comes. So what if the changes were written in order to one file before any page is touched? That is the **WAL (write-ahead log)**.",
        },
      },
      {
        keyword: "WAL",
        title: "Flush the log first",
        scene: SCENES.wal,
        body: [
          "The central concept of **WAL** is that changes to data files are written only after the log records describing them have been flushed to permanent storage. The PostgreSQL docs say that only the WAL file needs to be flushed to guarantee a commit, rather than every data file the transaction changed, and that the WAL is written sequentially, so syncing it costs much less than flushing data pages. Changes the data pages don't have yet are reapplied after a crash by **REDO**.",
          'In this run on PostgreSQL 17.12, committing a one-row INSERT into an empty table left 288 bytes of WAL in four records (Heap INSERT, Btree NEWROOT, Btree INSERT_LEAF, Transaction COMMIT). As the first row, it included a 90-byte NEWROOT record that creates the index root page, so 288 bytes is not the usual size of a one-row INSERT. The table file didn\'t contain the row yet. After kill -9 and a restart, the log showed "automatic recovery in progress" and "redo starts at 0/1532230", and the row was there.',
        ],
        note: {
          kind: "limit",
          text: "The log keeps growing, and recovery has to know where to start reapplying it. So what if a point were marked before which every change is already in the data files? That point is a **checkpoint**.",
        },
      },
      {
        keyword: "Checkpoint",
        title: "Checkpoints bound what recovery replays",
        scene: SCENES.checkpoint,
        body: [
          "A **checkpoint** is a point before which every logged change is guaranteed to be in the data files. At a checkpoint PostgreSQL flushes all dirty data pages, and recovery starts at the latest checkpoint's redo record. WAL segments before it can be recycled or removed. In this simulation recovery reapplies only T3's change, which came after the checkpoint.",
          'In this run on PostgreSQL 17.12, redo_lsn right after a CHECKPOINT was 0/1532230, and after kill -9 the restart log\'s "redo starts at" named the same position. By default a checkpoint begins every 5 minutes (checkpoint_timeout) or when the WAL is about to exceed max_wal_size (1 GB).',
        ],
        note: {
          kind: "cost",
          text: "With **full_page_writes** on, the first change to a page after a checkpoint writes the whole page to the WAL. In this run on PostgreSQL 17.12 an UPDATE of one row right after a checkpoint wrote 12,584 bytes of WAL, and the next UPDATE of the same row 176 bytes. A second round gave 4,288 and 176 bytes, so the size of the first UPDATE varied between rounds. Frequent checkpoints shorten recovery but grow the WAL. So what if a commit skipped waiting for the flush altogether?",
        },
      },
      {
        keyword: "synchronous_commit",
        title: "Asynchronous commit doesn't wait for the flush",
        scene: SCENES.async,
        body: [
          "With **synchronous_commit** set to off, a PostgreSQL commit reports success without waiting for the WAL flush. The WAL writer flushes the rest every wal_writer_delay (200 ms by default), and the window that can be lost is at most three times wal_writer_delay. In this simulation T2 and T3 got their replies, but the server died before the flush and they were gone.",
          "In this run on PostgreSQL 17.12, with wal_writer_delay raised to 10s, three INSERTs committed with synchronous_commit = off were visible to another session, and 600 bytes of WAL were still unflushed. After kill -9 and a restart all three were gone, in three tries out of three. The operating system stayed up, but these records had not been written to it yet; they were still in the WAL buffers in the server's shared memory. The restart log's redo also ended at the checkpoint record, before the INSERTs. With synchronous_commit = on the same steps left 0 bytes unflushed and all three rows survived.",
        ],
        note: {
          kind: "cost",
          text: "What you lose is the latest acknowledged commits. The PostgreSQL docs say there is no risk of inconsistency: the database ends up as if those transactions had been aborted cleanly. MySQL InnoDB with innodb_flush_log_at_trx_commit at 0 or 2 can lose up to about a second of transactions. The crash in this run killed processes; a power loss, which also takes the operating system's cache, was not tested.",
        },
      },
    ],
  },
};
