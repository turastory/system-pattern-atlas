import type { Locale } from "@/shared/i18n/locale";

/** Words on the write-ahead log scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "선행 기록 로그 시뮬레이션",
    mode: {
      "in-place": "이 시뮬레이션에서  로그 없이 데이터 파일을 고침",
      wal: "이 시뮬레이션에서  WAL, synchronous_commit = on",
      checkpoint: "이 시뮬레이션에서  WAL과 CHECKPOINT",
      async: "이 시뮬레이션에서  WAL, synchronous_commit = off",
    },
    memory: "메모리 (버퍼)",
    lost: "메모리 잃음",
    disk: "데이터 파일",
    log: "WAL",
    redoFrom: "redo 시작",
    acked: "응답한 커밋",
    step: {
      update: (tx: string, page: string, value: number) => `${tx}  UPDATE ${page} = ${value}`,
      commitInPlace: (tx: string) => `${tx}  COMMIT: 바뀐 페이지를 차례로 씀`,
      commitSync: (tx: string) => `${tx}  COMMIT: WAL flush 뒤 응답`,
      commitAsync: (tx: string) => `${tx}  COMMIT: flush 전에 응답`,
      writePage: (page: string) => `페이지 ${page}를 데이터 파일에 씀`,
      walwriter: "WAL writer: WAL flush (wal_writer_delay마다)",
      checkpoint: "CHECKPOINT: 더티 페이지를 쓰고 redo 시작점을 옮김",
      crash: "장애: 메모리와 flush 안 된 WAL을 잃음",
      recover: (applied: number) => `재시작: WAL 레코드 ${applied}개 redo`,
      recoverNone: "재시작: 재실행할 로그 없음",
    },
    outcome: {
      "half-applied": "트랜잭션 절반만 반영",
      recovered: "커밋 모두 복구",
      lost: (count: number) => `응답한 커밋 ${count}개 잃음`,
    },
    thumb: { disk: "디스크", log: "WAL" },
  },
  en: {
    title: "Write-ahead log simulation",
    mode: {
      "in-place": "In this simulation  no log, pages written in place",
      wal: "In this simulation  WAL, synchronous_commit = on",
      checkpoint: "In this simulation  WAL and CHECKPOINT",
      async: "In this simulation  WAL, synchronous_commit = off",
    },
    memory: "memory (buffers)",
    lost: "memory lost",
    disk: "data file",
    log: "WAL",
    redoFrom: "redo from",
    acked: "commits acknowledged",
    step: {
      update: (tx: string, page: string, value: number) => `${tx}  UPDATE ${page} = ${value}`,
      commitInPlace: (tx: string) => `${tx}  COMMIT: write each changed page`,
      commitSync: (tx: string) => `${tx}  COMMIT: reply after WAL flush`,
      commitAsync: (tx: string) => `${tx}  COMMIT: reply before the flush`,
      writePage: (page: string) => `write page ${page} to the data file`,
      walwriter: "WAL writer: flush (every wal_writer_delay)",
      checkpoint: "CHECKPOINT: write dirty pages, move the redo point",
      crash: "crash: memory and unflushed WAL are gone",
      recover: (applied: number) =>
        `restart: redo ${applied} WAL ${applied === 1 ? "record" : "records"}`,
      recoverNone: "restart: no log to redo",
    },
    outcome: {
      "half-applied": "Transaction half applied",
      recovered: "Every commit recovered",
      lost: (count: number) => `${count} acknowledged ${count === 1 ? "commit" : "commits"} lost`,
    },
    thumb: { disk: "disk", log: "WAL" },
  },
} as const satisfies Record<Locale, unknown>;
