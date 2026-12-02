import {
  DEFAULT_PARAMS,
  type SimulationParams,
} from "@/entities/pattern/catalog/duplicate-processing/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/duplicate-processing.tsv (guide.ts와 같은 주장만 씁니다)

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: SimulationParams;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const SCENES = {
  fits: { ...DEFAULT_PARAMS, maxPollRecords: 2 },
  crash: { ...DEFAULT_PARAMS, maxPollRecords: 2, crash: true },
  overrun: DEFAULT_PARAMS,
  longerInterval: { ...DEFAULT_PARAMS, maxPollIntervalMs: 3_500 },
  idempotent: { ...DEFAULT_PARAMS, maxPollRecords: 2, crash: true, idempotencyKey: true },
} as const satisfies Record<string, SimulationParams>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "enable.auto.commit",
        gloss:
          "처리 완료와 무관하게 백그라운드에서 위치를 커밋하는 Kafka 컨슈머 설정입니다. 기본값은 true입니다.",
      },
      {
        term: "session.timeout.ms",
        gloss:
          "하트비트 없이 이 시간이 지나야 죽은 컨슈머의 파티션이 다른 컨슈머로 넘어갑니다. classic 그룹 프로토콜의 설정이고 기본 45,000ms입니다.",
      },
      {
        term: "max.poll.interval.ms",
        gloss:
          "컨슈머가 poll()을 다시 불러야 하는 시간 한도입니다. 넘기면 컨슈머가 스스로 그룹을 떠납니다. 기본 300,000ms입니다.",
      },
      {
        term: "max.poll.records",
        gloss: "poll() 한 번이 돌려주는 레코드 수의 상한입니다. 기본 500입니다.",
      },
      {
        term: "멱등 키",
        gloss:
          "같은 요청임을 알리는 키입니다. 같은 키로 요청이 다시 오면 첫 결과를 돌려주고 효과는 다시 내지 않습니다.",
        slug: "idempotency-key",
      },
    ],
    chapters: [
      {
        keyword: "enable.auto.commit",
        title: "결제한 뒤 커밋하기",
        scene: SCENES.fits,
        body: [
          "컨슈머 그룹 billing의 c1과 c2가 orders 파티션 하나를 나눠 읽고, 주문마다 결제 API를 부릅니다. 이 장면에서는 c1이 파티션을 받아 2건씩 결제하고 c2는 대기합니다.",
          "**enable.auto.commit**의 기본값은 true이고, auto.commit.interval.ms(기본 5,000ms)마다 처리 완료와 무관하게 백그라운드에서 위치를 커밋합니다. 처리 뒤 직접 커밋하려면 enable.auto.commit=false로 두고 처리를 마친 다음 __commitSync()__를 부릅니다. 이 시뮬레이션의 컨슈머가 그렇게 합니다.",
        ],
        note: {
          kind: "limit",
          text: "Kafka 문서는 처리한 뒤 위치를 저장하기 전에 컨슈머가 죽으면 다음 프로세스가 이미 처리한 메시지를 다시 받는다고 설명합니다. 그렇다면 결제를 마치고 커밋하기 전에 컨슈머가 죽으면 어떻게 될까요?",
        },
      },
      {
        keyword: "session.timeout.ms",
        title: "커밋 전에 죽어 반복되는 결제",
        scene: SCENES.crash,
        body: [
          "c1이 두 건을 결제하고 commitSync() 전에 멈췄습니다. 죽은 컨슈머의 파티션은 **session.timeout.ms**(기본 45,000ms) 동안 하트비트가 없어야 다른 컨슈머로 넘어갑니다. 이 설정은 classic 그룹 프로토콜(4.1 기본값)에 쓰이고, consumer 프로토콜에서는 브로커의 group.consumer.session.timeout.ms(기본 45,000ms)가 정합니다.",
          "c2는 마지막 커밋 위치부터 읽어 o-1과 o-2를 다시 결제합니다. Kafka 4.1.1에서 두 건을 결제하고 커밋 전에 멈추게 하자, session.timeout.ms 6,000에서 6,998ms 뒤 다른 컨슈머가 같은 두 건을 다시 결제했습니다. 이 장면은 시간을 줄여 빨리 재생하고, 오른쪽 위의 시계가 시뮬레이션 시간입니다.",
        ],
        note: {
          kind: "limit",
          text: "컨슈머가 죽지 않아도 같은 배치를 다시 처리할 수 있습니다. 그렇다면 살아 있는 컨슈머의 배치 처리가 너무 오래 걸리면 어떻게 될까요?",
        },
      },
      {
        keyword: "max.poll.interval.ms",
        title: "배치가 늦어 되풀이되는 처리",
        scene: SCENES.overrun,
        body: [
          "이 장면은 max.poll.records 3, 결제 1건 1초, **max.poll.interval.ms** 2,500으로 둡니다. 컨슈머가 이 시간(기본 300,000ms) 안에 poll()을 다시 부르지 않으면 스스로 그룹을 떠나고, 다른 컨슈머가 그 파티션을 마지막 커밋 위치부터 다시 읽습니다.",
          "떠난 컨슈머는 이를 모른 채 배치를 끝까지 처리하고, 그 뒤 commitSync()가 __CommitFailedException__을 던집니다. 넘겨받은 컨슈머도 같은 배치에서 시간을 넘겨 두 컨슈머가 파티션을 주고받습니다.",
        ],
        note: {
          kind: "limit",
          text: "Kafka 4.1.1에서 같은 설정으로 돌리자 두 컨슈머가 약 19초 동안 o-1부터 o-3까지를 7번씩 결제했고, 커밋은 한 번도 성공하지 못했습니다. 이 시뮬레이션에서 o-4 이후는 처리되지 않습니다. 그렇다면 배치를 시간 안에 끝내려면 무엇을 바꿔야 할까요?",
        },
      },
      {
        keyword: "max.poll.records",
        title: "배치를 시간 안에 끝내기",
        scene: SCENES.longerInterval,
        body: [
          "한 번 받은 레코드는 max.poll.interval.ms 안에 끝내야 합니다. **max.poll.records**(기본 500)에 레코드 하나의 최악 처리 시간을 곱한 값이 max.poll.interval.ms보다 작아야 합니다. Kafka 문서는 poll 한 번이 돌려주는 레코드 수를 max.poll.records로 줄이라고 안내합니다.",
          "이 장면은 max.poll.interval.ms를 3,500으로 올립니다. 이 시뮬레이션에서 max.poll.records를 2로 내리거나 max.poll.interval.ms를 3,500으로 올리면 주문마다 한 번씩 결제하고 모두 커밋합니다.",
        ],
        note: {
          kind: "limit",
          text: "커밋 전에 죽는 컨슈머가 남긴 재전송은 막을 수 없습니다. 그렇다면 같은 요청이 다시 와도 돈이 한 번만 움직이게 만들면 어떨까요?",
        },
      },
      {
        keyword: "멱등 키",
        title: "결제를 멱등하게 만들기",
        scene: SCENES.idempotent,
        body: [
          "재전송은 막을 수 없으니 효과를 멱등하게 만듭니다. 주문 id에서 만든 **멱등 키**를 결제 API에 넘기면 같은 요청이 다시 와도 돈은 한 번만 움직입니다(멱등 키, [멱등 컨슈머](idempotent-consumer) 항목). 이 장면은 2장의 중단을 __Idempotency-Key__와 함께 돌립니다. c2의 재요청에는 첫 결과가 돌아옵니다.",
          "이 시뮬레이션에서 Idempotency-Key를 켜면 이중 결제는 0건이 되지만, 배치가 시간 안에 끝나지 않는 한 커밋은 여전히 실패하고 o-4 이후는 처리되지 않습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "enable.auto.commit",
        gloss:
          "The Kafka consumer setting that commits the position in the background whether processing has finished or not. It defaults to true.",
      },
      {
        term: "session.timeout.ms",
        gloss:
          "How long a dead consumer must go without heartbeats before its partition moves to another consumer. A classic group protocol setting, default 45,000 ms.",
      },
      {
        term: "max.poll.interval.ms",
        gloss:
          "How long a consumer may take before calling poll() again. Past it, the consumer leaves the group by itself. Default 300,000 ms.",
      },
      {
        term: "max.poll.records",
        gloss: "The most records one poll() returns. Default 500.",
      },
      {
        term: "Idempotency key",
        gloss:
          "A key that marks a request as the same request. When it comes again with the same key, the first result is returned and the effect isn't repeated.",
        slug: "idempotency-key",
      },
    ],
    chapters: [
      {
        keyword: "enable.auto.commit",
        title: "Charge, then commit",
        scene: SCENES.fits,
        body: [
          "Consumers c1 and c2 of group billing share one orders partition and call a payment API for each order. In this scene c1 owns the partition and charges 2 records at a time while c2 waits.",
          "**enable.auto.commit** defaults to true and commits the position in the background every auto.commit.interval.ms (default 5,000 ms), whether processing has finished or not. To commit after processing, set enable.auto.commit=false and call __commitSync()__ once processing is done. The consumers in this simulation do that.",
        ],
        note: {
          kind: "limit",
          text: "The Kafka docs explain that if a consumer dies after processing but before saving its position, the next process receives messages that were already processed. So what happens when a consumer dies after charging but before its commit?",
        },
      },
      {
        keyword: "session.timeout.ms",
        title: "A crash before commit charges again",
        scene: SCENES.crash,
        body: [
          "c1 charged two orders and stopped before commitSync(). A dead consumer's partition moves to another consumer only after **session.timeout.ms** (default 45,000 ms) without heartbeats. That setting is used by the classic group protocol (the 4.1 default); with the consumer protocol the broker's group.consumer.session.timeout.ms (default 45,000 ms) decides.",
          "c2 reads from the last committed offset and charges o-1 and o-2 again. On Kafka 4.1.1, a consumer that charged two orders and stopped before its commit had its partition taken over 6,998 ms later with session.timeout.ms 6,000, and the same two were charged again. This scene plays faster; the clock in the top corner is simulation time.",
        ],
        note: {
          kind: "limit",
          text: "A consumer doesn't have to die for a batch to be processed again. So what happens when a live consumer takes too long over its batch?",
        },
      },
      {
        keyword: "max.poll.interval.ms",
        title: "A slow batch repeats",
        scene: SCENES.overrun,
        body: [
          "This scene uses max.poll.records 3, 1 s per charge and **max.poll.interval.ms** 2,500. A consumer that doesn't call poll() again within this time (default 300,000 ms) leaves the group by itself, and another consumer reads the partition again from the last committed offset.",
          "The consumer that left doesn't know: it finishes the batch, and then commitSync() throws __CommitFailedException__. The consumer that took over runs out of time on the same batch, and the two hand the partition back and forth.",
        ],
        note: {
          kind: "limit",
          text: "On Kafka 4.1.1 with the same settings, the two consumers charged o-1 to o-3 seven times each in about 19 s, and no commit ever succeeded. In this simulation o-4 onward is never processed. So what has to change for a batch to finish in time?",
        },
      },
      {
        keyword: "max.poll.records",
        title: "Finish the batch in time",
        scene: SCENES.longerInterval,
        body: [
          "Records from one poll must be done within max.poll.interval.ms. **max.poll.records** (default 500) times the worst processing time of one record has to stay below max.poll.interval.ms. The Kafka docs suggest lowering the number of records one poll returns with max.poll.records.",
          "This scene raises max.poll.interval.ms to 3,500. In this simulation, lowering max.poll.records to 2 or raising max.poll.interval.ms to 3,500 charges each order once and commits them all.",
        ],
        note: {
          kind: "limit",
          text: "Redelivery after a consumer dies before its commit can't be prevented. So what if money moved only once even when the same request comes again?",
        },
      },
      {
        keyword: "Idempotency key",
        title: "Make the charge idempotent",
        scene: SCENES.idempotent,
        body: [
          "Since redelivery can't be prevented, make the effect idempotent. Passing an **idempotency key** built from the order id to the payment API moves money only once, even when the same request comes again (see the idempotency key and [idempotent consumer](idempotent-consumer) entries). This scene runs chapter 2's crash with an __Idempotency-Key__. c2's repeats get the first result back.",
          "In this simulation the Idempotency-Key brings duplicate charges to 0, but unless a batch finishes in time, commits still fail and o-4 onward is never processed.",
        ],
      },
    ],
  },
};
