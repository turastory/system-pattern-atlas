import type { Locale } from "@/shared/i18n/locale";

/** Words on the chain-of-responsibility scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "인증, 레이트 리밋, 라우팅 처리자를 지나는 HTTP 요청",
    thumbTitle:
      "요청이 auth, limit, routes, notFound 처리자 사슬을 따라가다 처음 답한 처리자에서 멈추는 모습",
    directTitle: "엔드포인트마다 검사를 직접 부름",
    linesAdded: (n: number) => `+${n}줄`,
    directSummary: (changed: number, lines: number) =>
      `바뀐 엔드포인트 함수 ${changed}개, +${lines}줄`,
    chainTitle: "처리자 사슬 (New에서 조립)",
    endpoints: "엔드포인트",
    unchanged: "그대로",
    chainSummary: (lines: number) => `엔드포인트 0개 수정, New에 +${lines}줄`,
    client: "client",
    authFirst: "auth 먼저",
    limitFirst: "limit 먼저",
    runs: (n: number) => `실행 ${n}`,
    orderOutcome: (ok: number, total: number, counted: number) =>
      `토큰 있는 요청 ${ok}/${total} 성공, 예산에 센 요청 ${counted}`,
    noTerminal: "notFound 없음",
    withTerminal: "notFound 있음",
    end: "끝",
    falloffNone: (n: number) => `모르는 경로 ${n}개: 빈 본문 200`,
    falloffFound: (n: number) => `모르는 경로 ${n}개: 404`,
    costRows: {
      pass1: "1개 통과",
      pass4: "4개 통과",
      pass16: "16개 통과",
      rejectFirst16: "16개 중 첫째가 거절",
    },
    ns: (ns: number) => `${ns} ns`,
    costSummary: "먼저 거절할수록 요청당 비용이 작음",
    written: "Caddyfile에 쓴 순서",
    sorted: "route 밖: 어댑터가 정렬",
    literal: "route 안: 쓴 순서 그대로",
    caddySummary: "route 안에서는 respond가 basic_auth보다 먼저 답함",
  },
  en: {
    title: "HTTP requests passing auth, rate-limit and routing handlers",
    thumbTitle:
      "Requests travel the chain of auth, limit, routes and notFound handlers and stop at the first handler that answers",
    directTitle: "each endpoint calls the checks itself",
    linesAdded: (n: number) => `+${n} lines`,
    directSummary: (changed: number, lines: number) =>
      `${changed} endpoint functions changed, +${lines} lines`,
    chainTitle: "chain of handlers (assembled in New)",
    endpoints: "endpoints",
    unchanged: "unchanged",
    chainSummary: (lines: number) => `0 endpoints changed, +${lines} line in New`,
    client: "client",
    authFirst: "auth first",
    limitFirst: "limit first",
    runs: (n: number) => `ran ${n}`,
    orderOutcome: (ok: number, total: number, counted: number) =>
      `${ok}/${total} token requests served, ${counted} counted against the budget`,
    noTerminal: "no notFound",
    withTerminal: "with notFound",
    end: "end",
    falloffNone: (n: number) => `${n} unknown paths: empty 200`,
    falloffFound: (n: number) => `${n} unknown paths: 404`,
    costRows: {
      pass1: "1 passes on",
      pass4: "4 pass on",
      pass16: "16 pass on",
      rejectFirst16: "16, first rejects",
    },
    ns: (ns: number) => `${ns} ns`,
    costSummary: "the earlier the rejection, the cheaper the request",
    written: "order written in the Caddyfile",
    sorted: "outside route: adapter sorts",
    literal: "inside route: as written",
    caddySummary: "inside route, respond answers before basic_auth runs",
  },
} as const satisfies Record<Locale, unknown>;
