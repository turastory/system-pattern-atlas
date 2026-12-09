import {
  DeadlineSimulation,
  HEALTHY,
  THUMBNAIL_SCENARIO,
  type SimulationParams,
} from "@/entities/pattern/catalog/deadline-propagation/simulation";
import { Tracer } from "@/entities/pattern/catalog/deadline-propagation/stage";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/deadline-propagation.tsv (guide.ts와 같은 주장만 씁니다)

/** One fixed run of the chain: C is `slowFactor` times slower from `slowFromMs` to `slowToMs`. */
export interface DeadlineScene {
  readonly params: SimulationParams;
  readonly slowFactor: number;
  readonly slowFromMs: number;
  readonly slowToMs: number;
  /** How long the run plays before its last frame holds. */
  readonly runMs: number;
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: DeadlineScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const scene = (params: Partial<SimulationParams>, slow: boolean): DeadlineScene => ({
  params: { ...THUMBNAIL_SCENARIO.base, ...params },
  slowFactor: slow ? 10 : 1,
  slowFromMs: 1000,
  slowToMs: 4000,
  runMs: slow ? 6000 : 4000,
});

export const SCENES = {
  fixed: scene({ propagate: false }, true),
  absolute: scene({ propagate: true, header: "absolute" }, true),
  skewed: scene({ propagate: true, header: "absolute", clockSkewMs: 600 }, false),
  timeLeft: scene({ propagate: true, header: "grpc-timeout", clockSkewMs: 600 }, true),
} as const satisfies Record<string, DeadlineScene>;

/** Replay step, as in the thumbnail. */
const STEP_MS = 50;

/** Replays `scene` from the start up to `ms`, watching when hops drop or stop requests. */
export function replayScene(
  { params, slowFactor, slowFromMs, slowToMs, runMs }: DeadlineScene,
  ms: number,
): { sim: DeadlineSimulation; tracer: Tracer } {
  const sim = new DeadlineSimulation(params);
  const tracer = new Tracer();
  const until = Math.min(ms, runMs);
  while (sim.now + STEP_MS <= until) {
    const slow = sim.now >= slowFromMs && sim.now < slowToMs;
    sim.advance(STEP_MS, slow ? { slowFactor } : HEALTHY);
    tracer.observe(sim);
  }
  return { sim, tracer };
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "타임아웃",
        gloss: "응답을 기다리는 시간에 상한을 두고, 넘으면 기다리지 않습니다.",
        slug: "timeout",
      },
      {
        term: "절대 데드라인",
        gloss:
          "요청이 끝나야 하는 시각입니다. 처음 요청에서 뻗어 나간 호출 전체가 같은 값을 씁니다.",
      },
      {
        term: "시계 차이",
        gloss:
          "서버마다 시계가 가리키는 시각이 다른 것입니다. 절대 시각을 받는 쪽 시계로 비교하면 어긋납니다.",
        slug: "clock-skew",
      },
      {
        term: "grpc-timeout",
        gloss: "gRPC가 데드라인을 이미 흐른 시간을 뺀 남은 시간으로 바꿔 보내는 헤더입니다.",
      },
    ],
    chapters: [
      {
        keyword: "타임아웃",
        title: "층마다 따로 정한 타임아웃",
        scene: SCENES.fixed,
        body: [
          "클라이언트는 A, B, C를 차례로 거치는 요청을 초당 20개 보내고, 600ms가 지나면 기다리지 않습니다. 이 시뮬레이션에서는 1초부터 4초까지 C가 10배 느려집니다.",
          "데드라인을 넘기지 않으면 층마다 따로 정한 **타임아웃**은 클라이언트가 포기한 사실을 모릅니다. C는 대기열에서 꺼낸 요청을 순서대로 처리합니다.",
        ],
        note: {
          kind: "limit",
          text: "C의 워커가 클라이언트가 포기한 요청을 처리합니다. 이 시뮬레이션에서 6초 동안 C가 포기된 요청에 쓴 워커 시간은 10.7초입니다. Google SRE 책의 예에서 10초 데드라인 요청이 큐에서 11초를 보냈다면 처리해도 소용없습니다. 그렇다면 클라이언트가 정한 데드라인을 아래 서비스까지 넘기면 어떨까요?",
        },
      },
      {
        keyword: "절대 데드라인",
        title: "같은 데드라인을 끝까지 넘기기",
        scene: SCENES.absolute,
        body: [
          "Google SRE 책은 데드라인을 프런트엔드처럼 스택 높은 곳에서 정하고, 처음 요청에서 뻗어 나간 RPC 트리 전체가 같은 **절대 데드라인**을 쓰게 합니다. 이 장면은 클라이언트가 정한 마감 시각을 그대로 C까지 보냅니다.",
          "이 시뮬레이션의 서비스는 대기열 머리에서 데드라인이 지난 요청을 버리고, 작업 중에 데드라인이 지나면 멈춥니다. 같은 지연에서 C가 포기된 요청에 쓴 워커 시간은 0이고, 성공은 59건에서 67건으로 늘어납니다.",
        ],
        note: {
          kind: "cost",
          text: "데드라인을 받아도 작업은 저절로 멈추지 않습니다. gRPC 서버는 데드라인이 지나면 호출을 취소하지만, 그 RPC를 위해 시작한 작업을 멈추는 것은 애플리케이션 몫입니다. 오래 걸리는 작업은 취소 여부를 주기적으로 확인하고, Go에서는 받은 __context__를 모든 하위 호출에 넘깁니다. 그런데 마감 시각은 서버마다 자기 시계로 읽습니다. 서버의 시계가 서로 어긋나면 어떻게 될까요?",
        },
      },
      {
        keyword: "시계 차이",
        title: "시계가 어긋나 일찍 지나는 데드라인",
        scene: SCENES.skewed,
        body: [
          "절대 시각은 받는 쪽 시계로 비교합니다. 서버마다 시계가 가리키는 시각이 다른 것을 **시계 차이**(clock skew)라 합니다. 이 장면에서는 C의 시계가 다른 서버보다 600ms 앞서고, C는 느려지지 않습니다.",
          "C의 시계로는 요청이 도착하기 전에 데드라인이 이미 지났습니다. 이 시뮬레이션에서 C는 받은 요청을 모두 버리고, 성공은 0건입니다.",
        ],
        note: {
          kind: "limit",
          text: "받는 쪽 시계가 보낸 쪽보다 앞서면 절대 시각 데드라인은 일찍 지나고, 뒤처지면 늦게까지 일합니다. 그렇다면 마감 시각 대신 남은 시간을 보내면 어떨까요?",
        },
      },
      {
        keyword: "grpc-timeout",
        title: "남은 시간을 보내기",
        scene: SCENES.timeLeft,
        body: [
          "gRPC는 데드라인을 이미 흐른 시간을 뺀 타임아웃으로 바꿔 **grpc-timeout** 헤더로 보내 시계 차이를 피합니다. 받는 쪽은 받은 순간부터 자기 시계로 시간을 잽니다. grpc-timeout 값은 8자리 이하 정수와 단위(H, M, S, m, u, n)입니다.",
          "이 장면은 C의 시계를 600ms 앞서게 두고, 1초부터 4초까지 C를 10배 느리게 합니다. 이 시뮬레이션에서 결과는 시계가 맞을 때의 2장과 같습니다. C가 포기된 요청에 쓴 워커 시간은 0이고, 성공은 67건입니다.",
        ],
        note: {
          kind: "cost",
          text: "받는 쪽은 받은 순간부터 시간을 재므로 네트워크를 건너는 동안 흐른 시간이 빠지지 않습니다. SRE 책은 전송 시간과 응답 후처리를 위해 몇백 ms를 줄이라고 합니다. Envoy의 __grpc_timeout_header_offset__은 grpc-timeout에서 정한 값을 빼, 호출자가 취소하기 전에 Envoy가 먼저 타임아웃을 낼 가능성을 높입니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Timeout",
        gloss: "Puts a limit on how long to wait for a response, and stops waiting past it.",
        slug: "timeout",
      },
      {
        term: "Absolute deadline",
        gloss:
          "The time by which a request must finish. The whole call tree spawned by the first request uses the same value.",
      },
      {
        term: "Clock skew",
        gloss:
          "Servers' clocks showing different times. An absolute time compared on the receiver's clock goes off by that much.",
        slug: "clock-skew",
      },
      {
        term: "grpc-timeout",
        gloss:
          "The header in which gRPC sends the deadline as the time left, with the time already spent taken off.",
      },
    ],
    chapters: [
      {
        keyword: "Timeout",
        title: "A separate timeout at every layer",
        scene: SCENES.fixed,
        body: [
          "The client sends 20 requests per second through A, B and C in turn, and stops waiting after 600 ms. In this simulation C becomes 10 times slower from 1 s to 4 s.",
          "Without a deadline passed along, the **timeout** each layer sets for itself never learns that the client gave up. C works through whatever it takes from its queue.",
        ],
        note: {
          kind: "limit",
          text: "C's workers handle requests the client already gave up on. In this simulation C spends 10.7 s of worker time on abandoned requests over 6 s. In the Google SRE book's example, a request with a 10 s deadline that spent 11 s in a queue is useless to process. So what if the client's deadline were passed down to the services below?",
        },
      },
      {
        keyword: "Absolute deadline",
        title: "Pass the same deadline all the way down",
        scene: SCENES.absolute,
        body: [
          "The Google SRE book sets the deadline high in the stack, such as in the frontend, and has the whole RPC tree spawned by the first request use the same **absolute deadline**. This scene sends the client's due time unchanged down to C.",
          "In this simulation a service drops a request whose deadline has passed when it reaches the head of the queue, and stops work when the deadline passes during work. With the same slowdown, C spends no worker time on abandoned requests, and successes rise from 59 to 67.",
        ],
        note: {
          kind: "cost",
          text: "Receiving a deadline doesn't stop the work by itself. A gRPC server cancels the call once the deadline passes, but stopping the work started for that RPC is up to the application. Long tasks check for cancellation from time to time, and in Go the received __context__ goes to every downstream call. But each server reads the due time on its own clock. What happens when those clocks disagree?",
        },
      },
      {
        keyword: "Clock skew",
        title: "When clocks disagree",
        scene: SCENES.skewed,
        body: [
          "An absolute time is compared on the receiver's clock. Servers whose clocks show different times have **clock skew**. In this scene C's clock runs 600 ms ahead of the other servers, and C does not slow down.",
          "By C's clock, the deadline has passed before the request arrives. In this simulation C drops every request it receives, and nothing succeeds.",
        ],
        note: {
          kind: "limit",
          text: "When the receiver's clock is ahead of the sender's, an absolute deadline passes early; when it is behind, the receiver works late. So what if we send the time left instead of the due time?",
        },
      },
      {
        keyword: "grpc-timeout",
        title: "Send the time left",
        scene: SCENES.timeLeft,
        body: [
          "gRPC turns the deadline into a timeout with the time already spent taken off and sends it in the **grpc-timeout** header, which avoids clock skew. The receiver measures from the moment it receives, on its own clock. A grpc-timeout value is an integer of up to 8 digits and a unit (H, M, S, m, u, n).",
          "This scene keeps C's clock 600 ms ahead and makes C 10 times slower from 1 s to 4 s. In this simulation the result matches chapter 2, where the clocks agree: C spends no worker time on abandoned requests, and 67 requests succeed.",
        ],
        note: {
          kind: "cost",
          text: "The receiver starts timing when it receives, so the time spent crossing the network is not taken off. The SRE book says to cut a few hundred ms for transmission and handling the reply. Envoy's __grpc_timeout_header_offset__ subtracts a set amount from grpc-timeout, which makes it more likely that Envoy times out before the caller cancels.",
        },
      },
    ],
  },
};
