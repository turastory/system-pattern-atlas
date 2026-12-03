import type { CustomerState } from "@/entities/pattern/catalog/shuffle-sharding/simulation";
import type { Locale } from "@/shared/i18n/locale";

const workerName = (worker: number) => `w${worker + 1}`;

/** Words on the shuffle sharding stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "셔플 샤딩 시뮬레이션",
    worker: workerName,
    poison: "독 요청",
    state: { ok: "정상", retried: "재시도", partial: "일부 실패", down: "중단" } satisfies Record<
      CustomerState,
      string
    >,
    story: {
      healthy: "고객 28명, 작업자 8개 정상",
      sending: (worker: number) => `독 요청이 ${workerName(worker)}로 감`,
      crashed: (count: number) => `작업자 ${count}개 멈춤`,
      outcome: (parts: string) => `고객 28명: ${parts}`,
    },
  },
  en: {
    title: "Shuffle sharding simulation",
    worker: workerName,
    poison: "poison",
    state: { ok: "ok", retried: "retried", partial: "some fail", down: "down" } satisfies Record<
      CustomerState,
      string
    >,
    story: {
      healthy: "28 customers, 8 workers healthy",
      sending: (worker: number) => `poison request to ${workerName(worker)}`,
      crashed: (count: number) => `${count} worker${count === 1 ? "" : "s"} down`,
      outcome: (parts: string) => `28 customers: ${parts}`,
    },
  },
} as const satisfies Record<Locale, unknown>;
