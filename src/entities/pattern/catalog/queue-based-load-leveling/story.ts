import {
  BASE_PARAMS,
  BURST,
  replay,
  SUSTAINED,
  type LoadLevelingSimulation,
  type SimulationParams,
} from "@/entities/pattern/catalog/queue-based-load-leveling/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/queue-based-load-leveling.tsv (guide.ts와 같은 주장만 씁니다)

export type Outcome = "failed" | "wait" | "backlog" | "nack" | "scaled";

/** One fixed run the chapter loops: `runMs` of simulated time at real speed. */
export interface LevelingScene {
  readonly params: SimulationParams;
  readonly runMs: number;
  /** Top of the chart: queue length, or failures per second for "direct". */
  readonly chartMax: number;
  /** Which numbers the run ends on. */
  readonly outcome: Outcome;
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: LevelingScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const run = (
  params: Partial<SimulationParams>,
  chartMax: number,
  outcome: Outcome,
): LevelingScene => ({ params: { ...BASE_PARAMS, ...params }, runMs: 9000, chartMax, outcome });

export const SCENES = {
  direct: run({ mode: "direct", load: BURST }, 50, "failed"),
  queue: run({ mode: "queue", load: BURST }, 100, "wait"),
  sustained: run({ mode: "queue", load: SUSTAINED }, 200, "backlog"),
  bounded: run({ mode: "queue", load: SUSTAINED, maxLength: 40 }, 50, "nack"),
  scaled: run(
    {
      mode: "queue",
      load: SUSTAINED,
      scaling: { targetBacklog: 10, maxConsumers: 4, evaluateEveryMs: 1000, startupMs: 1000 },
    },
    100,
    "scaled",
  ),
} as const satisfies Record<string, LevelingScene>;

/** Replays `scene` from the start up to `ms` of run time. */
export function replayScene(scene: LevelingScene, ms: number): LoadLevelingSimulation {
  return replay(scene.params, Math.min(ms, scene.runMs));
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "부하 평준화",
        gloss:
          "몰려오는 요청을 큐에 받아 두고 서비스가 일정한 속도로 꺼내, 서비스가 받는 부하를 고르게 만드는 일입니다.",
      },
      {
        term: "큐 적체",
        gloss: "꺼내는 속도보다 넣는 속도가 빨라 큐에 메시지가 쌓인 상태입니다.",
        slug: "queue-backlog",
      },
      {
        term: "큐 길이 상한",
        gloss:
          "큐가 담을 메시지 수의 상한입니다. RabbitMQ에서는 x-max-length로 정하고, 넘치면 x-overflow가 정한 대로 처리합니다.",
      },
      {
        term: "배압",
        gloss: "받는 쪽이 감당할 만큼만 보내도록 보내는 쪽의 속도를 늦춥니다.",
        slug: "backpressure",
      },
      {
        term: "적정 적체량",
        gloss:
          "소비자 하나가 허용 지연 안에 처리할 수 있는 메시지 수입니다. 허용 지연을 메시지 하나의 처리 시간으로 나눕니다.",
      },
      {
        term: "부하 차단",
        gloss: "처리 한도를 넘는 요청을 일찍 거절해 받은 요청의 응답 시간을 지킵니다.",
        slug: "load-shedding",
      },
    ],
    chapters: [
      {
        keyword: "동기 호출",
        title: "서비스를 바로 호출하기",
        scene: SCENES.direct,
        body: [
          "태스크가 서비스를 바로 호출합니다. 서비스는 소비자 2개로 요청 하나를 50ms에 처리해 초당 40건을 감당합니다. 평소 요청은 초당 20건이고, 2초부터 4초까지 초당 80건이 몰립니다.",
          "Azure Architecture Center는 여러 태스크가 한 서비스를 함께 쓰면 요청량을 예측하기 어렵고, 몰린 요청이 서비스를 과부하시켜 시간 초과나 실패를 낸다고 설명합니다. 이 시뮬레이션에서 몰린 2초 동안 80건이 실패합니다.",
        ],
        note: {
          kind: "limit",
          text: "이 구조에서는 서비스 용량을 평균이 아니라 최대 부하에 맞춰야 실패가 없습니다. 그렇다면 요청을 큐에 받아 두고, 서비스는 자기 속도로 꺼내면 어떨까요?",
        },
      },
      {
        keyword: "부하 평준화",
        title: "큐에 받아 두고 자기 속도로 꺼내기",
        scene: SCENES.queue,
        body: [
          "태스크와 서비스 사이에 큐를 둡니다. 태스크는 메시지를 큐에 넣고, 서비스는 큐에서 꺼내 처리합니다. 큐가 몰림을 받아 주므로 서비스는 평균 부하에 맞춘 인스턴스로 충분하고, 서비스가 멈춘 동안에도 태스크는 메시지를 넣을 수 있습니다. 이것이 **부하 평준화**입니다.",
          "이 시뮬레이션에서 같은 몰림에 실패는 0건입니다. 큐는 4초에 80건까지 쌓였다가 8초에 비고, 가장 오래 기다린 메시지는 2초를 기다렸습니다.",
          "큐는 대부분 [최소 한 번 전달](delivery-semantics)하므로 소비자는 [멱등 소비자](idempotent-consumer)로 만듭니다. 처리할 수 없는 메시지는 큐를 막지 않도록 [데드 레터 큐](dead-letter-queue)로 보냅니다.",
        ],
        note: {
          kind: "cost",
          text: "호출자는 바로 답을 받지 못합니다. 큐는 한 방향 통신이라 응답이 필요하면 돌려줄 길을 따로 만들어야 하고, 낮은 지연의 동기 응답이 필요한 호출에는 맞지 않습니다. 그런데 몰림이 끝나지 않으면 큐는 어떻게 될까요?",
        },
      },
      {
        keyword: "큐 적체",
        title: "끝나지 않는 몰림에 쌓이기만 하는 큐",
        scene: SCENES.sustained,
        body: [
          "요청이 서비스 용량보다 계속 많으면 큐는 줄지 않습니다. Azure Architecture Center는 생산자의 평균 속도가 소비자보다 빠르면 큐가 계속 커지고 지연이 늘어난다고 말합니다. 이 장면은 요청이 초당 60건으로 이어집니다. 이 시뮬레이션에서 9초 뒤 **큐 적체**는 179건이고, 메시지의 대기 시간은 3초까지 늘어나며 계속 늘어납니다.",
          "큐도 자원의 한도가 있습니다. Slack의 Redis 작업 큐는 데이터베이스가 느려진 사이 적체로 최대 메모리에 닿았습니다. 메모리가 없어 새 작업을 넣지 못했고, 작업을 꺼낼 때도 메모리가 조금 필요해 데이터베이스 문제가 풀린 뒤에도 큐가 멈춰 있었습니다.",
        ],
        note: {
          kind: "limit",
          text: "상한 없는 큐는 과부하를 큐로 옮길 뿐입니다. 그렇다면 큐에 상한을 두고, 가득 차면 생산자에게 알리면 어떨까요?",
        },
      },
      {
        keyword: "큐 길이 상한",
        title: "가득 찬 큐에서 생산자에게 거절 돌려주기",
        scene: SCENES.bounded,
        body: [
          "RabbitMQ는 큐에 x-max-length로 **큐 길이 상한**을 둡니다. 기본 동작(drop-head)은 가장 오래된 메시지를 버리거나 데드 레터로 보냅니다. x-overflow를 reject-publish로 두면 새로 들어온 메시지를 버리고, 퍼블리셔 확인을 켠 생산자에게 basic.nack을 보냅니다. 한도가 생산자에게 돌아가는 **배압**입니다.",
          "RabbitMQ 4.1.8에서 기록한 실행에서 큐 인자로 x-max-length 40과 reject-publish를 둔 클래식 큐에 소비자 없이 퍼블리셔 확인으로 45건을 보냈습니다. 40건은 ack, 나머지 5건은 nack을 받았고 큐에는 40건이 남았습니다. 이 장면은 같은 설정입니다. 이 시뮬레이션에서 큐는 40건에서 멈추고, 9초 동안 140건이 nack을 받으며, 가장 오래 기다린 메시지도 1초를 넘지 않습니다.",
        ],
        note: {
          kind: "limit",
          text: "nack을 받은 생산자는 다시 보내거나, 기다리거나, 버려야 합니다. 생산자가 기다릴 수 없으면 입구에서 **부하 차단**으로 거절합니다. 서비스 용량은 그대로입니다. 그렇다면 적체가 쌓일 때 소비자를 늘리면 어떨까요?",
        },
      },
      {
        keyword: "적정 적체량",
        title: "적체에 맞춰 소비자 늘리기",
        scene: SCENES.scaled,
        body: [
          "AWS는 SQS 큐로 Auto Scaling 그룹을 늘릴 때 큐 길이만 보지 말고 인스턴스당 적체를 보라고 권합니다. 목표는 **적정 적체량**, 곧 허용 지연을 메시지 하나의 처리 시간으로 나눈 값입니다. AWS 예시에서 허용 지연 10초, 처리 시간 0.1초면 목표는 100건이고, 인스턴스 10대에 1,500건이 쌓이면 5대를 더합니다.",
          "이 장면의 목표는 500ms / 50ms = 10건이고, 1초마다 계산해 1초 뒤에 소비자가 늘며, 최대 4개입니다. 이 시뮬레이션에서 소비자는 4개가 되고 큐는 6초 안에 비웁니다.",
        ],
        note: {
          kind: "cost",
          text: "소비자가 늘면 그 뒤의 저장소가 받는 부하도 늡니다. 이 시뮬레이션에서 저장소가 받는 요청은 초당 40건에서 최대 80건이 됩니다. Azure Architecture Center는 소비자 전체의 하위 호출 속도에 상한 없이 자동 확장하면 과부하가 하위 의존성으로 옮겨 갈 뿐이라고 경고합니다. 소비자 수의 최댓값이 그 상한입니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Load leveling",
        gloss:
          "Taking bursts of requests into a queue that the service drains at a steady rate, so the load the service sees stays even.",
      },
      {
        term: "Queue backlog",
        gloss: "Messages piled up in a queue because they arrive faster than they are taken out.",
        slug: "queue-backlog",
      },
      {
        term: "Max queue length",
        gloss:
          "An upper limit on the messages a queue holds. RabbitMQ sets it with x-max-length and handles overflow as x-overflow says.",
      },
      {
        term: "Backpressure",
        gloss: "Slowing the sender down so the receiver gets only as much as it can handle.",
        slug: "backpressure",
      },
      {
        term: "Acceptable backlog per instance",
        gloss:
          "The messages one consumer can work through within the acceptable latency: the acceptable latency divided by the time per message.",
      },
      {
        term: "Load shedding",
        gloss:
          "Rejecting requests past capacity early so that accepted requests keep their latency.",
        slug: "load-shedding",
      },
    ],
    chapters: [
      {
        keyword: "Synchronous call",
        title: "Call the service directly",
        scene: SCENES.direct,
        body: [
          "Tasks call the service directly. The service has 2 consumers that take 50 ms per request, 40 requests/s in all. Load is normally 20/s, with a burst of 80/s from 2 s to 4 s.",
          "The Azure Architecture Center explains that when many tasks share one service, the volume of requests is hard to predict, and demand peaks can overload the service so that requests time out or fail. In this simulation 80 requests fail during the 2 s burst.",
        ],
        note: {
          kind: "limit",
          text: "Here the service has to be sized for the peak, not the average, to avoid failures. So what if the requests went into a queue and the service took them out at its own pace?",
        },
      },
      {
        keyword: "Load leveling",
        title: "Queue requests and drain them at the service's pace",
        scene: SCENES.queue,
        body: [
          "A queue sits between the tasks and the service. Tasks post messages to the queue, and the service retrieves and processes them. The queue absorbs the burst, so the service needs only enough instances for the average load, and tasks can keep posting while the service is down. This is **load leveling**.",
          "In this simulation the same burst causes no failures. The queue reaches 80 messages at 4 s and is empty by 8 s, and the longest any message waited is 2 s.",
          "Most queues deliver at least once, so consumers should be [idempotent consumers](idempotent-consumer). Messages that can't be processed go to a [dead-letter queue](dead-letter-queue) so they don't block the queue.",
        ],
        note: {
          kind: "cost",
          text: "The caller gets no answer right away. A queue is one-way, so a reply needs its own path back, and calls that need a low-latency synchronous response are a poor fit. And what happens to the queue if the burst never ends?",
        },
      },
      {
        keyword: "Queue backlog",
        title: "A queue that only grows under sustained overload",
        scene: SCENES.sustained,
        body: [
          "If requests keep exceeding the service's capacity, the queue never shrinks. The Azure Architecture Center says that if the average producer rate exceeds the consumer rate, the queue continues to grow and latency increases. Load in this scene stays at 60/s. In this simulation the **queue backlog** is 179 messages after 9 s, and the wait has reached 3 s and keeps rising.",
          "A queue has resource limits too. Slack's Redis job queue hit its maximum memory with a backlog built up while the database was slow. With no free memory, no new jobs could be enqueued, and since dequeuing also needs a little memory, the queue stayed stuck even after the database recovered.",
        ],
        note: {
          kind: "limit",
          text: "An unbounded queue only moves the overload into the queue. So what if the queue had a limit, and told the producer once it was full?",
        },
      },
      {
        keyword: "Max queue length",
        title: "Return a rejection to the producer from a full queue",
        scene: SCENES.bounded,
        body: [
          "RabbitMQ sets a **max queue length** with x-max-length. The default behaviour (drop-head) drops or dead-letters the oldest messages. With x-overflow set to reject-publish, the newest messages are discarded instead, and a producer using publisher confirms gets a basic.nack. The limit reaches the producer: this is **backpressure**.",
          "In a run recorded on RabbitMQ 4.1.8, 45 messages were published with publisher confirms to a classic queue declared with x-max-length 40 and reject-publish as queue arguments, with no consumer. 40 got an ack, the other 5 a nack, and the queue held 40. This scene uses the same setting. In this simulation the queue stops at 40, 140 messages get a nack in 9 s, and no message waits more than 1 s.",
        ],
        note: {
          kind: "limit",
          text: "A producer that gets a nack must resend, wait or give up. If it can't wait, the entrance rejects with **load shedding**. The service's capacity hasn't changed. So what if consumers were added as the backlog builds up?",
        },
      },
      {
        keyword: "Acceptable backlog per instance",
        title: "Add consumers to match the backlog",
        scene: SCENES.scaled,
        body: [
          "When scaling an Auto Scaling group on an SQS queue, AWS advises tracking backlog per instance rather than queue length alone. The target is the **acceptable backlog per instance**: the acceptable latency divided by the time to process a message. In AWS's example, 10 s of acceptable latency at 0.1 s per message gives a target of 100, and 1,500 messages over 10 instances add 5 instances.",
          "In this scene the target is 500 ms / 50 ms = 10, checked every second, with new consumers ready 1 s later and at most 4. In this simulation the pool grows to 4 consumers and the queue is empty within 6 s.",
        ],
        note: {
          kind: "cost",
          text: "More consumers put more load on the store behind them. In this simulation the store goes from 40 requests/s to as many as 80/s. The Azure Architecture Center warns that autoscaling without bounding the consumers' aggregate downstream rate only moves the overload to downstream dependencies. The maximum number of consumers is that bound.",
        },
      },
    ],
  },
};
