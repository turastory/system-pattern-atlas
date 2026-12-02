import {
  DEFAULT_PARAMS,
  type SimulationParams,
} from "@/entities/pattern/catalog/dead-letter-queue/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/dead-letter-queue.tsv (guide.ts와 같은 주장만 씁니다)

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: SimulationParams;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const SCENES = {
  noDlq: { ...DEFAULT_PARAMS, redrivePolicy: false, moveTask: false },
  parked: { ...DEFAULT_PARAMS, moveTask: false },
  redriven: { ...DEFAULT_PARAMS, moveTask: true },
  lowCount: { ...DEFAULT_PARAMS, maxReceiveCount: 2, failure: "transient", moveTask: false },
  enoughCount: { ...DEFAULT_PARAMS, maxReceiveCount: 3, failure: "transient", moveTask: false },
} as const satisfies Record<string, SimulationParams>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "메시지 그룹",
        gloss:
          "SQS FIFO 큐가 순서를 지키는 단위입니다. 실패한 메시지가 남아 있으면 같은 그룹의 다음 메시지가 나오지 않습니다.",
      },
      {
        term: "독 메시지",
        gloss: "형식이 깨진 본문처럼 몇 번을 다시 받아도 처리에 실패하는 메시지입니다.",
        slug: "poison-message",
      },
      {
        term: "DLQ",
        gloss:
          "dead-letter queue. 처리에 계속 실패한 메시지를 원본 큐에서 옮겨 따로 모아 두는 큐입니다.",
      },
      {
        term: "redrive",
        gloss: "원인을 고친 뒤 DLQ의 메시지를 원본 큐로 되돌려 다시 처리하게 합니다.",
      },
      {
        term: "멱등 컨슈머",
        gloss: "같은 메시지를 여러 번 받아도 한 번 처리한 것과 결과가 같은 컨슈머입니다.",
        slug: "idempotent-consumer",
      },
      {
        term: "일시적 실패",
        gloss: "다시 받으면 성공할 수 있는 실패입니다.",
      },
      {
        term: "maxReceiveCount",
        gloss:
          "SQS redrive policy의 수신 횟수 기준입니다. 이 횟수를 넘겨 받은 메시지는 DLQ로 옮겨집니다.",
      },
    ],
    chapters: [
      {
        keyword: "메시지 그룹",
        title: "실패한 메시지에 막히는 그룹",
        scene: SCENES.noDlq,
        body: [
          "컨슈머는 SQS FIFO 큐에서 같은 **메시지 그룹**의 m-1부터 m-6까지를 차례로 받습니다. m-3는 받을 때마다 처리에 실패합니다.",
          "FIFO 큐는 순서를 지키려고, 실패한 메시지를 지우거나 만료될 때까지 그 메시지 그룹을 막습니다. 실패한 메시지는 __VisibilityTimeout__ 동안 숨었다가 다시 보이고, 그동안 같은 그룹의 다음 메시지는 나오지 않습니다.",
          "이 장면은 18단계에 고친 핸들러를 배포합니다. 이 시뮬레이션에서 m-4는 19단계에 처리됩니다.",
        ],
        note: {
          kind: "limit",
          text: "형식이 깨진 본문이나 코드가 모르는 값은 몇 번을 다시 받아도 실패합니다. 이런 메시지를 **독 메시지**라 합니다. 고칠 때까지 뒤 메시지가 모두 기다립니다. 그렇다면 여러 번 실패한 메시지를 큐에서 빼 따로 두면 어떨까요?",
        },
      },
      {
        keyword: "DLQ",
        title: "maxReceiveCount를 넘긴 메시지를 DLQ로 옮기기",
        scene: SCENES.parked,
        body: [
          "원본 큐에 __redrive policy__를 두면, SQS는 **maxReceiveCount**(1~1,000)를 넘겨 받은 메시지를 **DLQ**(dead-letter queue)로 옮깁니다. AWS 문서는 DLQ에 격리한 메시지와 로그의 예외를 보고 처리가 실패한 이유를 찾으라고 합니다.",
          "이 시뮬레이션에서 maxReceiveCount가 3이면 m-3는 세 번 받은 뒤 DLQ로 옮겨지고, m-4는 12단계에 처리됩니다. 알람은 DLQ의 __ApproximateNumberOfMessagesVisible__이 0보다 크면 울립니다.",
        ],
        note: {
          kind: "limit",
          text: "m-3는 DLQ에 남습니다. 원인을 고친 뒤 다시 처리해야 합니다. DLQ에 남은 메시지는 어떻게 다시 처리할까요?",
        },
      },
      {
        keyword: "redrive",
        title: "고친 뒤 원본 큐로 되돌리기",
        scene: SCENES.redriven,
        body: [
          "이 장면은 18단계에 고친 핸들러를 배포하고, __StartMessageMoveTask__로 DLQ의 메시지를 원본 큐로 되돌립니다. 이렇게 되돌리는 것을 **redrive**라 합니다. StartMessageMoveTask는 기본으로 원래 큐로 오래된 메시지부터 옮기고, 그 사이 들어온 새 메시지와 섞입니다. 옮긴 메시지는 새 메시지 id를 받으며, 옮기는 중에 거르거나 고칠 수 없습니다.",
          "이 시뮬레이션에서 m-3는 원본 큐 맨 뒤에 붙어, m-1, m-2, m-4, m-5, m-6, m-3 순서로 처리됩니다.",
          "콘솔의 최대 속도는 초당 500개이고, AWS는 작은 값에서 시작하라고 합니다. 이미 처리된 메시지가 섞일 수 있으니 받는 쪽은 **멱등 컨슈머**로 만듭니다.",
        ],
        note: {
          kind: "cost",
          text: "처리 순서가 바뀝니다. AWS 문서는 메시지나 작업의 정확한 순서를 깨고 싶지 않으면 FIFO 큐에 DLQ를 쓰지 말라고 합니다. 그런데 DLQ로 옮기는 기준을 너무 낮게 잡으면 어떻게 될까요?",
        },
      },
      {
        keyword: "일시적 실패",
        title: "maxReceiveCount가 낮아 DLQ로 가는 메시지",
        scene: SCENES.lowCount,
        body: [
          "이 장면의 m-3는 **일시적 실패**를 겪는 메시지로, 두 번 실패하고 세 번째 수신에 성공합니다. 이 시뮬레이션에서 maxReceiveCount가 2면 m-3는 세 번째 수신 때 DLQ로 옮겨집니다.",
          "AWS 문서는 maxReceiveCount를 1로 두면 한 번만 실패해도 DLQ로 옮겨진다고 경고합니다.",
        ],
        note: {
          kind: "limit",
          text: "다시 받았으면 성공했을 메시지가 DLQ에 남습니다. 그렇다면 기준을 얼마나 높게 잡아야 할까요?",
        },
      },
      {
        keyword: "maxReceiveCount",
        title: "재시도할 만큼 높게 잡기",
        scene: SCENES.enoughCount,
        body: [
          "AWS 문서는 재시도할 만큼 maxReceiveCount를 높게 잡으라고 합니다. 이 시뮬레이션에서 maxReceiveCount가 3이면 m-3는 세 번째 수신에 성공하고, 여섯 메시지가 순서대로 처리됩니다.",
        ],
        note: {
          kind: "cost",
          text: "기준을 높이면 항상 실패하는 메시지가 그룹을 더 오래 막습니다. 이 시뮬레이션에서 m-3가 항상 실패하면 m-4는 maxReceiveCount가 3일 때 12단계, 4일 때 15단계에 처리됩니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Message group",
        gloss:
          "The unit in which an SQS FIFO queue keeps order. While a failed message remains, the next message of its group doesn't come out.",
      },
      {
        term: "Poison message",
        gloss:
          "A message, such as one with a malformed body, that fails however often it is received.",
        slug: "poison-message",
      },
      {
        term: "DLQ",
        gloss:
          "Dead-letter queue. A queue that collects messages moved out of the source queue after failing again and again.",
      },
      {
        term: "Redrive",
        gloss:
          "Sends the DLQ's messages back to the source queue to be processed again after the fix.",
      },
      {
        term: "Idempotent consumer",
        gloss: "A consumer whose result is the same however many times a message arrives.",
        slug: "idempotent-consumer",
      },
      {
        term: "Transient failure",
        gloss: "A failure that can succeed when the message is received again.",
      },
      {
        term: "maxReceiveCount",
        gloss:
          "The receive threshold of an SQS redrive policy. A message received more times than this moves to the DLQ.",
      },
    ],
    chapters: [
      {
        keyword: "Message group",
        title: "A failed message blocks its group",
        scene: SCENES.noDlq,
        body: [
          "The consumer receives m-1 to m-6 of one **message group** in turn from an SQS FIFO queue. m-3 fails every time it is handled.",
          "To keep order, a FIFO queue blocks the message group until the failed message is deleted or expires. A failed message stays hidden for the __VisibilityTimeout__ and then shows again, and meanwhile no later message of its group comes out.",
          "This scene deploys a fixed handler at step 18. In this simulation m-4 is processed at step 19.",
        ],
        note: {
          kind: "limit",
          text: "A malformed body or a value the code doesn't know fails however often it is received. Such a message is a **poison message**. Every message behind it waits until the fix. So what if a message that failed several times were taken out of the queue and set aside?",
        },
      },
      {
        keyword: "DLQ",
        title: "Past maxReceiveCount, to the DLQ",
        scene: SCENES.parked,
        body: [
          "With a __redrive policy__ on the source queue, SQS moves a message received more than **maxReceiveCount** (1 to 1,000) times to the **DLQ** (dead-letter queue). The AWS docs suggest isolating such messages in a DLQ and checking logs for the exceptions to find out why processing failed.",
          "In this simulation, with maxReceiveCount 3, m-3 moves to the DLQ after three receives and m-4 is processed at step 12. The alarm fires when the DLQ's __ApproximateNumberOfMessagesVisible__ is above 0.",
        ],
        note: {
          kind: "limit",
          text: "m-3 stays in the DLQ. It has to be processed again once the cause is fixed. How do the messages left in the DLQ get processed again?",
        },
      },
      {
        keyword: "Redrive",
        title: "Send it back after the fix",
        scene: SCENES.redriven,
        body: [
          "This scene deploys a fixed handler at step 18 and sends the DLQ's messages back to the source queue with __StartMessageMoveTask__. Sending them back is a **redrive**. By default StartMessageMoveTask moves messages back to the source queue oldest first, and they interleave with new messages arriving meanwhile. Redriven messages get a new message ID, and they can't be filtered or modified on the way.",
          "In this simulation m-3 joins the back of the source queue, and the messages are processed as m-1, m-2, m-4, m-5, m-6, m-3.",
          "The console's custom max velocity is at most 500 messages per second, and AWS recommends starting small. Some may already have been applied, so the receiver should be an **idempotent consumer**.",
        ],
        note: {
          kind: "cost",
          text: "The processing order changes. The AWS docs say not to use a dead-letter queue with a FIFO queue if you don't want to break the exact order of messages or operations. And what if the threshold for moving to the DLQ is set too low?",
        },
      },
      {
        keyword: "Transient failure",
        title: "Transient failures and a low maxReceiveCount",
        scene: SCENES.lowCount,
        body: [
          "In this scene m-3 has a **transient failure**: it fails twice and succeeds on the third receive. In this simulation, with maxReceiveCount 2, m-3 moves to the DLQ on its third receive.",
          "The AWS docs warn that a maxReceiveCount of 1 moves a message after one failure.",
        ],
        note: {
          kind: "limit",
          text: "A message that would have succeeded on the next receive is left in the DLQ. So how high should the threshold be?",
        },
      },
      {
        keyword: "maxReceiveCount",
        title: "High enough to retry",
        scene: SCENES.enoughCount,
        body: [
          "The AWS docs say to set maxReceiveCount high enough to allow for sufficient retries. In this simulation, with maxReceiveCount 3, m-3 succeeds on its third receive and all six messages are processed in order.",
        ],
        note: {
          kind: "cost",
          text: "A higher threshold lets a message that always fails block its group longer. In this simulation, when m-3 always fails, m-4 is processed at step 12 with maxReceiveCount 3 and at step 15 with 4.",
        },
      },
    ],
  },
};
