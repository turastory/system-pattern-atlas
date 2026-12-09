import {
  CascadingFailureSimulation,
  DEFAULT_PARAMS,
  THUMBNAIL_SCENARIO,
  type SimulationParams,
} from "@/entities/pattern/catalog/cascading-failure/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/cascading-failure.tsv (guide.ts와 같은 주장만 씁니다)

/**
 * One fixed run: the thumbnail's trigger (the first server dies at 2 s) with these params, an
 * optional cut of /search during the run, played up to `runMs`.
 */
export interface CascadeRun {
  readonly params: SimulationParams;
  readonly runMs: number;
  /** The setting the scene names in its corner. */
  readonly setting: string;
  readonly cut?: { readonly atMs: number; readonly searchPerSecond: number };
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: CascadeRun;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const TRIGGER = THUMBNAIL_SCENARIO.trigger;

/** Replays `run` from the start up to `ms` (at most its runMs), in the model's 100 ms ticks. */
export function replayScene(run: CascadeRun, ms: number): CascadingFailureSimulation {
  const until = Math.min(ms, run.runMs);
  const simulation = new CascadingFailureSimulation(run.params);
  const events: { readonly at: number; readonly apply: () => void }[] = [
    { at: TRIGGER.atMs, apply: () => simulation.killReplica(TRIGGER.replica) },
  ];
  const cut = run.cut;
  if (cut) {
    events.push({
      at: cut.atMs,
      apply: () => simulation.setLoad({ searchPerSecond: cut.searchPerSecond }),
    });
  }
  for (const event of events) {
    if (until < event.at) break;
    simulation.advance(event.at - simulation.now);
    event.apply();
  }
  simulation.advance(until - simulation.now);
  return simulation;
}

const run = (
  runMs: number,
  setting: string,
  change: Partial<SimulationParams> = {},
  cut?: CascadeRun["cut"],
): CascadeRun => ({
  params: { ...DEFAULT_PARAMS, ...change },
  runMs,
  setting,
  ...(cut ? { cut } : {}),
});

const SCENES = {
  start: run(7_000, "/search 140/s"),
  spread: run(16_000, "num_retries: 1"),
  noRetry: run(21_000, "num_retries: 0", { numRetries: 0 }),
  maxRequests: run(12_500, "max_requests: 40", { maxRequests: 40 }),
  shed: run(12_500, "queue > 10: 503", { shedQueue: 10 }),
  cut: run(23_500, "14s: /search 60/s", {}, { atMs: 14_000, searchPerSecond: 60 }),
} as const satisfies Record<string, CascadeRun>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "과부하",
        gloss:
          "서버가 받는 부하가 처리 용량을 넘는 상태입니다. Google SRE 책은 연쇄 장애의 가장 흔한 원인으로 꼽습니다.",
      },
      {
        term: "헬스 체크",
        gloss:
          "서버가 요청을 처리할 수 있는지 주기적으로 확인해, 실패한 서버를 분산 대상에서 빼는 검사입니다.",
        slug: "health-check",
      },
      {
        term: "연쇄 장애",
        gloss:
          "한 부분의 실패가 다른 부분이 실패할 가능성을 높여, 양의 되먹임으로 시간이 갈수록 커지는 장애입니다.",
      },
      {
        term: "재시도 예산",
        gloss: "프로세스 단위로 재시도 횟수에 두는 상한입니다. 예를 들면 분당 60회입니다.",
        slug: "retry-budget",
      },
      {
        term: "벌크헤드",
        gloss:
          "한 의존성이 쓸 수 있는 스레드 수를 제한해, 그 의존성이 느려도 다른 요청이 쓸 스레드를 남깁니다.",
        slug: "bulkhead",
      },
      {
        term: "부하 차단",
        gloss: "과부하인 서버가 일찍, 싸게 실패하도록 스스로 요청을 거절합니다.",
        slug: "load-shedding",
      },
    ],
    chapters: [
      {
        keyword: "과부하",
        title: "서버 한 대가 죽으며 쌓이는 대기열",
        scene: SCENES.start,
        body: [
          "프런트엔드가 /search를 Envoy 뒤의 서버 네 대에 나눠 보냅니다. 이 시뮬레이션에서 서버는 각각 초당 40건을 처리하고, /search는 초당 140건입니다.",
          "2초에 서버 하나가 죽자 남은 세 대가 받는 부하가 세 대의 용량 120/s를 넘고, 대기열이 쌓이기 시작합니다. Google SRE 책은 연쇄 장애의 가장 흔한 원인으로 **과부하**를 꼽고, 한 레플리카가 실패하면 남은 레플리카의 부하가 늘어 모두 쓰러질 수 있다고 설명합니다.",
        ],
        note: {
          kind: "limit",
          text: "이 시뮬레이션에서 **헬스 체크**는 대기열 대기가 0.5초를 넘으면 실패합니다. 대기열이 쌓인 서버는 아직 일할 수 있는데도 헬스 체크로 빠집니다. 그렇다면 빠진 서버의 몫은 어디로 갈까요?",
        },
      },
      {
        keyword: "연쇄 장애",
        title: "헬스 체크와 스레드로 번지는 장애",
        scene: SCENES.spread,
        body: [
          "Google SRE 책은 **연쇄 장애**를 양의 되먹임으로 시간이 갈수록 커지는 장애로 정의합니다. 헬스 체크 실패는 크래시와 비슷한 효과를 내, 빠진 서버의 몫이 남은 서버로 가고 그 서버도 늦어져 빠집니다. 이 시뮬레이션에서 대기열이 120건을 넘은 서버는 메모리 부족으로 죽고 8초 뒤 돌아옵니다.",
          "/search 호출은 응답을 기다리며 프런트엔드 스레드 130개를 차지하고, 스레드가 모자라면 백엔드를 부르지 않는 /profile까지 실패합니다. Google SRE 책의 예에서는 요청 5%가 끝나지 않고 데드라인이 100초면 프런트엔드 요청 80.4%가 실패합니다.",
        ],
        note: {
          kind: "limit",
          text: "되살아난 서버는 다른 서버가 아직 쓰러져 있으면 몇 대가 전체 부하를 받아 거의 바로 다시 실패합니다. 이 시뮬레이션에서 재시도 1회(num_retries: 1)면 10초에 첫 서버가 돌아온 뒤에도 크래시가 반복됩니다. 그렇다면 재시도를 줄이면 어떨까요?",
        },
      },
      {
        keyword: "재시도 예산",
        title: "재시도 줄이기",
        scene: SCENES.noRetry,
        body: [
          "Google SRE 책은 요청마다 재시도 횟수를 제한하고, 프로세스 단위 **재시도 예산**(예: 분당 60회)을 두라고 권합니다. Envoy의 num_retries 기본값은 1입니다.",
          "이 장면은 num_retries를 0으로 둔 실행입니다. 서버는 여전히 헬스 체크로 빠지고 /search가 실패하지만, 다른 서버는 쓰러지지 않고, 첫 서버가 돌아온 뒤 회복합니다.",
        ],
        note: {
          kind: "cost",
          text: "죽은 서버가 돌아오기 전까지는 /search 실패가 이어집니다. 그렇다면 느린 호출이 프런트엔드 스레드를 붙잡지 못하게 하면 어떨까요?",
        },
      },
      {
        keyword: "벌크헤드",
        title: "기다림과 동시 요청에 상한 두기",
        scene: SCENES.maxRequests,
        body: [
          "[타임아웃](timeout)과 [데드라인 전파](deadline-propagation)는 느린 호출이 자원을 붙잡는 시간을 줄이고, **벌크헤드**는 한 의존성이 쓸 수 있는 스레드 수를 제한합니다. Envoy의 max_requests는 클러스터로 가는 동시 요청 수의 상한이고 기본값은 1024입니다.",
          "이 장면은 max_requests를 40으로 둔 실행입니다. 넘는 요청은 바로 실패해 프런트엔드 스레드를 붙잡지 않습니다. /search는 넘친 만큼만 실패하고, /profile은 모두 성공하며, 남은 세 대도 쓰러지지 않습니다.",
        ],
        note: {
          kind: "cost",
          text: "서버 한 대가 빠진 동안 /search 요청 일부는 바로 실패합니다. 그렇다면 호출하는 쪽이 아니라 과부하인 서버 쪽에서 막으면 어떨까요?",
        },
      },
      {
        keyword: "부하 차단",
        title: "과부하 서버가 일찍 거절하기",
        scene: SCENES.shed,
        body: [
          "Google SRE 책은 과부하 서버가 일찍, 싸게 실패해 스스로 요청을 거절하게 만들라고 합니다. 이것이 **부하 차단**입니다. 또 트래픽이 꾸준한 시스템이라면 큐를 스레드 풀 크기의 50% 이하로 짧게 두라고 권합니다.",
          "이 장면은 각 서버가 대기열 10건을 넘는 요청에 바로 503을 돌려주는 실행입니다. 남은 세 대가 쓰러지지 않고 넘친 요청만 실패합니다.",
        ],
        note: {
          kind: "cost",
          text: "거절한 만큼 /search가 실패합니다. 이 시뮬레이션에서는 서버 한 대가 빠진 동안 초당 20건입니다. 그렇다면 장애가 이미 번진 뒤에는 어떻게 멈출까요?",
        },
      },
      {
        keyword: "연쇄 장애",
        title: "번진 뒤에는 부하를 크게 줄이기",
        scene: SCENES.cut,
        body: [
          "Google SRE 책의 예에서 10,000 QPS에서 건강하던 서비스가 11,000 QPS에서 연쇄 장애에 빠지면 9,000 QPS로 줄여도 멈추지 않고, 서버 10%만 건강하면 약 1,000 QPS까지 줄여야 합니다.",
          "이 장면은 장애가 번진 14초에 /search를 60/s로 줄인 실행입니다. 줄인 지 5초 뒤 /search가 다시 모두 성공하고, 서버가 모두 헬스 체크를 통과하기까지는 조금 더 걸립니다. 이 시뮬레이션에서 남은 용량과 같은 120/s로 줄이면 /search가 다시 모두 성공하기까지 14.5초가 걸립니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Overload",
        gloss:
          "The load on a server exceeds what it can handle. The Google SRE book names it the most common cause of cascading failures.",
      },
      {
        term: "Health check",
        gloss:
          "A periodic check that a server can serve requests. A server that fails it is taken out of the load balancing.",
        slug: "health-check",
      },
      {
        term: "Cascading failure",
        gloss:
          "A failure that grows over time through positive feedback, as the failure of one part makes other parts more likely to fail.",
      },
      {
        term: "Retry budget",
        gloss: "A cap on retries per process, such as 60 per minute.",
        slug: "retry-budget",
      },
      {
        term: "Bulkhead",
        gloss:
          "Limits how many threads one dependency can use, so a slow dependency leaves threads for other requests.",
        slug: "bulkhead",
      },
      {
        term: "Load shedding",
        gloss: "An overloaded server rejects requests itself, so it fails early and cheaply.",
        slug: "load-shedding",
      },
    ],
    chapters: [
      {
        keyword: "Overload",
        title: "One server dies",
        scene: SCENES.start,
        body: [
          "A frontend spreads /search over four servers behind Envoy. In this simulation each server handles 40 requests per second, and /search arrives at 140 per second.",
          "At 2 s one server dies. The load on the other three passes their capacity of 120/s, and their queues start to grow. The Google SRE book names **overload** as the most common cause of cascading failures, and explains that when one replica fails, the load on the rest rises until all of them can fall.",
        ],
        note: {
          kind: "limit",
          text: "In this simulation a **health check** fails once the queue wait passes 0.5 s. A server with a long queue is pulled out by its health check while it can still work. So where does the pulled server's share go?",
        },
      },
      {
        keyword: "Cascading failure",
        title: "Health checks and threads spread it",
        scene: SCENES.spread,
        body: [
          "The Google SRE book defines a **cascading failure** as one that grows over time through positive feedback. A failed health check has much the same effect as a crash: the pulled server's share moves to the others, which slow down and are pulled too. In this simulation a server whose queue passes 120 runs out of memory, dies and comes back 8 s later.",
          "Waiting /search calls hold the frontend's 130 threads, and once threads run short even /profile, which never calls the backend, fails. In the Google SRE book's example, if 5% of requests never finish and the deadline is 100 seconds, 80.4% of frontend requests fail.",
        ],
        note: {
          kind: "limit",
          text: "A server that comes back while others are still down takes the whole load on a few machines and fails almost at once. In this simulation, with one retry (num_retries: 1), crashes keep coming after the first server is back at 10 s. So what if we retry less?",
        },
      },
      {
        keyword: "Retry budget",
        title: "Retry less",
        scene: SCENES.noRetry,
        body: [
          "The Google SRE book recommends limiting retries per request and keeping a per-process **retry budget**, such as 60 per minute. Envoy's num_retries defaults to 1.",
          "This scene sets num_retries to 0. Servers are still pulled out by health checks and /search still fails, but no other server crashes, and the cluster recovers after the first server is back.",
        ],
        note: {
          kind: "cost",
          text: "Until the dead server comes back, /search keeps failing. So what if slow calls couldn't hold the frontend's threads?",
        },
      },
      {
        keyword: "Bulkhead",
        title: "Cap waiting and concurrent requests",
        scene: SCENES.maxRequests,
        body: [
          "[Timeouts](timeout) and [deadline propagation](deadline-propagation) shorten how long a slow call holds resources, and a **bulkhead** limits how many threads one dependency can use. Envoy's max_requests caps concurrent requests to a cluster and defaults to 1024.",
          "This scene sets max_requests to 40. Requests over it fail at once and don't hold frontend threads. /search fails only by the overflow, /profile always succeeds, and the three remaining servers stay up.",
        ],
        note: {
          kind: "cost",
          text: "While one server is out, part of /search fails at once. So what if the overloaded server, not the caller, did the stopping?",
        },
      },
      {
        keyword: "Load shedding",
        title: "Overloaded servers reject early",
        scene: SCENES.shed,
        body: [
          "The Google SRE book says an overloaded server should fail early and cheaply by rejecting requests itself, which is **load shedding**, and that a system with steady traffic should keep its queue short, at most 50% of the thread pool size.",
          "In this scene each server answers 503 at once to requests past a queue of 10. The three remaining servers stay up and only the overflow fails.",
        ],
        note: {
          kind: "cost",
          text: "/search fails by as much as is rejected: in this simulation, 20 requests per second while one server is out. So how do we stop it once the failure has already spread?",
        },
      },
      {
        keyword: "Cascading failure",
        title: "Once it has spread, cut the load hard",
        scene: SCENES.cut,
        body: [
          "In the Google SRE book's example, a service healthy at 10,000 QPS that starts a cascading failure at 11,000 QPS doesn't stop at 9,000 QPS, and with only 10% of its servers healthy it has to go down to about 1,000 QPS.",
          "This scene cuts /search to 60/s at 14 s, after the failure has spread. 5 s after the cut every /search succeeds again, and it takes a little longer for all servers to pass their health checks. In this simulation, cutting to 120/s, the capacity left, takes 14.5 s until every /search succeeds again.",
        ],
      },
    ],
  },
};
