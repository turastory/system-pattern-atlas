import type { Locale } from "@/shared/i18n/locale";

/** Words on the query-execution-plan scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "실행 계획 실행 기록",
    header: {
      explain: "EXPLAIN, customer_id 인덱스 없음, 행 100만 개",
      analyze: "EXPLAIN (ANALYZE, BUFFERS), 같은 쿼리",
      scans: "customer_id = 42를 읽는 세 방법, 버퍼 수(로그 눈금)",
      selectivity: "status = 값, 추정 행(테두리)과 실제 행(막대), 로그 눈금",
      stats: "pending 주문과 고객 JOIN, 추정 행과 실제 행",
    },
    estimated: "추정",
    notExecuted: (ms: string) => `실행하지 않음, EXPLAIN ${ms}ms`,
    removed: (perLoop: string, loops: number) => `Rows Removed by Filter ${perLoop} × ${loops}`,
    returned: (rows: string) => `반환 ${rows}행`,
    totals: (ms: string, buffers: string) => `Execution Time ${ms}ms, 버퍼 ${buffers}`,
    buffersMs: (buffers: string, ms: string) => `버퍼 ${buffers}, ${ms}ms`,
    share: ["0.1%", "4%", "96%"],
    stale: ["ANALYZE 전 (통계: shipped 100%)", "ANALYZE 후"],
    rows: (estimated: string, actual: string) => `추정 ${estimated}, 실제 ${actual}`,
    inner: (loops: string) => `안쪽 Index Scan, loops=${loops}`,
    thumb: { estimated: "추정", actual: "실제" },
  },
  en: {
    title: "Execution plan runs",
    header: {
      explain: "EXPLAIN, no index on customer_id, 1M rows",
      analyze: "EXPLAIN (ANALYZE, BUFFERS), same query",
      scans: "customer_id = 42 read three ways, buffers (log)",
      selectivity: "Estimated (outline) and actual rows (bar), log",
      stats: "Pending orders joined to customers",
    },
    estimated: "estimate",
    notExecuted: (ms: string) => `not executed, EXPLAIN took ${ms} ms`,
    removed: (perLoop: string, loops: number) => `Rows Removed by Filter ${perLoop} × ${loops}`,
    returned: (rows: string) => `${rows} rows returned`,
    totals: (ms: string, buffers: string) => `Execution Time ${ms} ms, ${buffers} buffers`,
    buffersMs: (buffers: string, ms: string) => `${buffers} buffers, ${ms} ms`,
    share: ["0.1%", "4%", "96%"],
    stale: ["Before ANALYZE (stats: shipped 100%)", "After ANALYZE"],
    rows: (estimated: string, actual: string) => `est ${estimated}, actual ${actual}`,
    inner: (loops: string) => `inner Index Scan, loops=${loops}`,
    thumb: { estimated: "estimate", actual: "actual" },
  },
} as const satisfies Record<Locale, unknown>;
