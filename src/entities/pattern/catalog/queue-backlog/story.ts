import {
  BURST_PARAMS,
  type SimulationParams,
} from "@/entities/pattern/catalog/queue-backlog/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/queue-backlog.tsv (guide.ts와 같은 주장만 씁니다)
// 기록한 실행: research/verify/queue-backlog/run.sh (rabbitmq:4.1, 4.1.8)

/**
 * One fixed run. `little` scenes show the three numbers of Little's law over random arrivals;
 * `backlog` scenes show a burst and how the queue drains after it.
 */
export interface BacklogScene {
  readonly kind: "little" | "backlog";
  readonly params: SimulationParams;
  /** How long the run plays before its last frame holds. */
  readonly runMs: number;
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: BacklogScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const LITTLE_MS = 6000;
const BACKLOG_MS = 8000;

const little = (arrivalPerSecond: number, seed: number): BacklogScene => ({
  kind: "little",
  params: {
    arrivalPerSecond,
    serviceMs: 10,
    consumers: 1,
    order: "fifo",
    random: true,
    seed,
    horizonMs: LITTLE_MS,
  },
  runMs: LITTLE_MS,
});

const backlog = (change: Partial<SimulationParams>): BacklogScene => ({
  kind: "backlog",
  params: { ...BURST_PARAMS, ...change },
  runMs: BACKLOG_MS,
});

export const SCENES = {
  little: little(50, 2),
  busy: little(90, 1),
  drain: backlog({ deadlineMs: undefined }),
  late: backlog({}),
  ttl: backlog({ ttlMs: 900 }),
  lifo: backlog({ ttlMs: 900, order: "lifo" }),
  scaleOut: backlog({ scaleOut: { atMs: 3000, consumers: 2 } }),
} as const satisfies Record<string, BacklogScene>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "리틀의 법칙",
        gloss: "시스템 안 평균 메시지 수(L)는 평균 도착률(λ)과 평균 체류 시간(W)의 곱입니다.",
        slug: "littles-law",
      },
      {
        term: "이용률",
        gloss:
          "처리율 중 도착률이 차지하는 비율(ρ = λ / μ)입니다. 1에 가까울수록 대기가 급격히 늘어납니다.",
      },
      {
        term: "남는 처리 여력",
        gloss: "처리율에서 도착률을 뺀 값입니다. 적체는 이 속도로만 줄어듭니다.",
      },
      {
        term: "늦은 처리",
        gloss:
          "호출자가 결과를 기다리는 시간을 넘겨 끝낸 처리입니다. 결과를 쓸 곳이 없어 낭비입니다.",
      },
      {
        term: "메시지 TTL",
        gloss:
          "메시지가 큐에 머물 수 있는 시간의 상한입니다. 넘긴 메시지는 처리하지 않고 버리거나 데드 레터로 보냅니다.",
      },
      {
        term: "LIFO",
        gloss: "가장 최근에 들어온 메시지부터 처리하는 순서입니다.",
      },
      {
        term: "소비자 확장",
        gloss: "소비자 수를 늘려 처리율을 올리고, 남는 처리 여력을 키웁니다.",
      },
    ],
    chapters: [
      {
        keyword: "리틀의 법칙",
        title: "큐 길이로 대기 시간 읽기",
        scene: SCENES.little,
        body: [
          "**리틀의 법칙**은 시스템 안 평균 메시지 수 L이 평균 도착률 λ와 평균 체류 시간 W의 곱이라는 관계입니다(L = λW). AWS Builders' Library의 예에서 초당 100건을 평균 100ms에 처리하는 서버는 평균 10개 스레드를 씁니다. 지연이 10초로 뛰면 같은 도착률에 스레드 1,000개가 필요합니다.",
          "이 장면은 소비자 하나가 메시지 하나를 평균 10ms에 처리하고(처리율 100/s), 메시지가 평균 50/s로 무작위로 들어옵니다. 이 시뮬레이션의 6초 동안 L은 약 1.0이고, λ(52/s)와 W(18ms)의 곱도 약 0.9입니다.",
        ],
        note: {
          kind: "limit",
          text: "법칙은 L, λ, W의 관계만 말하고, W가 어떻게 정해지는지는 말하지 않습니다. 그렇다면 처리율은 그대로 두고 도착률만 처리율에 가깝게 올리면 W는 어떻게 될까요?",
        },
      },
      {
        keyword: "이용률",
        title: "처리율에 가까워질수록 길어지는 대기",
        scene: SCENES.busy,
        body: [
          "도착률을 처리율로 나눈 값이 **이용률** ρ입니다. Marc Brooker는 M/M/1 큐에서 평균 메시지 수가 ρ / (1 - ρ)라서, ρ가 0.5면 1이지만 0.99면 99가 된다고 설명합니다. ρ가 1에 가까울수록 새 메시지가 바쁜 소비자를 만날 확률이 높아지기 때문입니다.",
          "이 장면은 도착률만 90/s로 올립니다. 이 시뮬레이션에서 L은 약 7.3, W는 약 77ms로, 도착률은 2배가 안 되게 늘었는데 대기는 4배 넘게 늘었습니다. 무작위로 몰린 순간에는 큐가 21건까지 쌓입니다. 공식으로는 ρ = 0.9에서 평균 9개인데, 6초짜리 실행은 무작위 도착에 따라 L이 크게 달라지고 이 장면은 그중 한 실행입니다.",
        ],
        note: {
          kind: "limit",
          text: "ρ가 1보다 작으면 큐는 결국 비워집니다. 그런데 몰림이나 장애로 잠깐이라도 도착률이 처리율을 넘으면, 그동안 쌓인 메시지는 언제 다 처리될까요?",
        },
      },
      {
        keyword: "남는 처리 여력",
        title: "몰림이 끝난 뒤에도 남는 적체",
        scene: SCENES.drain,
        body: [
          "AWS Builders' Library는 큐 기반 시스템이 두 모드로 움직인다고 설명합니다. 적체가 없으면 지연이 낮습니다. 장애나 예상 밖의 부하로 도착률이 처리율을 넘으면 지연이 계속 늘고, 적체를 다 처리해 빠른 모드로 돌아오기까지 오래 걸립니다.",
          "적체는 **남는 처리 여력**, 곧 처리율에서 도착률을 뺀 속도로만 줄어듭니다. 이 장면은 평소 80/s에 1초부터 2초까지 300/s가 몰립니다. 이 시뮬레이션에서 1초 몰림으로 약 200건이 쌓이고, 남는 여력은 20/s라 몰림이 끝나고 10초 뒤에야 큐가 빕니다. 평소 도착률이 50/s면 남는 여력이 50/s라 4초가 걸립니다.",
          "RabbitMQ 4.1.8에서 기록한 실행에서 소비자가 초당 약 99건을 처리하는 큐에 같은 몰림을 넣었습니다. 평소 80/s일 때 적체는 199건까지 쌓였고 몰림이 끝나고 10.5초 뒤에 비었습니다(199 / (99 - 80) = 10.5초). 평소 50/s일 때는 4.1초였습니다. 같은 실행에서 시간 평균 메시지 수 L은 82.1, λW는 85.1이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "AWS는 1시간 장애를 회복하려면 장애 뒤 1시간 동안 평소의 2배 처리율이 필요하다고 계산합니다. 그런데 적체 속 메시지는 몇 초씩 기다린 것들입니다. 그 메시지를 보낸 쪽은 아직 결과를 기다리고 있을까요?",
        },
      },
      {
        keyword: "늦은 처리",
        title: "기다리는 동안 쓸모를 잃은 메시지",
        scene: SCENES.late,
        body: [
          "AWS Builders' Library는 적체가 쌓이면 일이 결과를 쓸 수 없을 만큼 늦게 끝날 수 있다고 말합니다. Facebook은 큐가 길 때 맨 앞 요청은 너무 오래 기다려 사용자가 이미 그 동작을 포기했을 수 있고, 그 요청을 먼저 처리하면 방금 들어온 요청보다 사용자에게 도움이 될 가능성이 낮은 일에 자원을 쓴다고 설명합니다.",
          "이 장면은 호출자가 1초까지 결과를 기다린다고 둡니다. 빨간 칸은 이미 1초를 넘게 기다린 메시지입니다. 이 시뮬레이션에서 2.5초부터 8.1초까지 끝낸 메시지는 모두 **늦은 처리**이고, 모두 559건입니다. 소비자는 쉬지 않고 일하지만 그동안 쓸모 있는 결과는 하나도 내지 못합니다.",
          "호출자가 포기한 요청을 재시도까지 하면 도착률이 더 오릅니다. 계기가 끝나도 이런 되먹임으로 과부하가 이어지는 경우는 [준안정 장애](metastable-failure)가 다룹니다.",
        ],
        note: {
          kind: "limit",
          text: "FIFO 큐에서는 가장 오래된, 곧 가장 쓸모없는 메시지가 먼저 처리됩니다. 그렇다면 정한 시간을 넘긴 메시지는 처리하지 않고 버리면 어떨까요?",
        },
      },
      {
        keyword: "메시지 TTL",
        title: "기한 지난 메시지 버리기",
        scene: SCENES.ttl,
        body: [
          "RabbitMQ는 큐 인자 __x-message-ttl__로 **메시지 TTL**을 정합니다. 만료된 메시지는 소비자에게 전달하지 않고, 데드 레터 교환기를 정해 두면 그곳으로 보냅니다. 클래식 큐는 만료된 메시지가 큐의 맨 앞에 왔을 때나, 큐에 영향을 주는 정책 변경을 알림받았을 때 데드 레터로 보냅니다. AWS Builders' Library는 주기적으로 전체를 다시 맞추는 시스템처럼 아주 오래된 메시지를 버려도 되는 경우가 있다고 말합니다.",
          "이 장면은 TTL을 900ms로 둡니다. 이 시뮬레이션에서 111건을 버리고 늦은 처리는 0건이며, 몰림이 끝나고 4.4초 뒤에 큐가 빕니다. RabbitMQ 4.1.8에서 기록한 실행에서 x-message-ttl 900과 데드 레터 교환기를 둔 큐는 같은 몰림에 106건을 jobs.expired로 보냈고, 몰림이 끝나고 4.7초 뒤에 비었습니다. TTL이 없을 때는 10.5초였습니다.",
        ],
        note: {
          kind: "cost",
          text: "버린 메시지의 일은 사라집니다. GitHub는 2018년 10월 장애 뒤 쌓인 웹훅을 처리하다 내부 TTL을 넘긴 웹훅 페이로드 약 20만 건이 버려진 것을 발견하고, 처리를 멈춘 뒤 TTL을 늘렸습니다. 이 시뮬레이션에서 남은 메시지도 최대 0.9초 가까이 기다렸다 처리됩니다. 그렇다면 새로 들어온 메시지부터 처리하면 어떨까요?",
        },
      },
      {
        keyword: "LIFO",
        title: "새 메시지부터 처리하기",
        scene: SCENES.lifo,
        body: [
          "AWS Builders' Library는 실시간 시스템이 FIFO에 가까운 큐로 만들어지지만 **LIFO**에 가까운 동작을 원한다고 말합니다. 적체가 생기면 고객은 새 데이터가 바로 처리되기를 바랍니다. AWS는 오래된 메시지를 꺼내는 대로 별도 적체 큐로 옮기고, 실시간 큐를 따라잡은 뒤에 처리해 LIFO에 가깝게 만듭니다.",
          "Facebook의 adaptive LIFO는 평소에는 FIFO로 처리하다 큐가 생기기 시작하면 LIFO로 바꿉니다. 짧은 큐 대기 한도를 두는 CoDel과 함께 써서, 새 요청이 한도 안에 처리될 가능성을 높입니다.",
          "이 장면은 LIFO에 TTL 900ms를 더합니다. 이 시뮬레이션에서 늦은 처리는 0건이고, 새 메시지는 기다리지 않고 처리되며, 몰림이 끝나고 0.8초 뒤에 큐가 빕니다. 대신 몰림 동안 들어온 메시지 184건이 TTL을 넘겨 버려집니다.",
        ],
        note: {
          kind: "cost",
          text: "도착 순서가 깨집니다. 순서가 중요한 메시지에는 쓸 수 없고, 오래된 메시지일수록 더 기다리거나 버려집니다. 처리율 자체는 그대로입니다. 그렇다면 처리율을 올려 남는 여력을 키우면 어떨까요?",
        },
      },
      {
        keyword: "소비자 확장",
        title: "소비자를 늘려 회복 앞당기기",
        scene: SCENES.scaleOut,
        body: [
          "AWS Builders' Library는 Lambda처럼 탄력적인 서비스는 2배보다 많은 용량을 쓸 수 있어 더 빨리 회복할 수 있다고 말합니다. Kubernetes의 HorizontalPodAutoscaler는 외부 지표(external metrics)를 목표값과 비교해 파드 수를 정할 수 있습니다.",
          "이 장면은 3초에 **소비자 확장**으로 소비자를 2개로 늘립니다. 남는 여력이 20/s에서 120/s가 되어, 이 시뮬레이션에서 몰림이 끝나고 2.5초 뒤에 큐가 빕니다. 늘리기 전에 쌓인 메시지는 이미 늦어 220건이 늦은 처리입니다.",
        ],
        note: {
          kind: "cost",
          text: "소비자가 늘면 그 뒤의 시스템이 받는 부하도 늡니다. AWS는 함수가 호출하는 다른 시스템이 적체를 처리하며 크게 늘어난 부하에 대비하지 못했으면 따라잡는 데 더 오래 걸릴 수 있다고 경고합니다. 소비자를 늘리는 동안 이미 쌓인 메시지는 늦어집니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Little's law",
        gloss:
          "The average number of messages in the system (L) is the average arrival rate (λ) times the average time each spends there (W).",
        slug: "littles-law",
      },
      {
        term: "Utilization",
        gloss:
          "The arrival rate as a share of the processing rate (ρ = λ / μ). The closer it gets to 1, the faster waits grow.",
      },
      {
        term: "Spare capacity",
        gloss: "The processing rate minus the arrival rate. A backlog shrinks only at this rate.",
      },
      {
        term: "Late work",
        gloss:
          "Work finished after the caller stopped waiting for it. Nobody uses the result, so it is wasted.",
      },
      {
        term: "Message TTL",
        gloss:
          "An upper limit on how long a message may stay in a queue. Messages past it are dropped or dead-lettered instead of processed.",
      },
      {
        term: "LIFO",
        gloss: "Processing the most recently arrived message first.",
      },
      {
        term: "Consumer scale-out",
        gloss: "Adding consumers to raise the processing rate and with it the spare capacity.",
      },
    ],
    chapters: [
      {
        keyword: "Little's law",
        title: "Read the wait from the queue length",
        scene: SCENES.little,
        body: [
          "**Little's law** says the average number of messages in the system, L, equals the average arrival rate λ times the average time in the system W (L = λW). In the AWS Builders' Library example, a server processing 100 messages per second at 100 ms on average uses 10 threads. If latency jumps to 10 s, the same arrival rate needs 1,000 threads.",
          "In this scene one consumer takes 10 ms per message on average (100/s), and messages arrive at random, 50/s on average. Over the 6 s of this simulation, L is about 1.0, and λ (52/s) times W (18 ms) is about 0.9.",
        ],
        note: {
          kind: "limit",
          text: "The law relates L, λ and W; it doesn't say what sets W. So what happens to W if the processing rate stays and only the arrival rate rises toward it?",
        },
      },
      {
        keyword: "Utilization",
        title: "Waits grow as arrivals near the processing rate",
        scene: SCENES.busy,
        body: [
          "The arrival rate divided by the processing rate is the **utilization** ρ. Marc Brooker explains that in an M/M/1 queue the average number of messages is ρ / (1 - ρ): 1 at ρ = 0.5, but 99 at ρ = 0.99. The closer ρ gets to 1, the more likely a new message finds the consumer busy.",
          "This scene raises only the arrival rate, to 90/s. In this simulation L is about 7.3 and W about 77 ms: arrivals grew less than 2x, waits more than 4x. When arrivals bunch up at random, the queue reaches 21. The formula gives 9 at ρ = 0.9; over a 6 s run L varies widely with the random arrivals, and this scene is one such run.",
        ],
        note: {
          kind: "limit",
          text: "With ρ below 1, the queue empties eventually. But if a burst or an outage pushes arrivals above the processing rate even briefly, when does the pile-up get processed?",
        },
      },
      {
        keyword: "Spare capacity",
        title: "A backlog that outlasts the burst",
        scene: SCENES.drain,
        body: [
          "The AWS Builders' Library describes two modes of a queue-based system. With no backlog, latency is low. When a failure or an unexpected load pattern pushes the arrival rate above the processing rate, latency keeps growing, and working through the backlog back to the fast mode can take a long time.",
          "A backlog shrinks only at the **spare capacity**: the processing rate minus the arrival rate. In this scene 80/s arrive normally, with 300/s from 1 s to 2 s. In this simulation the 1 s burst leaves about 200 messages, and with 20/s to spare the queue empties 10 s after the burst ends. At 50/s normally, 50/s are spare and it takes 4 s.",
          "In a run recorded on RabbitMQ 4.1.8, the same burst went into a queue whose consumer processed about 99 messages per second. At 80/s the backlog reached 199 and the queue emptied 10.5 s after the burst (199 / (99 - 80) = 10.5 s). At 50/s it took 4.1 s. In the same run the time-average number of messages L was 82.1 and λW 85.1.",
        ],
        note: {
          kind: "limit",
          text: "AWS works out that recovering from an hour-long outage takes double the normal capacity for another hour. But the messages in the backlog have waited seconds. Is anyone still waiting for their results?",
        },
      },
      {
        keyword: "Late work",
        title: "Messages that lose their value while they wait",
        scene: SCENES.late,
        body: [
          "The AWS Builders' Library notes that with a backlog, work can be completed too late for the results to be useful. Facebook explains that with a long queue the first-in request has often waited so long that the user may have aborted the action, so processing it first spends resources on a request less likely to help a user than one that just arrived.",
          "This scene has callers wait up to 1 s for a result. Red cells are messages that have already waited more than 1 s. In this simulation every message finished between 2.5 s and 8.1 s is **late work**, 559 in all. The consumer never rests, yet produces no useful result in that time.",
          "If callers also retry the requests they gave up on, arrivals climb further. When such feedback keeps the overload going after the trigger ends, see [metastable failure](metastable-failure).",
        ],
        note: {
          kind: "limit",
          text: "A FIFO queue processes the oldest, and so least useful, message first. So what if messages past a set age were dropped instead of processed?",
        },
      },
      {
        keyword: "Message TTL",
        title: "Drop messages past their time",
        scene: SCENES.ttl,
        body: [
          "RabbitMQ sets a **message TTL** with the queue argument __x-message-ttl__. Expired messages are not delivered to consumers, and with a dead letter exchange set they go there. Classic queues dead-letter an expired message when it reaches the head of the queue, or when the queue is notified of a policy change that affects it. The AWS Builders' Library notes that some systems can tolerate very old messages being dropped, such as those that also run periodic full synchronizations.",
          "This scene sets the TTL to 900 ms. In this simulation 111 messages are dropped, none is late, and the queue empties 4.4 s after the burst. In a run recorded on RabbitMQ 4.1.8, a queue with x-message-ttl 900 and a dead letter exchange sent 106 messages of the same burst to jobs.expired and emptied 4.7 s after the burst, against 10.5 s with no TTL.",
        ],
        note: {
          kind: "cost",
          text: "The work in dropped messages is gone. After its October 2018 incident, GitHub found while processing its backlog that about 200,000 webhook payloads had outlived an internal TTL and were dropped; it paused processing and raised the TTL. In this simulation the messages that remain still wait up to about 0.9 s. So what if new messages went first?",
        },
      },
      {
        keyword: "LIFO",
        title: "Process new messages first",
        scene: SCENES.lifo,
        body: [
          "The AWS Builders' Library says real-time systems are often built with FIFO-ish queues but prefer **LIFO**-ish behavior: faced with a backlog, customers want fresh data processed immediately. AWS moves old messages into a separate backlog queue as fast as it can dequeue them, and works through it only after catching up on the live queue, which approximates LIFO.",
          "Facebook's adaptive LIFO processes requests in FIFO order normally and switches to LIFO when a queue starts to form. Used with CoDel, which sets short queue timeouts, it maximizes the chance that new requests meet the deadline.",
          "This scene adds a 900 ms TTL to LIFO. In this simulation no message is late, new messages are processed without waiting, and the queue empties 0.8 s after the burst. In exchange, 184 messages that arrived during the burst pass the TTL and are dropped.",
        ],
        note: {
          kind: "cost",
          text: "Arrival order is lost, so it doesn't suit messages whose order matters, and the older a message, the longer it waits or the likelier it is dropped. The processing rate stays the same. So what if the processing rate went up, for more spare capacity?",
        },
      },
      {
        keyword: "Consumer scale-out",
        title: "Add consumers to recover sooner",
        scene: SCENES.scaleOut,
        body: [
          "The AWS Builders' Library notes that elastic services like Lambda may have more than double the capacity available, so recovery could happen faster. The Kubernetes HorizontalPodAutoscaler can set the number of Pods by comparing an external metric with a target value.",
          "This scene uses **consumer scale-out** to go to 2 consumers at 3 s. Spare capacity goes from 20/s to 120/s, and in this simulation the queue empties 2.5 s after the burst. Messages queued before the scale-out are already late: 220 are late work.",
        ],
        note: {
          kind: "cost",
          text: "More consumers put more load on the systems behind them. AWS warns that other systems your function interacts with might not be prepared for a huge increase in processing as you work through the backlog, and catching up can then take even longer. Messages already queued while consumers are added still finish late.",
        },
      },
    ],
  },
};
