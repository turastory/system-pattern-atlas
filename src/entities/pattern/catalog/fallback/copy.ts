import type { CallOutcome } from "@/entities/pattern/catalog/fallback/simulation";
import type { Locale } from "@/shared/i18n/locale";

const KO_OUTCOME: Record<CallOutcome, string> = {
  primary: "정상",
  fixed: "고정 문구",
  database: "DB 조회",
  error: "오류",
};
const EN_OUTCOME: Record<CallOutcome, string> = {
  primary: "primary",
  fixed: "fixed",
  database: "database",
  error: "errors",
};

const list = (names: Record<CallOutcome, string>, counts: Record<CallOutcome, number>) =>
  (Object.keys(names) as CallOutcome[])
    .filter((key) => counts[key] > 0)
    .map((key) => `${names[key]} ${counts[key]}`)
    .join(", ");

/** Words on the fallback scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "대체 응답 시뮬레이션",
    caller: "주문 화면",
    primary: "배송 서비스",
    database: "공급망 DB",
    background: "풀필먼트",
    hang: "응답 없음",
    error: "오류 응답",
    latency: "호출별 지연",
    load: (perSec: number, capacity: number) => `초당 ${perSec}건, 용량 ${capacity}`,
    backgroundFailed: (count: number) => `실패 ${count}`,
    caption: {
      healthy: "배송 서비스 정상",
      passOn: "오류를 그대로 전달",
      waitThenFixed: "600ms 기다린 뒤 고정 문구",
      openFixed: "회로 열림, 바로 고정 문구",
      database: "실패하면 DB에 직접 조회",
      overloaded: "DB 과부하, 대체도 실패",
      failover: "매 호출 두 경로 모두 조회",
    },
    outcome: (counts: Record<CallOutcome, number>) => list(KO_OUTCOME, counts),
  },
  en: {
    title: "Fallback simulation",
    caller: "Order page",
    primary: "Shipping",
    database: "Supply DB",
    background: "Fulfillment",
    hang: "no answer",
    error: "errors",
    latency: "Latency per call",
    load: (perSec: number, capacity: number) => `${perSec}/s, capacity ${capacity}`,
    backgroundFailed: (count: number) => `${count} failed`,
    caption: {
      healthy: "shipping service healthy",
      passOn: "errors passed on",
      waitThenFixed: "fixed text after 600 ms",
      openFixed: "circuit open, fixed text at once",
      database: "on failure, ask the database",
      overloaded: "database overloaded, fallback fails",
      failover: "every call asks both",
    },
    outcome: (counts: Record<CallOutcome, number>) => list(EN_OUTCOME, counts),
  },
} as const satisfies Record<Locale, unknown>;
