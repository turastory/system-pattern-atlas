import type { Locale } from "@/shared/i18n/locale";

/** Words on the optimistic locking stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "낙관적 잠금 시뮬레이션",
    writer: (writer: number) => `W${writer + 1}`,
    retries: "이 시뮬레이션의 재시도",
    retriesSub: (conflicts: number, gaveUp: number) => `충돌 ${conflicts}번, 포기 ${gaveUp}명`,
    record: {
      sql: { name: "documents", sub: "id = 1", field: "version" },
      http: { name: "/documents/1", sub: "", field: "ETag" },
    },
    rowEnd: { gaveUp: "포기" },
    results: {
      read: (writer: string, version: string) => `${writer}  ${version}`,
      sqlOk: (writer: string) => `${writer}  1행 변경`,
      sqlConflict: (writer: string) => `${writer}  0행 변경, 오류 없음`,
      httpOk: (writer: string) => `${writer}  200 OK`,
      httpConflict: (writer: string) => `${writer}  412 Precondition Failed`,
      backoff: (writer: string, ms: number) => `${writer}  ${ms}ms 뒤 다시 읽기`,
      gaveUp: (writer: string) => `${writer}  ConflictError, 포기`,
    },
    observed: (engines: string) => `${engines}에서 관찰`,
    precondition: "If-Match 없으면 428 Precondition Required",
    status: (commits: number, writers: number) => `커밋 ${commits}/${writers}`,
    writersTitle: "작성자",
    writers: "동시 작성자",
    arrival: "도착 구간",
    arrivalTip: "작성자들이 이 구간 안의 무작위 시각에 도착합니다(시드 고정).",
    think: "읽기와 쓰기 사이 작업",
    thinkTip: "읽은 뒤 새 값을 계산하는 시간입니다. 이 동안 아무것도 잠그지 않습니다.",
    retryTitle: "재시도",
    attempts: "최대 시도",
    attemptsTip: "첫 시도를 포함한 횟수입니다. 다 쓰면 예제 코드는 ConflictError를 던집니다.",
    delay: "백오프 기준",
    delayTip:
      "n번째 충돌 뒤 0부터 min(maxDelayMs 1000, baseDelayMs × 2^(n-1)) 사이 무작위로 기다립니다(Full Jitter). 예제 기본값은 20ms입니다.",
    layerTitle: "검사 위치",
    layer: "계층",
    layers: { sql: "SQL", http: "HTTP" },
    layerParam: { sql: "WHERE version = ?", http: 'If-Match: "v<n>"' },
    layerTip: {
      sql: "버전이 맞을 때만 바꾸는 UPDATE입니다. 버전이 바뀌었으면 0행을 바꾸고 오류는 나지 않으므로 행 수를 확인합니다.",
      http: "GET이 준 ETag를 PUT의 If-Match로 돌려보냅니다. 태그가 다르면 412, If-Match가 없으면 428로 거절합니다.",
    },
    footer: (date: string, pg: string, mysql: string) => `${pg}  ${mysql}  ${date}`,
    footerTip:
      "0행 결과는 실제 서버에서 기록한 실행입니다. PostgreSQL REPEATABLE READ에서는 같은 쓰기가 0행 대신 40001로 실패했습니다. 작성자 타임라인은 예제 코드의 applyIfVersion과 retryDelayMs로 돌린 모델이고 DB 측정값이 아닙니다.",
    related: "관련 항목",
    links: { "pessimistic-locking": "비관적 잠금", "lost-update": "갱신 손실" },
    pessimisticResult: (ms: number) => `이 시뮬레이션에서 충돌 0, 최대 대기 ${ms}ms`,
    pessimisticTitle:
      "같은 도착 시각으로 행을 먼저 잠그면 충돌 없이 줄을 서고, 가장 늦은 작성자가 이만큼 기다립니다.",
    lostUpdateResult: "버전 비교가 막는 문제",
    thumb: { conflicts: "0행", optimistic: "WHERE version = ?", pessimistic: "FOR UPDATE" },
    story: {
      databases: { postgresql: "PostgreSQL", mysql: "MySQL" },
      rows: (affected: number) => `${affected}행`,
      wait: "대기",
      retry: "재시도",
      record: "documents  id = 1",
      version: "version",
      uncommitted: (session: string, version: number) => `${session} version ${version}, 커밋 전`,
      zeroRows: (waitedMs: number, version: number) =>
        waitedMs > 0
          ? `T2 ${waitedMs}ms 대기 뒤 0행, 재시도 뒤 version ${version}`
          : `T2 0행 변경, 재시도 뒤 version ${version}`,
      serialization: (code: string, version: number) =>
        `T2 ERROR ${code}, 재시도 뒤 version ${version}`,
      model: (writers: number, thinkMs: number, spreadMs: number) =>
        `작성자 ${writers}명  작업 ${thinkMs}ms  ${spreadMs >= 1000 ? `${spreadMs / 1000}초` : `${spreadMs}ms`} 안에 도착`,
      conflicts: "충돌",
      gaveUp: (count: number) => `포기 ${count}명`,
      longestWait: "최대 대기",
      progress: (commits: number, writers: number, backingOff: number) =>
        backingOff > 0
          ? `커밋 ${commits}/${writers}, 백오프 중 ${backingOff}명`
          : `커밋 ${commits}/${writers}`,
      modelEnd: (conflicts: number, gaveUp: number) =>
        gaveUp > 0
          ? `이 시뮬레이션에서 충돌 ${conflicts}번, 포기 ${gaveUp}명`
          : `이 시뮬레이션에서 충돌 ${conflicts}번`,
    },
  },
  en: {
    title: "Optimistic locking simulation",
    writer: (writer: number) => `W${writer + 1}`,
    retries: "retries in this simulation",
    retriesSub: (conflicts: number, gaveUp: number) => `${conflicts} conflicts, ${gaveUp} gave up`,
    record: {
      sql: { name: "documents", sub: "id = 1", field: "version" },
      http: { name: "/documents/1", sub: "", field: "ETag" },
    },
    rowEnd: { gaveUp: "gave up" },
    results: {
      read: (writer: string, version: string) => `${writer}  ${version}`,
      sqlOk: (writer: string) => `${writer}  1 row changed`,
      sqlConflict: (writer: string) => `${writer}  0 rows changed, no error`,
      httpOk: (writer: string) => `${writer}  200 OK`,
      httpConflict: (writer: string) => `${writer}  412 Precondition Failed`,
      backoff: (writer: string, ms: number) => `${writer}  reread after ${ms}ms`,
      gaveUp: (writer: string) => `${writer}  ConflictError, gave up`,
    },
    observed: (engines: string) => `observed on ${engines}`,
    precondition: "no If-Match: 428 Precondition Required",
    status: (commits: number, writers: number) => `${commits}/${writers} committed`,
    writersTitle: "Writers",
    writers: "Concurrent writers",
    arrival: "Arrival window",
    arrivalTip: "Writers arrive at random times inside this window (fixed seed).",
    think: "Work between read and write",
    thinkTip: "Time spent computing the new value after the read. Nothing is locked meanwhile.",
    retryTitle: "Retry",
    attempts: "Max attempts",
    attemptsTip: "Counts the first attempt. When they run out, the example throws ConflictError.",
    delay: "Backoff base",
    delayTip:
      "After the n-th conflict, waits a random time from 0 up to min(maxDelayMs 1000, baseDelayMs × 2^(n-1)) (Full Jitter). The example's default is 20 ms.",
    layerTitle: "Where the check runs",
    layer: "Layer",
    layers: { sql: "SQL", http: "HTTP" },
    layerParam: { sql: "WHERE version = ?", http: 'If-Match: "v<n>"' },
    layerTip: {
      sql: "An UPDATE that changes the row only if the version still matches. Otherwise it changes 0 rows and raises no error, so check the row count.",
      http: "PUT sends back the ETag from GET in If-Match. A different tag gets 412; no If-Match gets 428.",
    },
    footer: (date: string, pg: string, mysql: string) => `${pg}  ${mysql}  ${date}`,
    footerTip:
      "The 0-row result replays runs recorded on real servers. Under PostgreSQL REPEATABLE READ the same write failed with 40001 instead. The writer timeline is a model run with the example's applyIfVersion and retryDelayMs, not a database measurement.",
    related: "Related",
    links: { "pessimistic-locking": "Pessimistic locking", "lost-update": "Lost update" },
    pessimisticResult: (ms: number) => `0 conflicts, max wait ${ms} ms in this simulation`,
    pessimisticTitle:
      "With the same arrivals, locking the row first queues the writers without conflicts; the last one waits this long.",
    lostUpdateResult: "what the version check prevents",
    thumb: { conflicts: "0 rows", optimistic: "WHERE version = ?", pessimistic: "FOR UPDATE" },
    story: {
      databases: { postgresql: "PostgreSQL", mysql: "MySQL" },
      rows: (affected: number) => (affected === 1 ? "1 row" : `${affected} rows`),
      wait: "wait",
      retry: "retry",
      record: "documents  id = 1",
      version: "version",
      uncommitted: (session: string, version: number) =>
        `${session} version ${version}, uncommitted`,
      zeroRows: (waitedMs: number, version: number) =>
        waitedMs > 0
          ? `T2 waited ${waitedMs} ms, 0 rows; retry ends at version ${version}`
          : `T2 changed 0 rows; retry ends at version ${version}`,
      serialization: (code: string, version: number) =>
        `T2 ERROR ${code}; retry ends at version ${version}`,
      model: (writers: number, thinkMs: number, spreadMs: number) =>
        `${writers} writers  ${thinkMs} ms work  arriving within ${spreadMs >= 1000 ? `${spreadMs / 1000} s` : `${spreadMs} ms`}`,
      conflicts: "conflicts",
      gaveUp: (count: number) => `${count} gave up`,
      longestWait: "longest wait",
      progress: (commits: number, writers: number, backingOff: number) =>
        backingOff > 0
          ? `${commits}/${writers} committed, ${backingOff} backing off`
          : `${commits}/${writers} committed`,
      modelEnd: (conflicts: number, gaveUp: number) =>
        gaveUp > 0
          ? `${conflicts} conflicts, ${gaveUp} gave up in this simulation`
          : `${conflicts} conflicts in this simulation`,
    },
  },
} as const satisfies Record<Locale, unknown>;
