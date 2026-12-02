import type { Locale } from "@/shared/i18n/locale";

const ROWS = ["a", "b", "c", "d", "e", "f"];

/** Row name on the stage: a, b, c, ... */
export const rowName = (row: number) => ROWS[row] ?? String(row);

/** Words on the MVCC stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "MVCC 시뮬레이션",
    tick: "틱",
    lanes: { L: "L", W: "W", vacuum: "autovacuum", purge: "purge" },
    model: (rows: number, perPage: number) =>
      `이 시뮬레이션에서  행 ${rows}개, 페이지당 튜플 ${perPage}개`,
    heap: "t (heap)",
    page: "페이지",
    xminXmax: "xmin  xmax",
    innodb: { index: "t (클러스터드 인덱스)", undo: "undo 로그", trx: "DB_TRX_ID" },
    pages: "테이블 크기 (페이지)",
    pagesSub: (start: number) => `시작 ${start}페이지`,
    hll: "History list length",
    hllSub: (pages: number) => `테이블 ${pages}페이지 그대로`,
    dead: (dead: number, held: number) =>
      held > 0 ? `dead tuple ${dead}개, 지울 수 없음 ${held}개` : `dead tuple ${dead}개`,
    undoCount: (records: number, held: number) =>
      held > 0 ? `undo 레코드 ${records}개, 지울 수 없음 ${held}개` : `undo 레코드 ${records}개`,
    vacuumRun: (tick: number) => `autovacuum (틱 ${tick})`,
    purgeRun: (tick: number, removed: number) => `purge (틱 ${tick}): 레코드 ${removed}개 삭제`,
    noCleanup: { vacuum: "autovacuum 아직 안 돎", purge: "purge가 아직 지운 것 없음" },
    longRead: (row: string, value: string, versions: number) =>
      `L  ${row} = ${value}  버전 ${versions}개 읽음`,
    freshRead: (row: string, value: string, versions: number) =>
      `새 트랜잭션  ${row} = ${value}  버전 ${versions}개 읽음`,
    status: (tick: number, total: number) => `틱 ${tick}/${total}`,
    databaseTitle: "데이터베이스",
    database: "제품",
    databases: { postgresql: "PostgreSQL 17", mysql: "MySQL 8.4 InnoDB" },
    longTitle: "오래 열린 트랜잭션 L",
    long: "스냅샷",
    longs: { none: "없음", commit: "틱 4에 COMMIT", open: "끝까지 열림" },
    longTip:
      "L은 틱 1의 UPDATE 전에 REPEATABLE READ 스냅샷을 잡고 a를 읽습니다. W는 틱마다 모든 행을 한 번씩 고치고 바로 커밋합니다. 스냅샷이 어떤 버전을 보는지는 스냅샷 격리 항목에서 다룹니다.",
    vacuumTitle: "autovacuum",
    naptime: "간격",
    naptimes: (ticks: number) => `${ticks}틱`,
    naptimeTip:
      "검사할 때 dead tuple이 autovacuum_vacuum_threshold + autovacuum_vacuum_scale_factor × 행 수(이 시뮬레이션에서 2 + 0.2 × 4)를 넘으면 VACUUM합니다. 실제 기본 간격은 1min입니다.",
    observed: (engine: string) => `${engine}에서 관찰`,
    observedScale: {
      postgresql: (rows: string) => `${rows}행 테이블의 페이지 수`,
      mysql: "History list length",
    },
    bars: {
      postgresql: {
        start: "시작",
        held: "스냅샷 열고 전체 UPDATE 4번",
        after: "COMMIT 뒤 VACUUM",
        reused: "다시 전체 UPDATE 4번",
        full: "VACUUM FULL",
        control: "대조: 스냅샷 없이 매번 VACUUM",
      },
      mysql: {
        start: "시작",
        held: (updates: string) => `스냅샷 열고 한 행 UPDATE ${updates}번`,
        after1: "COMMIT 1초 뒤",
        after10: "COMMIT 10초 뒤",
        otherHeld: (updates: string) => `다른 실행: UPDATE 트랜잭션 ${updates}개`,
        otherAfter10: "다른 실행: COMMIT 10초 뒤",
      },
    },
    vacuumNote: (removed: number, held: number) =>
      held > 0
        ? `VACUUM: ${removed} removed, ${held} are dead but not yet removable`
        : `VACUUM: ${removed} removed`,
    tableFile: (bytes: string) => `테이블 파일 ${bytes}바이트, 그대로`,
    recorded: (date: string, pg: string, mysql: string) => `${pg}  ${mysql}  ${date}`,
    recordedTip: {
      postgresql:
        "관찰 값은 실제 서버에서 실행한 결과입니다. 페이지 수는 pg_relation_size, 개수는 VACUUM VERBOSE 출력입니다. 커밋 뒤 VACUUM은 공간을 재사용할 뿐 파일을 줄이지 않았고, VACUUM FULL이 테이블을 다시 써서 줄였습니다.",
      mysql: (oldMs: string, newMs: string) =>
        `관찰 값은 실제 서버에서 실행한 결과로, INNODB_METRICS의 trx_rseg_history_len입니다. 커밋 뒤 언제 줄어드는지는 실행마다 달랐습니다. 한 행을 오래된 트랜잭션이 읽는 데 ${oldMs}ms, 새 트랜잭션이 ${newMs}ms 걸렸지만(7회 중앙값) 시간은 실행마다 다릅니다.`,
    },
    related: "관련 항목",
    links: { "snapshot-isolation": "스냅샷 격리", "isolation-levels": "격리 수준" },
    thumb: { pages: "페이지" },
    story: {
      begin: "L  BEGIN ISOLATION LEVEL REPEATABLE READ, SELECT a",
      update: (tick: number) => `W  틱 ${tick}: 모든 행 UPDATE, COMMIT`,
      commit: "L  COMMIT",
    },
  },
  en: {
    title: "MVCC simulation",
    tick: "tick",
    lanes: { L: "L", W: "W", vacuum: "autovacuum", purge: "purge" },
    model: (rows: number, perPage: number) =>
      `In this simulation  ${rows} rows, ${perPage} tuples per page`,
    heap: "t (heap)",
    page: "page",
    xminXmax: "xmin  xmax",
    innodb: { index: "t (clustered index)", undo: "undo log", trx: "DB_TRX_ID" },
    pages: "Table size (pages)",
    pagesSub: (start: number) => `start ${start} ${start === 1 ? "page" : "pages"}`,
    hll: "History list length",
    hllSub: (pages: number) => `table stays at ${pages} ${pages === 1 ? "page" : "pages"}`,
    dead: (dead: number, held: number) =>
      held > 0 ? `${dead} dead tuples, ${held} not removable` : `${dead} dead tuples`,
    undoCount: (records: number, held: number) =>
      held > 0 ? `${records} undo records, ${held} not removable` : `${records} undo records`,
    vacuumRun: (tick: number) => `autovacuum (tick ${tick})`,
    purgeRun: (tick: number, removed: number) =>
      `purge (tick ${tick}): ${removed} records discarded`,
    noCleanup: { vacuum: "no autovacuum yet", purge: "nothing purged yet" },
    longRead: (row: string, value: string, versions: number) =>
      `L  ${row} = ${value}  ${versions} ${versions === 1 ? "version" : "versions"} read`,
    freshRead: (row: string, value: string, versions: number) =>
      `new transaction  ${row} = ${value}  ${versions} ${versions === 1 ? "version" : "versions"} read`,
    status: (tick: number, total: number) => `tick ${tick}/${total}`,
    databaseTitle: "Database",
    database: "Product",
    databases: { postgresql: "PostgreSQL 17", mysql: "MySQL 8.4 InnoDB" },
    longTitle: "Long transaction L",
    long: "Snapshot",
    longs: { none: "none", commit: "COMMIT at tick 4", open: "stays open" },
    longTip:
      "L takes a REPEATABLE READ snapshot before tick 1's UPDATE and reads a. W updates every row once per tick and commits at once. Which version a snapshot sees is covered in the snapshot isolation entry.",
    vacuumTitle: "autovacuum",
    naptime: "Interval",
    naptimes: (ticks: number) => `${ticks} ${ticks === 1 ? "tick" : "ticks"}`,
    naptimeTip:
      "At each check autovacuum runs VACUUM when the dead tuples exceed autovacuum_vacuum_threshold + autovacuum_vacuum_scale_factor × rows (2 + 0.2 × 4 in this simulation). The real default interval is 1min.",
    observed: (engine: string) => `observed on ${engine}`,
    observedScale: {
      postgresql: (rows: string) => `pages of a ${rows}-row table`,
      mysql: "History list length",
    },
    bars: {
      postgresql: {
        start: "start",
        held: "4 full UPDATEs, snapshot open",
        after: "VACUUM after COMMIT",
        reused: "4 more full UPDATEs",
        full: "VACUUM FULL",
        control: "control: VACUUM each round, no snapshot",
      },
      mysql: {
        start: "start",
        held: (updates: string) => `${updates} UPDATEs of one row, snapshot open`,
        after1: "1 s after COMMIT",
        after10: "10 s after COMMIT",
        otherHeld: (updates: string) => `another run: ${updates} UPDATE transactions`,
        otherAfter10: "another run: 10 s after COMMIT",
      },
    },
    vacuumNote: (removed: number, held: number) =>
      held > 0
        ? `VACUUM: ${removed} removed, ${held} are dead but not yet removable`
        : `VACUUM: ${removed} removed`,
    tableFile: (bytes: string) => `table file ${bytes} bytes, unchanged`,
    recorded: (date: string, pg: string, mysql: string) => `${pg}  ${mysql}  ${date}`,
    recordedTip: {
      postgresql:
        "Observed values come from runs on a real server: pages from pg_relation_size, counts from VACUUM VERBOSE. VACUUM after COMMIT reused the space but did not shrink the file; VACUUM FULL rewrote the table to shrink it.",
      mysql: (oldMs: string, newMs: string) =>
        `Observed values come from runs on a real server: trx_rseg_history_len in INNODB_METRICS. When it dropped after COMMIT differed between runs. Reading one row took ${oldMs} ms for the old transaction and ${newMs} ms for a new one (median of 7), but timings vary between runs.`,
    },
    related: "Related",
    links: { "snapshot-isolation": "Snapshot isolation", "isolation-levels": "Isolation levels" },
    thumb: { pages: "pages" },
    story: {
      begin: "L  BEGIN ISOLATION LEVEL REPEATABLE READ, SELECT a",
      update: (tick: number) => `W  tick ${tick}: UPDATE every row, COMMIT`,
      commit: "L  COMMIT",
    },
  },
} as const satisfies Record<Locale, unknown>;
