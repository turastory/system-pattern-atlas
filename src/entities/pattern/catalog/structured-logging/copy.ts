import type { SceneId } from "@/entities/pattern/catalog/structured-logging/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the structured-logging scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "구조화 로깅 로컬 실행 기록",
    header: {
      grep: "마지막 1분 /checkout 5xx 사용자를 grep으로",
      inject: "검색어에 줄바꿈이 든 요청 하나",
      json: "같은 질문을 JSON 필드로",
      cost: "필드 5개 로그 한 번의 비용 (ns/op)",
      join: "실패한 gateway 요청 하나와 orders 로그",
      drift: "timeout 경로만 키 이름이 다를 때",
    } satisfies Record<SceneId, string>,
    verdict: { match: "맞음", miss: "놓침", false: "오검출" },
    result: (found: number, truth: number, misses: number, falses: number) =>
      `찾음 ${found} / 정답 ${truth}, 놓침 ${misses}, 오검출 ${falses}`,
    method: {
      grepNaive: "grep, 단순",
      grepAnchored: "grep, 줄 처음부터",
      grepText: "grep, slog 텍스트",
      jq: "jq, slog JSON",
      jqDrift: "jq, 키가 다른 파일",
    },
    lines: (n: string) => `${n}줄`,
    inject: {
      printf: "printf.log",
      json: "json.log",
      outcome: (n: number) => `u0666의 5xx는 json.log에 ${n}줄`,
    },
    size: { title: "이벤트당 바이트", unit: (b: number) => `${b} B` },
    bench: {
      BenchmarkPrintf: "log.Printf",
      BenchmarkSlogText: "slog 텍스트",
      BenchmarkSlogJSON: "slog JSON",
      BenchmarkSlogJSONLogAttrs: "JSON LogAttrs",
      BenchmarkSlogJSONDisabled: "꺼진 Debug",
    },
    ns: (n: number) => `${n} ns`,
    join: {
      gateway: "gateway 502",
      orders: "orders 줄",
      byTime: (n: number) => `시간이 겹친 줄 ${n}개`,
      byId: (error: string) => `request_id가 같은 줄 1개: ${error}`,
      outcome: (n: number, min: number, max: number) =>
        `실패 ${n}건 모두 시간 후보 ${min}개에서 ${max}개`,
    },
    drift: { json: "json.log", drift: "json-drift.log" },
    thumbTitle: "마지막 1분 5xx 사용자",
    thumbGrep: "grep",
    thumbJq: "jq",
  },
  en: {
    title: "Structured logging local runs",
    header: {
      grep: "5xx users on /checkout in the last minute, by grep",
      inject: "One request with a newline in its search query",
      json: "The same question over JSON fields",
      cost: "One log call with five fields (ns/op)",
      join: "One failed gateway request and the orders log",
      drift: "When only the timeout path names its keys differently",
    } satisfies Record<SceneId, string>,
    verdict: { match: "match", miss: "missed", false: "false" },
    result: (found: number, truth: number, misses: number, falses: number) =>
      `found ${found} of ${truth}, ${misses} missed, ${falses} false`,
    method: {
      grepNaive: "grep, naive",
      grepAnchored: "grep, anchored",
      grepText: "grep, slog text",
      jq: "jq, slog JSON",
      jqDrift: "jq, other keys",
    },
    lines: (n: string) => `${n} lines`,
    inject: {
      printf: "printf.log",
      json: "json.log",
      outcome: (n: number) => `u0666's 5xx lines in json.log: ${n}`,
    },
    size: { title: "bytes per event", unit: (b: number) => `${b} B` },
    bench: {
      BenchmarkPrintf: "log.Printf",
      BenchmarkSlogText: "slog text",
      BenchmarkSlogJSON: "slog JSON",
      BenchmarkSlogJSONLogAttrs: "JSON LogAttrs",
      BenchmarkSlogJSONDisabled: "Debug, off",
    },
    ns: (n: number) => `${n} ns`,
    join: {
      gateway: "gateway 502",
      orders: "orders lines",
      byTime: (n: number) => `${n} lines overlap in time`,
      byId: (error: string) => `1 line with its request_id: ${error}`,
      outcome: (n: number, min: number, max: number) =>
        `All ${n} failures: ${min} to ${max} time candidates`,
    },
    drift: { json: "json.log", drift: "json-drift.log" },
    thumbTitle: "5xx users, last minute",
    thumbGrep: "grep",
    thumbJq: "jq",
  },
} as const satisfies Record<Locale, unknown>;
