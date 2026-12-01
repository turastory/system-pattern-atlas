import type {
  KeyRow,
  Outcome,
  Scenario,
} from "@/entities/pattern/catalog/idempotency-key/simulation";
import type { KeyOpKind } from "@/entities/pattern/catalog/idempotency-key/stage";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the idempotency key stage and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "멱등 키 시뮬레이션",
    client: "클라이언트",
    server: "결제 API",
    store: "idempotency_keys",
    response: "받은 응답",
    replayedSub: "Idempotent-Replayed",
    /** The same, on the narrow stage. */
    replayedShort: "replayed",
    charges: "결제 횟수",
    keyRow: "키 행",
    noKey: "키 없음",
    keyRows: {
      none: "-",
      locked: "locked",
      stored: "stored",
    } satisfies Record<KeyRow, string>,
    gaveUp: "포기",
    charge: "결제",
    timeout: "timeout",
    lost: "유실",
    ignored: "버림",
    retention: "만료",
    offline: "오프라인",
    /** Step names next to the key-store decisions. */
    keyOps: {
      claim: "키 선점",
      expired: "키 만료",
      store: "응답 저장",
      replay: "저장된 응답",
      conflict: "실행 중",
      mismatch: "본문 다름",
    } satisfies Record<KeyOpKind, string>,
    outcome: "결과",
    outcomes: {
      "charged-once": "한 번 결제",
      "charged-twice": "중복 결제",
      rejected: "422 거절",
      "gave-up": "포기",
    } satisfies Record<Outcome, string>,
    outcomeTip: {
      "charged-once": "카드는 한 번 결제됐고 클라이언트는 그 결과를 받았습니다.",
      "charged-twice": "같은 결제가 두 번 실행됐습니다.",
      rejected:
        "카드는 한 번 결제됐지만 클라이언트는 422를 받았습니다. 첫 결제가 어떻게 됐는지 따로 확인해야 합니다.",
      "gave-up": "클라이언트가 재시도를 다 쓰고 결과를 모릅니다.",
    } satisfies Record<Outcome, string>,
    clientTitle: "클라이언트",
    key: "멱등 키",
    keySpec: "Idempotency-Key: 7f3a…",
    keyTip: "모든 재시도에 같은 키를 붙입니다. 끄면 서버는 받은 요청을 모두 실행합니다.",
    timeoutLabel: "응답 대기",
    timeoutTip: "이 시간 안에 응답이 없으면 클라이언트는 같은 요청을 다시 보냅니다.",
    retryDelay: "재시도 간격",
    serverTitle: "서버",
    processing: "처리 시간",
    processingTip: "요청이 도착해 카드를 결제하고 응답을 저장하기까지 걸리는 시간입니다.",
    retentionLabel: "키 보관",
    retentionTip:
      "이 기간이 지난 키는 지워지고, 같은 키의 요청은 새 요청으로 실행됩니다. Stripe는 24시간 이상 보관하고, 이 시뮬레이션은 초 단위로 줄였습니다.",
    scenarioTitle: "장애",
    scenarioTip: "점 색은 지금 설정에서 그 장애가 어떻게 끝나는지입니다.",
    scenarios: {
      "lost-response": "응답 유실",
      "concurrent-retry": "실행 중 재시도",
      "changed-payload": "본문 바뀜",
      "late-retry": "늦은 재시도",
    } satisfies Record<Scenario, string>,
    scenarioDetail: {
      "lost-response": "첫 201이 돌아오는 길에 사라짐",
      "concurrent-retry": "첫 결제가 대기 시간보다 오래 걸림",
      "changed-payload": "재시도가 다른 금액을 보냄",
      "late-retry": "클라이언트가 4초 뒤에 다시 보냄",
    } satisfies Record<Scenario, string>,
  },
  en: {
    title: "Idempotency key simulation",
    client: "Client",
    server: "Payments API",
    store: "idempotency_keys",
    response: "Response",
    replayedSub: "Idempotent-Replayed",
    /** The same, on the narrow stage. */
    replayedShort: "replayed",
    charges: "Charges",
    keyRow: "Key row",
    noKey: "no key",
    keyRows: {
      none: "-",
      locked: "locked",
      stored: "stored",
    } satisfies Record<KeyRow, string>,
    gaveUp: "gave up",
    charge: "charge",
    timeout: "timeout",
    lost: "lost",
    ignored: "ignored",
    retention: "expires",
    offline: "offline",
    keyOps: {
      claim: "claim key",
      expired: "key expired",
      store: "store response",
      replay: "stored response",
      conflict: "in progress",
      mismatch: "body differs",
    } satisfies Record<KeyOpKind, string>,
    outcome: "Outcome",
    outcomes: {
      "charged-once": "Charged once",
      "charged-twice": "Charged twice",
      rejected: "Rejected 422",
      "gave-up": "Gave up",
    } satisfies Record<Outcome, string>,
    outcomeTip: {
      "charged-once": "The card was charged once and the client got that result.",
      "charged-twice": "The same payment ran twice.",
      rejected:
        "The card was charged once, but the client got 422. It has to find out what the first request did.",
      "gave-up": "The client ran out of retries and doesn't know the result.",
    } satisfies Record<Outcome, string>,
    clientTitle: "Client",
    key: "Idempotency key",
    keySpec: "Idempotency-Key: 7f3a…",
    keyTip: "Every retry carries the same key. Without it the server runs every request it gets.",
    timeoutLabel: "Wait",
    timeoutTip: "With no response in this time, the client sends the same request again.",
    retryDelay: "Retry delay",
    serverTitle: "Server",
    processing: "Processing",
    processingTip:
      "Time from the request's arrival to the charge, with the response stored in the same step.",
    retentionLabel: "Key kept",
    retentionTip:
      "A key older than this is deleted, and a request with it runs as new. Stripe keeps keys at least 24 hours; this simulation shrinks that to seconds.",
    scenarioTitle: "Fault",
    scenarioTip: "Each dot shows how that fault ends with the current settings.",
    scenarios: {
      "lost-response": "Lost response",
      "concurrent-retry": "Retry while running",
      "changed-payload": "Changed body",
      "late-retry": "Late retry",
    } satisfies Record<Scenario, string>,
    scenarioDetail: {
      "lost-response": "The first 201 is lost on the way back",
      "concurrent-retry": "The first charge outlasts the client's wait",
      "changed-payload": "The retry sends another amount",
      "late-retry": "The client resends 4 s later",
    } satisfies Record<Scenario, string>,
  },
} as const satisfies Record<Locale, unknown>;

export type StageCopy = (typeof COPY)[Locale];
