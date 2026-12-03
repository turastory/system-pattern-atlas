import {
  BASE_PARAMS,
  replay,
  type BackpressureSimulation,
  type SimulationParams,
} from "@/entities/pattern/catalog/backpressure/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/backpressure.tsv (guide.ts와 같은 주장만 씁니다)

/** One fixed run the chapter loops: `runMs` of simulated time at real speed. */
export interface BackpressureScene {
  readonly params: SimulationParams;
  readonly runMs: number;
  /** Top of the buffer chart. */
  readonly chartMax: number;
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: BackpressureScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const run = (params: Partial<SimulationParams>, chartMax = 12): BackpressureScene => ({
  params: { ...BASE_PARAMS, ...params },
  runMs: 6000,
  chartMax,
});

export const SCENES = {
  unbounded: run({ mode: "unbounded" }, 300),
  block: run({ mode: "block" }),
  credit: run({ mode: "credit" }),
  smallWindow: run({ mode: "credit", window: 2 }),
  drop: run({ mode: "drop" }),
} as const satisfies Record<string, BackpressureScene>;

/** Replays `scene` from the start up to `ms` of run time. */
export function replayScene(scene: BackpressureScene, ms: number): BackpressureSimulation {
  return replay(scene.params, Math.min(ms, scene.runMs));
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "무한 버퍼",
        gloss: "상한 없이 들어오는 대로 담는 버퍼입니다. 생산이 소비보다 빠르면 끝없이 커집니다.",
      },
      {
        term: "highWaterMark",
        gloss:
          "Node.js 스트림에서 버퍼가 찼다고 보는 기준입니다. 버퍼가 이 값에 닿으면 write()가 false를 돌려줍니다.",
      },
      {
        term: "request(n)",
        gloss:
          "Reactive Streams에서 구독자가 받을 개수를 발행자에게 알리는 신호입니다. 발행자는 요청받은 개수까지만 보냅니다.",
      },
      {
        term: "수신 윈도",
        gloss:
          "TCP 수신 측이 지금 받을 준비가 된 데이터의 범위입니다. 세그먼트마다 송신 측에 알립니다.",
      },
      {
        term: "부하 차단",
        gloss: "처리 한도를 넘는 요청을 일찍 거절해 받은 요청의 응답 시간을 지킵니다.",
        slug: "load-shedding",
      },
      {
        term: "큐 기반 부하 평준화",
        gloss: "요청을 큐에 쌓고 처리하는 쪽은 자기 속도로 꺼내 순간 부하를 평탄하게 만듭니다.",
        slug: "queue-based-load-leveling",
      },
    ],
    chapters: [
      {
        keyword: "무한 버퍼",
        title: "들어오는 대로 버퍼에 쌓기",
        scene: SCENES.unbounded,
        body: [
          "이 장면의 생산자는 초당 100개를 만들고 소비자는 초당 50개를 처리합니다. 둘 사이의 **무한 버퍼**는 남는 항목을 모두 받아 둡니다.",
          "이 시뮬레이션에서 6초 뒤 버퍼에는 300개가 있고, 소비자가 마지막에 꺼낸 항목은 버퍼에서 3초를 기다렸습니다. 생산이 소비보다 빠른 동안 버퍼와 대기 시간은 함께 늘어납니다.",
        ],
        note: {
          kind: "limit",
          text: "버퍼는 메모리를 씁니다. Node.js 문서는 write()가 false를 돌려줘도 계속 쓰면 내부 버퍼가 끝없이 커져 사용 가능한 메모리를 다 쓸 수 있다고 말합니다. 그렇다면 버퍼에 상한을 두고, 가득 차면 생산자를 멈추면 어떨까요?",
        },
      },
      {
        keyword: "highWaterMark",
        title: "버퍼가 차면 생산자 멈추기",
        scene: SCENES.block,
        body: [
          "Node.js Writable 스트림은 버퍼가 **highWaterMark**에 닿으면 write()에서 false를 돌려줍니다. 생산자는 거기서 멈추고 'drain' 이벤트를 기다립니다. pipe()는 이 처리를 자동으로 합니다. Go의 버퍼 채널도 버퍼가 차지 않았을 때만 막히지 않고 보냅니다.",
          "Node.js v26.12.0에서 기록한 실행에서 highWaterMark가 4인 객체 모드 스트림은 네 번째 write()부터 false를 돌려줬습니다. false를 무시하고 두 번 더 쓰자 버퍼는 6개가 됐습니다. 신호를 지키는 것은 생산자의 몫입니다.",
          "이 장면은 highWaterMark를 8로 둡니다. 이 시뮬레이션에서 버퍼는 8을 넘지 않고, 생산자는 소비자 속도인 초당 50개로 맞춰집니다.",
        ],
        note: {
          kind: "limit",
          text: "이 방법은 생산자가 버퍼 상태를 바로 볼 때만 됩니다. 생산자가 네트워크 건너편에 있으면 버퍼가 찼다는 사실은 신호로 전해야 하고, 그 신호는 늦게 닿습니다. 그렇다면 소비자가 받을 수 있는 양을 먼저 알려 주면 어떨까요?",
        },
      },
      {
        keyword: "request(n)",
        title: "받을 만큼만 요청하기",
        scene: SCENES.credit,
        body: [
          "Reactive Streams에서 구독자는 **request(n)**으로 받을 개수를 알립니다. 발행자가 보내는 onNext 수는 요청받은 총수를 넘지 않아야 합니다(규칙 1.1). 요청은 더해지고(규칙 3.8), n이 0 이하이면 onError로 끝납니다(규칙 3.9).",
          "이 장면의 소비자는 처음에 request(8)을 보내고, 하나를 처리할 때마다 request(1)을 보냅니다. 링크는 한 방향에 50ms가 걸립니다. 이 시뮬레이션에서 버퍼는 4개를 넘지 않고, 생산자는 초당 50개를 보냅니다.",
        ],
        note: {
          kind: "limit",
          text: "한 번 왕복하는 동안 보낼 수 있는 양은 요청해 둔 n개뿐입니다. 이 시뮬레이션의 처리량 상한은 n / 왕복 시간입니다. 그렇다면 n은 얼마로 잡아야 할까요? TCP에서 이 역할을 하는 값이 **수신 윈도**이고, 개수가 아니라 바이트로 셉니다.",
        },
      },
      {
        keyword: "수신 윈도",
        title: "윈도가 작으면 소비자가 쉬기",
        scene: SCENES.smallWindow,
        body: [
          "TCP 수신 측은 세그먼트마다 지금 받을 수 있는 시퀀스 번호 범위를 보냅니다(RFC 9293 3.8.6). 윈도가 0이어도 송신 측은 간격을 두고 새 데이터를 1옥텟 이상 보내거나 재전송해 윈도가 열렸는지 확인합니다(zero-window probing). gRPC도 전송 계층의 흐름 제어로 언제 더 보내도 되는지 정합니다.",
          "이 장면은 n을 2로 줄였습니다. 상한은 2개 / 100ms, 초당 20개로 소비자가 처리할 수 있는 초당 50개보다 낮습니다. 이 시뮬레이션에서 소비자는 초당 약 17개만 처리하고 시간의 67%를 쉽니다.",
        ],
        note: {
          kind: "cost",
          text: "윈도를 키우면 받는 쪽은 그만큼 버퍼를 잡아 둬야 합니다. Envoy는 HTTP/2 스트림 윈도를 스트림마다 버퍼에 담는 양의 소프트 상한으로도 쓰고, 기본값은 16MiB입니다. 윈도로 생산자를 늦출 수는 있습니다. 그런데 생산자가 아예 기다릴 수 없는 쪽이라면 어떻게 할까요?",
        },
      },
      {
        keyword: "부하 차단",
        title: "늦출 수 없는 원천 앞에서 버리기",
        scene: SCENES.drop,
        body: [
          "배압은 한도를 생산자에게 돌려보냅니다. 사용자 요청처럼 원천이 기다릴 수 없으면, 한도는 결국 시스템의 입구에 닿습니다. 이 장면의 원천은 초당 100개를 멈추지 않고 보내고, 가득 찬 버퍼(highWaterMark 8)에 온 항목은 버려집니다. 이 시뮬레이션에서 6초 동안 292개가 버려집니다.",
          "입구에서는 **부하 차단**으로 넘치는 요청을 일찍 거절하거나, [레이트 리밋](rate-limiting)으로 호출자마다 한도를 둡니다. 늦게 처리해도 되는 일이면 **큐 기반 부하 평준화**로 받아 둡니다. 이때도 큐에 상한이 없으면 과부하는 큐로 옮겨 갈 뿐입니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Unbounded buffer",
        gloss:
          "A buffer that takes whatever arrives, with no upper limit. It grows without end while production outpaces consumption.",
      },
      {
        term: "highWaterMark",
        gloss:
          "The level at which a Node.js stream treats its buffer as full. Once the buffer reaches it, write() returns false.",
      },
      {
        term: "request(n)",
        gloss:
          "The Reactive Streams signal by which a subscriber tells the publisher how many elements it will take. The publisher sends no more than requested.",
      },
      {
        term: "Receive window",
        gloss:
          "The range of data a TCP receiver is currently prepared to accept. It advertises the window in every segment.",
      },
      {
        term: "Load shedding",
        gloss:
          "Rejecting requests past capacity early so that accepted requests keep their latency.",
        slug: "load-shedding",
      },
      {
        term: "Queue-based load leveling",
        gloss:
          "Putting requests in a queue that the service drains at its own pace, so bursts flatten out.",
        slug: "queue-based-load-leveling",
      },
    ],
    chapters: [
      {
        keyword: "Unbounded buffer",
        title: "Buffer whatever arrives",
        scene: SCENES.unbounded,
        body: [
          "The producer in this scene makes 100 items/s and the consumer handles 50/s. The **unbounded buffer** between them takes every item left over.",
          "In this simulation, after 6 s the buffer holds 300 items, and the last item the consumer took had waited 3 s in it. As long as production outpaces consumption, the buffer and the wait grow together.",
        ],
        note: {
          kind: "limit",
          text: "The buffer lives in memory. The Node.js docs say that writing on after write() returns false lets the internal buffers grow unchecked, potentially consuming all available memory. So what if the buffer had an upper limit, and the producer stopped once it was full?",
        },
      },
      {
        keyword: "highWaterMark",
        title: "Stop the producer when the buffer is full",
        scene: SCENES.block,
        body: [
          "A Node.js Writable stream returns false from write() once its buffer reaches the **highWaterMark**. The producer stops there and waits for the 'drain' event. pipe() does this automatically. A buffered Go channel likewise sends without blocking only while its buffer is not full.",
          "In a run recorded on Node.js v26.12.0, an object-mode stream with highWaterMark 4 returned false from the fourth write() on. Writing twice more despite the false left 6 items in the buffer. Honouring the signal is the producer's job.",
          "This scene sets highWaterMark to 8. In this simulation the buffer never goes past 8, and the producer falls in step with the consumer at 50 items/s.",
        ],
        note: {
          kind: "limit",
          text: "This works only when the producer sees the buffer directly. With the producer across a network, a full buffer has to be signalled, and the signal arrives late. So what if the consumer said up front how much it can take?",
        },
      },
      {
        keyword: "request(n)",
        title: "Request only what you can take",
        scene: SCENES.credit,
        body: [
          "In Reactive Streams a subscriber states how many elements it will take with **request(n)**. The number of onNext signals a publisher sends must not exceed the total requested (rule 1.1). Requests add up (rule 3.8), and n of 0 or less ends in onError (rule 3.9).",
          "The consumer in this scene sends request(8) at the start and request(1) after each item it finishes. The link takes 50 ms each way. In this simulation the buffer never holds more than 4 items, and the producer sends 50 items/s.",
        ],
        note: {
          kind: "limit",
          text: "In one round trip the producer can send only the n items requested. In this simulation throughput is capped at n / round-trip time. So how large should n be? In TCP the **receive window** plays this role, counted in bytes rather than items.",
        },
      },
      {
        keyword: "Receive window",
        title: "A small window leaves the consumer idle",
        scene: SCENES.smallWindow,
        body: [
          "A TCP receiver sends, in every segment, the range of sequence numbers it is currently prepared to accept (RFC 9293 3.8.6). Even with a zero window, the sender regularly sends at least one octet of new data, or retransmits, to see whether the window has opened (zero-window probing). gRPC likewise relies on the transport's flow control to know when it is safe to send more.",
          "This scene cuts n to 2. The cap is 2 items per 100 ms, 20/s, below the 50/s the consumer can handle. In this simulation the consumer handles only about 17 items/s and is idle 67% of the time.",
        ],
        note: {
          kind: "cost",
          text: "A larger window means the receiver must hold that much buffer. Envoy also uses the HTTP/2 stream window as a soft limit on what it buffers per stream, with a default of 16MiB. A window can slow the producer down. But what if the producer can't wait at all?",
        },
      },
      {
        keyword: "Load shedding",
        title: "Drop in front of a source that can't slow down",
        scene: SCENES.drop,
        body: [
          "Backpressure pushes the limit back to the producer. When the source can't wait, as with user requests, the limit ends up at the system's entrance. The source in this scene sends 100 items/s without pause, and items that reach a full buffer (highWaterMark 8) are dropped. In this simulation 292 items are dropped in 6 s.",
          "At the entrance, **load shedding** rejects the excess early, or [rate limiting](rate-limiting) holds each caller to a limit. Work that can be done later goes into a queue with **queue-based load leveling**. Even then, a queue with no upper limit only moves the overload into the queue.",
        ],
      },
    ],
  },
};
