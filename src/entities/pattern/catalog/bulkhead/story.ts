import {
  BulkheadSimulation,
  HEALTHY,
  THUMBNAIL_SCENARIO,
  type SimulationParams,
} from "@/entities/pattern/catalog/bulkhead/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/bulkhead.tsv (guide.ts와 같은 주장만 씁니다)

/** One fixed run: inventory answers in about `slowLatencyMs` from `slowFromMs` to `slowToMs`. */
export interface BulkheadScene {
  readonly params: SimulationParams;
  readonly slowLatencyMs: number;
  readonly slowFromMs: number;
  readonly slowToMs: number;
  /** How long the run plays before its last frame holds. */
  readonly runMs: number;
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: BulkheadScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const scene = (params: Partial<SimulationParams>, slowLatencyMs = 3000): BulkheadScene => ({
  params: { ...THUMBNAIL_SCENARIO.base, ...params },
  slowLatencyMs,
  slowFromMs: 1000,
  slowToMs: 4500,
  runMs: 6500,
});

export const SCENES = {
  shared: scene({ isolation: "shared" }),
  sharedWait: scene({
    isolation: "shared",
    shared: { maxConcurrentCalls: 20, maxWaitDurationMs: 500 },
  }),
  split: scene({ isolation: "per-dependency" }),
  splitNoTimeout: scene({ isolation: "per-dependency", timeoutMs: 60_000 }, 60_000),
} as const satisfies Record<string, BulkheadScene>;

/** Replay step, as in the thumbnail. */
const STEP_MS = 50;

/** Replays `scene` from the start up to `ms`. */
export function replayScene(
  { params, slowLatencyMs, slowFromMs, slowToMs, runMs }: BulkheadScene,
  ms: number,
): BulkheadSimulation {
  const sim = new BulkheadSimulation(params);
  const until = Math.min(ms, runMs);
  while (sim.now + STEP_MS <= until) {
    const slow = sim.now >= slowFromMs && sim.now < slowToMs;
    sim.advance(STEP_MS, slow ? { slow: "inventory", slowLatencyMs } : HEALTHY);
  }
  return sim;
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "공용 풀",
        gloss:
          "여러 의존성 호출이 함께 쓰는 허가 묶음입니다. 호출은 응답이 오거나 타임아웃이 지날 때까지 허가를 쥡니다.",
      },
      {
        term: "커넥션 풀 고갈",
        gloss: "풀의 자리를 모두 쥔 호출이 놓지 않아, 새 호출이 자리를 얻지 못하는 상태입니다.",
        slug: "connection-pool-exhaustion",
      },
      {
        term: "maxWaitDuration",
        gloss:
          "Resilience4j 세마포어 격벽이 가득 찼을 때 호출이 허가를 기다리는 최대 시간입니다. 기본값은 0입니다.",
      },
      {
        term: "칸",
        gloss:
          "의존성 하나 몫으로 떼어 둔 풀입니다. 한 칸이 가득 차도 다른 칸의 호출은 거절되지 않습니다.",
      },
      {
        term: "타임아웃",
        gloss: "응답을 기다리는 시간의 상한입니다. 지나면 호출이 쥔 허가를 돌려줍니다.",
        slug: "timeout",
      },
    ],
    chapters: [
      {
        keyword: "공용 풀",
        title: "풀 하나를 함께 쓰기",
        scene: SCENES.shared,
        body: [
          "서비스는 inventory와 pricing을 초당 20회씩 부르고, 정상 응답은 약 50ms입니다. 두 의존성은 허가 20개짜리 **공용 풀** 하나를 함께 씁니다. 호출은 응답이 오거나 읽기 타임아웃 2초가 지날 때까지 허가를 쥡니다.",
          "1초부터 4.5초까지 inventory가 3초 걸려 응답합니다. inventory 호출은 타임아웃까지 허가를 쥐고, 풀이 가득 차면 새 호출은 바로 거절됩니다.",
        ],
        note: {
          kind: "limit",
          text: "느린 inventory가 허가를 모두 쥐어 pricing 호출도 거절됩니다. 이 시뮬레이션에서 pricing은 61번 거절됩니다. Azure 문서는 응답하지 않는 서비스 하나가 **커넥션 풀 고갈**을 일으키면 다른 서비스에도 요청을 보내지 못한다고 설명합니다. 그렇다면 풀이 가득 찼을 때 바로 거절하지 않고 잠시 기다리게 하면 어떨까요?",
        },
      },
      {
        keyword: "maxWaitDuration",
        title: "허가를 기다리게 하기",
        scene: SCENES.sharedWait,
        body: [
          "Resilience4j 세마포어 격벽은 풀이 가득 차면 **maxWaitDuration**(기본 0) 동안 기다린 뒤 __BulkheadFullException__으로 실패합니다. 이 장면은 같은 공용 풀에 maxWaitDuration 500ms를 줍니다.",
          "pricing 호출이 inventory 호출 뒤에서 허가를 기다립니다. 이 시뮬레이션에서 pricing 거절은 14번으로 줄지만, 받은 호출도 허가를 얻기까지 기다립니다.",
        ],
        note: {
          kind: "limit",
          text: "기다리는 동안 호출하는 쪽 스레드가 막힙니다. 허가는 여전히 느린 inventory 호출이 쥐고 있습니다. 그렇다면 inventory와 pricing이 허가를 함께 쓰지 않도록 풀을 나누면 어떨까요?",
        },
      },
      {
        keyword: "칸",
        title: "의존성마다 풀 나누기",
        scene: SCENES.split,
        body: [
          "Netflix Hystrix는 의존성마다 스레드 풀을 따로 둡니다. 이 장면은 inventory와 pricing에 maxConcurrentCalls 10짜리 풀을 하나씩 주고, maxWaitDuration은 0으로 둡니다. 의존성 하나 몫으로 떼어 둔 이 풀을 여기서는 **칸**이라고 부릅니다.",
          "같은 지연에서 inventory 풀만 가득 차고 inventory 호출만 거절됩니다. 이 시뮬레이션에서 pricing 거절은 0번이고, pricing 풀은 허가를 2개까지만 씁니다.",
        ],
        note: {
          kind: "cost",
          text: "칸마다 비어 있는 자리를 다른 칸이 쓰지 못합니다. Azure 문서는 덜 효율적인 자원 사용을 받아들일 수 없으면 이 패턴이 맞지 않는다고 합니다. Hystrix는 정상일 때 피크 초당 요청 수에 p99 지연(초)을 곱하고 여유를 더해 크기를 정하라고 합니다. 풀은 [부하를 버리는](load-shedding) 주된 도구이므로 가능한 작게 둡니다. 그런데 칸 안의 호출이 끝나지 않으면 그 칸은 어떻게 될까요?",
        },
      },
      {
        keyword: "타임아웃",
        title: "칸 안의 호출에도 타임아웃 걸기",
        scene: SCENES.splitNoTimeout,
        body: [
          "**타임아웃**이 없으면 멈춘 의존성이 자기 칸을 차지한 채 놓지 않습니다. 이 장면은 읽기 타임아웃을 60초로 늘리고, 1초부터 4.5초까지 inventory가 60초 걸려 응답하게 둡니다.",
          "inventory가 4.5초에 다시 빨라져도 inventory 풀은 가득 찬 채로 남고, 새 inventory 호출은 계속 거절됩니다. 앞 장의 2초 타임아웃에서는 느림이 끝나고 2초 안에 허가가 돌아옵니다.",
          "JVM은 스레드를 강제로 멈추지 못하고 interrupt만 보낼 수 있습니다. 그래서 Hystrix는 HTTP 클라이언트의 연결과 읽기 타임아웃을 꼭 설정하라고 합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Shared pool",
        gloss:
          "One set of permits that calls to several dependencies use together. A call holds its permit until the answer comes or the timeout passes.",
      },
      {
        term: "Connection pool exhaustion",
        gloss:
          "Calls hold every place in the pool and don't let go, so new calls can't get one.",
        slug: "connection-pool-exhaustion",
      },
      {
        term: "maxWaitDuration",
        gloss:
          "How long a call waits for a permit when a Resilience4j semaphore bulkhead is full. It defaults to 0.",
      },
      {
        term: "Partition",
        gloss:
          "A pool set apart for one dependency. When one partition is full, calls in the others are not rejected.",
      },
      {
        term: "Timeout",
        gloss: "An upper limit on how long to wait for an answer. Once it passes, the call gives its permit back.",
        slug: "timeout",
      },
    ],
    chapters: [
      {
        keyword: "Shared pool",
        title: "One shared pool",
        scene: SCENES.shared,
        body: [
          "The service calls inventory and pricing 20 times a second each, and healthy answers take about 50 ms. Both dependencies use one **shared pool** of 20 permits. A call holds its permit until the answer comes or the 2 s read timeout passes.",
          "From 1 s to 4.5 s inventory takes 3 s to answer. Its calls hold their permits until the timeout, and once the pool is full new calls are rejected at once.",
        ],
        note: {
          kind: "limit",
          text: "Slow inventory holds every permit, so pricing calls are rejected too. In this simulation pricing is rejected 61 times. The Azure docs explain that when one unresponsive service causes **connection pool exhaustion**, requests to other services can't be sent either. So what if a call waited a moment instead of being rejected at once when the pool is full?",
        },
      },
      {
        keyword: "maxWaitDuration",
        title: "Let calls wait for a permit",
        scene: SCENES.sharedWait,
        body: [
          "When the pool is full, a Resilience4j semaphore bulkhead waits for **maxWaitDuration** (default 0), then fails with __BulkheadFullException__. This scene gives the same shared pool a maxWaitDuration of 500 ms.",
          "pricing calls wait for permits behind inventory calls. In this simulation pricing rejections fall to 14, but the calls that get in wait for their permit first.",
        ],
        note: {
          kind: "limit",
          text: "The calling thread is blocked while it waits. The permits are still held by slow inventory calls. So what if the pool were split, so inventory and pricing don't share permits?",
        },
      },
      {
        keyword: "Partition",
        title: "A pool per dependency",
        scene: SCENES.split,
        body: [
          "Netflix Hystrix keeps a separate thread pool for each dependency. This scene gives inventory and pricing a pool of maxConcurrentCalls 10 each, with maxWaitDuration 0. A pool set apart for one dependency is called a **partition** here.",
          "With the same slowdown only the inventory pool fills, and only inventory calls are rejected. In this simulation pricing is never rejected, and its pool uses at most 2 permits.",
        ],
        note: {
          kind: "cost",
          text: "Free places in one partition can't be used by another. The Azure docs say the pattern doesn't fit when less efficient use of resources is not acceptable. Hystrix sizes a pool as the healthy peak requests per second times the p99 latency in seconds, plus some room. The pool is the main tool for [shedding load](load-shedding), so keep it as small as possible. But what happens to a partition when the calls inside it never end?",
        },
      },
      {
        keyword: "Timeout",
        title: "Time out calls inside the partition too",
        scene: SCENES.splitNoTimeout,
        body: [
          "Without a **timeout**, a stuck dependency keeps its partition taken. This scene raises the read timeout to 60 s and has inventory take 60 s to answer from 1 s to 4.5 s.",
          "Even after inventory is fast again at 4.5 s, its pool stays full and new inventory calls are still rejected. With the 2 s timeout of the last chapter, permits come back within 2 s after the slowdown ends.",
          "The JVM can't force a thread to stop; it can only send an interrupt. So Hystrix says to always set the HTTP client's connect and read timeouts.",
        ],
      },
    ],
  },
};
