import type { KeyRow, Outcome } from "@/entities/pattern/catalog/idempotency-key/simulation";
import type { KeyOpKind } from "@/entities/pattern/catalog/idempotency-key/stage";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the idempotency key stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "멱등 키 시뮬레이션",
    client: "클라이언트",
    server: "결제 API",
    charges: "결제 횟수",
    keyRows: {
      none: "-",
      locked: "locked",
      stored: "stored",
    } satisfies Record<KeyRow, string>,
    lost: "유실",
    ignored: "버림",
    /** Step names next to the key-store decisions. */
    keyOps: {
      claim: "키 선점",
      expired: "키 만료",
      store: "응답 저장",
      replay: "저장된 응답",
      conflict: "실행 중",
      mismatch: "본문 다름",
    } satisfies Record<KeyOpKind, string>,
    outcomes: {
      "charged-once": "한 번 결제",
      "charged-twice": "중복 결제",
      rejected: "422 거절",
      "gave-up": "포기",
    } satisfies Record<Outcome, string>,
    /** Captions of the story scenes. */
    scene: {
      store: "키 저장소",
      attempt: (n: number) => `시도 ${n}`,
      sent: "POST 전송",
      arrived: "도착",
      charged: "카드 결제",
      responded: (status: number) => `${status} 응답`,
      received: (status: number) => `${status} 받음`,
      waited: "응답 대기 초과",
      gaveUp: "재시도 포기",
    },
  },
  en: {
    title: "Idempotency key simulation",
    client: "Client",
    server: "Payments API",
    charges: "Charges",
    keyRows: {
      none: "-",
      locked: "locked",
      stored: "stored",
    } satisfies Record<KeyRow, string>,
    lost: "lost",
    ignored: "ignored",
    keyOps: {
      claim: "claim key",
      expired: "key expired",
      store: "store response",
      replay: "stored response",
      conflict: "in progress",
      mismatch: "body differs",
    } satisfies Record<KeyOpKind, string>,
    outcomes: {
      "charged-once": "Charged once",
      "charged-twice": "Charged twice",
      rejected: "Rejected 422",
      "gave-up": "Gave up",
    } satisfies Record<Outcome, string>,
    scene: {
      store: "Key store",
      attempt: (n: number) => `Attempt ${n}`,
      sent: "POST sent",
      arrived: "arrives",
      charged: "card charged",
      responded: (status: number) => `${status} sent back`,
      received: (status: number) => `${status} received`,
      waited: "timed out",
      gaveUp: "gave up",
    },
  },
} as const satisfies Record<Locale, unknown>;

export type StageCopy = (typeof COPY)[Locale];
