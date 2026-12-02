import {
  DEFAULT_PARAMS,
  type SimulationParams,
} from "@/entities/pattern/catalog/idempotency-key/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/idempotency-key.tsv (guide.ts와 같은 주장만 씁니다)

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: SimulationParams;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const SCENES = {
  noKey: { ...DEFAULT_PARAMS, scenario: "lost-response", idempotencyKey: false },
  key: { ...DEFAULT_PARAMS, scenario: "lost-response", idempotencyKey: true },
  concurrent: { ...DEFAULT_PARAMS, scenario: "concurrent-retry", idempotencyKey: true },
  changed: { ...DEFAULT_PARAMS, scenario: "changed-payload", idempotencyKey: true },
  late: { ...DEFAULT_PARAMS, scenario: "late-retry", idempotencyKey: true },
} as const satisfies Record<string, SimulationParams>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "재시도",
        gloss: "응답을 받지 못한 클라이언트가 같은 요청을 다시 보냅니다.",
        slug: "retry",
      },
      {
        term: "멱등 키",
        gloss:
          "클라이언트가 작업마다 하나 만들어 모든 시도에 붙이는 값으로, 서버는 같은 키의 재시도에 저장된 응답을 돌려줍니다.",
      },
      {
        term: "키 잠금",
        gloss: "첫 요청이 실행되는 동안 키를 차지해, 같은 키로 온 요청에 409를 돌려줍니다.",
      },
      {
        term: "지문",
        gloss:
          "서버가 키와 함께 저장해 비교하는 요청 본문의 요약값으로, 같은 키에 다른 본문이 오면 거절합니다.",
      },
      {
        term: "보관 기간",
        gloss:
          "서버가 키를 지우기 전까지 두는 시간으로, 클라이언트가 재시도할 수 있는 시간을 정합니다.",
      },
    ],
    chapters: [
      {
        keyword: "재시도",
        title: "응답을 잃어 다시 보내기",
        scene: SCENES.noKey,
        body: [
          "결제를 만드는 POST는 응답만 사라져도 클라이언트가 결과를 모릅니다. Stripe는 연결 전 실패, 서버 처리 중 실패, 처리 뒤 응답 유실을 구분하는데, 클라이언트에게는 셋이 똑같이 보입니다.",
          "이 시뮬레이션에서 첫 201이 돌아오는 길에 사라지고, 클라이언트는 응답 대기 시간이 지나 같은 POST를 다시 보내는 **재시도**를 합니다. 서버는 받은 요청을 모두 실행해 카드를 두 번 결제합니다.",
        ],
        note: {
          kind: "limit",
          text: "서버는 두 번째 요청이 첫 요청의 재시도인지 알 수 없습니다. 그렇다면 클라이언트가 모든 시도에 같은 표시를 붙이면 어떨까요?",
        },
      },
      {
        keyword: "멱등 키",
        title: "같은 키로 다시 보내기",
        scene: SCENES.key,
        body: [
          "클라이언트는 작업마다 **멱등 키(idempotency key)**를 하나 만들어 모든 시도의 Idempotency-Key 헤더에 붙입니다. 서버는 요청이 오면 키를 차지하고, 결제한 뒤 응답을 키 행에 저장합니다. 같은 키의 재시도에는 저장된 응답을 돌려주고, Stripe는 여기에 Idempotent-Replayed: true 헤더를 붙입니다.",
          "시도마다 새 키를 만들면 서버는 재시도를 새 작업으로 봅니다. Stripe는 V4 UUID처럼 충분히 무작위인 값이나 장바구니 id처럼 작업에 붙은 값을 권하고, SDK 호출이나 프로세스 재시작을 넘어 재시도하면 키를 저장해 두고 다시 쓰라고 합니다.",
        ],
        note: {
          kind: "limit",
          text: "첫 요청이 아직 실행 중일 때 재시도가 오면, 돌려줄 응답이 아직 없습니다. 이때 서버는 무엇을 돌려줘야 할까요?",
        },
      },
      {
        keyword: "키 잠금",
        title: "실행 중에 온 재시도를 409로 돌려보내기",
        scene: SCENES.concurrent,
        body: [
          "첫 결제가 클라이언트의 대기 시간보다 오래 걸리면, 재시도가 도착할 때 첫 요청이 쥔 **키 잠금**이 아직 풀리지 않았습니다. IETF 초안은 이때 409를 권하고, Stripe도 같은 키의 요청이 실행 중이면 409를 줍니다. 클라이언트는 기다렸다가 같은 키로 다시 보냅니다.",
          "예제는 INSERT ... ON CONFLICT DO NOTHING으로 키를 차지하고, PostgreSQL은 같은 키의 INSERT가 커밋되지 않았으면 끝날 때까지 기다립니다. 이 시뮬레이션에서 409를 받은 재시도는 다음 시도에 저장된 201을 받습니다.",
        ],
        note: {
          kind: "limit",
          text: "서버가 키만 비교하면, 같은 키에 다른 본문을 보낸 요청에도 첫 요청의 결과를 돌려줍니다. 그렇다면 서버는 본문이 바뀐 것을 어떻게 알아볼까요?",
        },
      },
      {
        keyword: "지문",
        title: "같은 키에 다른 본문 거절하기",
        scene: SCENES.changed,
        body: [
          "서버는 요청 본문의 **지문(fingerprint)**을 키와 함께 저장해 비교합니다. IETF 초안은 본문이 다르면 422를 권하고, Stripe는 idempotency_error, AWS EC2는 IdempotentParameterMismatch를 돌려줍니다.",
          "이 시뮬레이션에서 재시도가 4200 대신 9900을 보내면 422를 받습니다. 카드는 한 번 결제됐지만, 클라이언트는 첫 결제가 어떻게 됐는지 따로 확인해야 합니다.",
        ],
        note: {
          kind: "limit",
          text: "키는 보관 기간이 지나면 지워지고, 그 뒤에는 같은 키도 새 요청으로 실행됩니다. 그렇다면 키를 지운 뒤에 온 재시도는 어떻게 될까요?",
        },
      },
      {
        keyword: "보관 기간",
        title: "보관 기간이 지난 재시도",
        scene: SCENES.late,
        body: [
          "이 시뮬레이션에서 클라이언트가 4초 뒤에야 다시 보내면, 3초 동안 보관한 키는 이미 만료됐습니다. 서버는 재시도를 새 요청으로 실행해 두 번 결제합니다.",
          "Stripe API v1은 키를 최소 24시간, v2는 30일, Adyen은 7일에서 14일 동안 둡니다. 이 **보관 기간**에 대해 IETF 초안은 만료 정책을 문서로 공개하라고 합니다.",
        ],
        note: {
          kind: "cost",
          text: "보관 기간이 재시도할 수 있는 시간을 정합니다. Stripe는 24시간 안에만 같은 키로 재시도하고, 그 뒤에도 결과를 모르면 객체 조회와 웹훅으로 결과를 맞춰 보라고 합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Retry",
        gloss: "A client that got no response sends the same request again.",
        slug: "retry",
      },
      {
        term: "Idempotency key",
        gloss:
          "A value the client makes once per operation and puts on every attempt. The server answers a retry with the same key with the stored response.",
      },
      {
        term: "Key lock",
        gloss:
          "The first request holds the key while it runs, and a request with the same key gets 409.",
      },
      {
        term: "Fingerprint",
        gloss:
          "A digest of the request body the server stores with the key, so it can reject a different body under the same key.",
      },
      {
        term: "Retention period",
        gloss:
          "How long the server keeps a key before deleting it, which sets how long a client can retry.",
      },
    ],
    chapters: [
      {
        keyword: "Retry",
        title: "A lost response gets resent",
        scene: SCENES.noKey,
        body: [
          "When the response to a POST that creates a payment is lost, the client doesn't know the result. Stripe separates failures before connecting, failures while the server works and responses lost after the work, and all three look the same to the client.",
          "In this simulation the first 201 is lost on the way back, and the client sends the same POST again after its wait runs out, a **retry**. The server runs every request it receives and charges the card twice.",
        ],
        note: {
          kind: "limit",
          text: "The server can't tell that the second request retries the first. So what if the client put the same mark on every attempt?",
        },
      },
      {
        keyword: "Idempotency key",
        title: "Resend with the same key",
        scene: SCENES.key,
        body: [
          "The client makes one **idempotency key** per operation and puts it in the Idempotency-Key header of every attempt. The server claims the key when the request arrives, charges, then stores the response in the key's row. A retry with the same key gets the stored response back, and Stripe marks it with an Idempotent-Replayed: true header.",
          "A new key per attempt makes the server see the retry as a new operation. Stripe suggests V4 UUIDs or other random enough values, or a value tied to the operation such as a cart id, and says to store the key and reuse it when retrying across SDK calls or process restarts.",
        ],
        note: {
          kind: "limit",
          text: "When a retry arrives while the first request is still running, there is no response to return yet. So what should the server answer?",
        },
      },
      {
        keyword: "Key lock",
        title: "A retry while the first still runs",
        scene: SCENES.concurrent,
        body: [
          "When the first charge takes longer than the client waits, the key is still locked when the retry arrives, a **key lock**. The IETF draft recommends 409 here, and Stripe also answers 409 while a request with the same key runs. The client waits and sends again with the same key.",
          "The example claims the key with INSERT ... ON CONFLICT DO NOTHING, and PostgreSQL waits while an INSERT of the same key is uncommitted. In this simulation the retry that got 409 receives the stored 201 on its next attempt.",
        ],
        note: {
          kind: "limit",
          text: "A server that compares only the key returns the first result even to a request that sent a different body with that key. So how does the server notice that the body changed?",
        },
      },
      {
        keyword: "Fingerprint",
        title: "The same key with a different body",
        scene: SCENES.changed,
        body: [
          "The server stores a **fingerprint** of the request body with the key and compares it. The IETF draft recommends 422 when the body differs; Stripe returns idempotency_error and AWS EC2 IdempotentParameterMismatch.",
          "In this simulation a retry that sends 9900 instead of 4200 gets 422. The card was charged once, but the client has to find out separately what happened to the first charge.",
        ],
        note: {
          kind: "limit",
          text: "Keys are deleted after the retention period, and after that the same key runs as a new request. So what happens to a retry that comes after the key is gone?",
        },
      },
      {
        keyword: "Retention period",
        title: "A retry after the retention period",
        scene: SCENES.late,
        body: [
          "In this simulation the client resends only after 4 seconds, when the key kept for 3 seconds has already expired. The server runs the retry as a new request and charges twice.",
          "Stripe API v1 keeps keys for at least 24 hours, API v2 for 30 days, and Adyen for 7 to 14 days. For this **retention period**, the IETF draft says to publish the expiry policy.",
        ],
        note: {
          kind: "cost",
          text: "The retention period sets how long a client can retry. Stripe says to retry with the same key only within 24 hours, and to reconcile through object lookups and webhooks when the result is still unknown after that.",
        },
      },
    ],
  },
};
