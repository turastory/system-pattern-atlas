import {
  rateAt,
  RateLimitingSimulation,
  THUMBNAIL_SCENARIO,
  type Algorithm,
  type Segment,
  type SimulationParams,
} from "@/entities/pattern/catalog/rate-limiting/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/rate-limiting.tsv (guide.ts와 같은 주장만 씁니다)

/** One limiter drawn as a row: the algorithm of one Envoy instance's run. */
export interface SceneRow {
  /** Index into `runs`. */
  readonly run: number;
  readonly algorithm: Algorithm;
}

/**
 * One fixed run: the client's requests are split evenly over `runs` (one per Envoy instance, all
 * with the same limits), and the scene draws the limiters in `rows`.
 */
export interface RateScene {
  readonly runs: readonly SimulationParams[];
  readonly rows: readonly SceneRow[];
  /** How long the run plays before its last frame holds. */
  readonly runMs: number;
  /** What the ending reports: each row's share of the burst, or what passed in the last second. */
  readonly outcome: "burst" | "last-second";
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The fixed run the chapter's animation loops. */
  readonly scene: RateScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const LIMITS = {
  tokenBucket: THUMBNAIL_SCENARIO.base.tokenBucket,
  window: THUMBNAIL_SCENARIO.base.window,
} as const;

/** The thumbnail's burst: 40/s for 0.5 s across the 2 s window boundary. */
export const BURST = { fromMs: 1750, toMs: 2250, rps: 40 } as const;
const BASE_RPS = 2;

const withBurst = (after: readonly Segment[] = []): Segment[] => [
  { fromMs: 0, rps: BASE_RPS },
  { fromMs: BURST.fromMs, rps: BURST.rps },
  { fromMs: BURST.toMs, rps: BASE_RPS },
  ...after,
];

const single = (schedule: readonly Segment[]): SimulationParams => ({ ...LIMITS, schedule });

/** The client's rate across every instance at `ms`. */
export function clientRate(scene: RateScene, ms: number): number {
  return scene.runs.reduce((sum, run) => sum + rateAt(run.schedule, ms), 0);
}

const SCENES = {
  fixed: {
    runs: [single(withBurst())],
    rows: [{ run: 0, algorithm: "fixed-window" }],
    runMs: 3500,
    outcome: "burst",
  },
  sliding: {
    runs: [single(withBurst())],
    rows: [
      { run: 0, algorithm: "fixed-window" },
      { run: 0, algorithm: "sliding-window" },
    ],
    runMs: 3500,
    outcome: "burst",
  },
  bucket: {
    runs: [single(withBurst([{ fromMs: 3000, rps: 20 }]))],
    rows: [
      { run: 0, algorithm: "token-bucket" },
      { run: 0, algorithm: "fixed-window" },
    ],
    runMs: 4500,
    outcome: "burst",
  },
  instances: {
    runs: [0, 1].map(() =>
      single([
        { fromMs: 0, rps: BASE_RPS / 2 },
        { fromMs: 500, rps: 10 },
      ]),
    ),
    rows: [
      { run: 0, algorithm: "token-bucket" },
      { run: 1, algorithm: "token-bucket" },
    ],
    runMs: 3500,
    outcome: "last-second",
  },
} as const satisfies Record<string, RateScene>;

/** Replay step, as in the thumbnail. */
const STEP_MS = 50;

export interface Tally {
  sent: number;
  allowed: number;
}

/**
 * The scene's runs moved forward in the thumbnail's 50 ms steps, counting each row's share of
 * the burst. Starts over when asked for an earlier time, so a looping scene costs a few ticks a
 * frame.
 */
export class SceneReplay {
  sims: RateLimitingSimulation[] = [];
  /** Per row: requests that arrived during the burst, and how many the row's limiter let through. */
  burst: Tally[] = [];
  private seen: number[] = [];

  constructor(readonly scene: RateScene) {
    this.reset();
  }

  at(ms: number): this {
    const target = Math.floor(Math.min(ms, this.scene.runMs) / STEP_MS) * STEP_MS;
    if ((this.sims[0]?.now ?? 0) > target) this.reset();
    while ((this.sims[0]?.now ?? Infinity) + STEP_MS <= target) this.step();
    return this;
  }

  /** Requests let through in the last second, over every run (a run counts once). */
  lastSecond(): { allowed: number; rejected: number } {
    let allowed = 0;
    let rejected = 0;
    this.scene.runs.forEach((_, index) => {
      const sim = this.sims[index];
      const row = this.scene.rows.find((r) => r.run === index);
      if (!sim || !row) return;
      for (const arrival of sim.recent) {
        if (arrival.at <= sim.now - 1000) continue;
        if (arrival.allowed[row.algorithm]) allowed += 1;
        else rejected += 1;
      }
    });
    return { allowed, rejected };
  }

  private reset(): void {
    this.sims = this.scene.runs.map((params) => new RateLimitingSimulation(params));
    this.burst = this.scene.rows.map(() => ({ sent: 0, allowed: 0 }));
    this.seen = this.scene.runs.map(() => 0);
  }

  private step(): void {
    this.sims.forEach((sim, index) => {
      sim.advance(STEP_MS);
      const fresh = sim.recent.filter((arrival) => arrival.id > (this.seen[index] ?? 0));
      this.seen[index] = sim.recent.at(-1)?.id ?? this.seen[index] ?? 0;
      for (const arrival of fresh) {
        if (arrival.at < BURST.fromMs || arrival.at >= BURST.toMs) continue;
        this.scene.rows.forEach((row, r) => {
          const tally = this.burst[r];
          if (row.run !== index || !tally) return;
          tally.sent += 1;
          if (arrival.allowed[row.algorithm]) tally.allowed += 1;
        });
      }
    });
  }
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "고정 윈도",
        gloss:
          "창마다 카운터 하나를 두고, 한도를 넘는 요청은 다음 창이 시작될 때까지 거절하는 방식입니다.",
      },
      {
        term: "슬라이딩 윈도 카운터",
        gloss: "직전 창의 수에 아직 겹치는 비율을 곱해 현재 창의 수에 더하는 근사 방식입니다.",
        slug: "sliding-window",
      },
      {
        term: "토큰 버킷",
        gloss:
          "일정 속도로 토큰이 차는 버킷에서 요청마다 토큰 하나를 쓰는 방식입니다. 버킷 크기만큼 몰림을 허용합니다.",
        slug: "token-bucket",
      },
      {
        term: "로컬 한도",
        gloss: "인스턴스가 저마다 따로 세는 한도입니다. 인스턴스 수만큼 커집니다.",
      },
      {
        term: "전역 한도",
        gloss: "모든 인스턴스가 외부 서비스 하나에 물어 함께 세는 한도입니다.",
      },
    ],
    chapters: [
      {
        keyword: "고정 윈도",
        title: "창마다 요청 세기",
        scene: SCENES.fixed,
        body: [
          "레이트 리밋은 클라이언트마다 정해진 시간당 요청 수에 상한을 두고, 넘는 요청은 429로 거절합니다. 가장 단순한 방법은 **고정 윈도**입니다. 창마다 카운터 하나를 두고, 한도를 넘는 요청은 다음 창이 시작될 때까지 거절합니다.",
          "envoyproxy/ratelimit은 Unix epoch에 맞춘 고정 창(second, minute, hour, day)마다 __requests_per_unit__을 셉니다. 이 시뮬레이션은 1초 창에 10건을 한도로 둡니다. 클라이언트는 초당 2건을 보내다가 2초 경계 앞뒤 0.5초 동안 초당 40건을 몰아 보냅니다.",
        ],
        note: {
          kind: "limit",
          text: "경계 직전과 직후에 한도를 한 번씩 쓰면 짧은 시간에 최대 2배까지 통과합니다. 이 시뮬레이션에서 경계에 걸친 20건 중 18건이 통과합니다. 그렇다면 현재 창을 셀 때 직전 창의 요청도 함께 따지면 어떨까요?",
        },
      },
      {
        keyword: "슬라이딩 윈도 카운터",
        title: "직전 창을 겹친 만큼 더하기",
        scene: SCENES.sliding,
        body: [
          "Cloudflare의 **슬라이딩 윈도 카운터**는 직전 창의 수에 아직 겹치는 비율을 곱해 현재 창의 수에 더합니다. 카운터마다 숫자 두 개만 둡니다.",
          "같은 몰림에서 이 시뮬레이션의 슬라이딩 윈도 카운터는 20건 중 10건을 통과시킵니다. 고정 윈도는 18건입니다. 이 시뮬레이션은 이 요청까지 더한 추정치가 한도 안일 때만 받습니다.",
        ],
        note: {
          kind: "cost",
          text: "직전 창의 요청이 고르게 왔다고 가정하는 근사입니다. Cloudflare의 4억 건 분석에서 잘못 허용하거나 막은 요청은 0.003%였습니다. 그렇다면 창으로 세지 않고, 일정 속도로 쌓이는 몫을 요청마다 꺼내 쓰게 하면 어떨까요? 이 방식이 **토큰 버킷**입니다.",
        },
      },
      {
        keyword: "토큰 버킷",
        title: "버킷에 모아 둔 만큼 보내기",
        scene: SCENES.bucket,
        body: [
          "토큰 버킷은 가득 찬 채 시작하고 일정 속도로 다시 찹니다. 요청 하나가 토큰 하나를 씁니다. Envoy v1.36의 __local_ratelimit__은 tokens_per_fill / fill_interval 속도로 토큰을 연속해서 채웁니다. Go의 golang.org/x/time/rate도 크기 b, 초당 r개의 토큰 버킷입니다.",
          "이 시뮬레이션(초당 10, max_tokens 10)에서 같은 몰림 20건 중 토큰 버킷은 14건을 통과시킵니다. 3초부터 클라이언트가 초당 20건을 보내면 토큰 버킷은 100ms마다 1건씩 고르게 통과시킵니다. 고정 윈도는 매초 앞쪽 0.5초에 10건을 통과시키고 나머지를 거절합니다.",
        ],
        note: {
          kind: "cost",
          text: "쉬던 클라이언트의 몰림을 버킷 크기만큼 허용합니다. 길이 T인 어느 구간에서든 최대 max_tokens + 속도 x T까지 통과합니다. 지금까지는 버킷 하나가 모든 요청을 셌습니다. 요청을 받는 인스턴스가 여러 개라면 한도는 어떻게 될까요?",
        },
      },
      {
        keyword: "로컬 한도",
        title: "인스턴스마다 따로 세기",
        scene: SCENES.instances,
        body: [
          "**로컬 한도**는 인스턴스 수만큼 커집니다. Envoy local_ratelimit 버킷은 기본으로 Envoy 프로세스마다 하나라, Envoy가 N개면 한 클라이언트가 최대 N배를 보냅니다.",
          "이 시뮬레이션은 같은 설정(초당 10, max_tokens 10)의 Envoy 2개 앞에서 클라이언트가 초당 20건을 반씩 나눠 보냅니다. 두 버킷 모두 거절하지 않아, 한도의 2배인 초당 20건이 통과합니다.",
          "**전역 한도**는 Envoy ratelimit 필터가 외부 gRPC 서비스(참조 구현 envoyproxy/ratelimit, Redis 사용)에 묻습니다. Envoy 문서는 로컬 한도를 앞에 두어 큰 몰림을 먼저 흡수하고 전역 서비스의 부하를 줄이라고 권합니다.",
        ],
        note: {
          kind: "cost",
          text: "전역 서비스 호출의 기본 타임아웃은 20ms입니다. 호출이 실패하면 __failure_mode_deny__를 켜지 않는 한 요청을 통과시킵니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Fixed window",
        gloss:
          "One counter per window; requests over the limit are rejected until the next window starts.",
      },
      {
        term: "Sliding window counter",
        gloss:
          "An approximation that adds the previous window's count, weighted by how much of it still overlaps, to the current window's count.",
        slug: "sliding-window",
      },
      {
        term: "Token bucket",
        gloss:
          "A bucket that refills with tokens at a steady rate, where each request takes one token. It allows bursts up to the bucket size.",
        slug: "token-bucket",
      },
      {
        term: "Local limit",
        gloss: "A limit each instance counts on its own. It grows with the number of instances.",
      },
      {
        term: "Global limit",
        gloss: "A limit all instances count together by asking one external service.",
      },
    ],
    chapters: [
      {
        keyword: "Fixed window",
        title: "Count per window",
        scene: SCENES.fixed,
        body: [
          "Rate limiting caps each client's requests per period and rejects requests over it with 429. The simplest way is a **fixed window**. It keeps one counter per window and rejects requests over the limit until the next window starts.",
          "The envoyproxy/ratelimit service counts __requests_per_unit__ in fixed windows (second, minute, hour, day) aligned to the Unix epoch. This simulation allows 10 requests per 1 s window. The client sends 2 requests per second, then 40 per second for 0.5 s across the 2 s boundary.",
        ],
        note: {
          kind: "limit",
          text: "A client can spend the limit just before and just after a boundary, getting up to twice the limit through in a short time. In this simulation 18 of the 20 requests straddling the boundary get through. So what if counting the current window also took the previous window's requests into account?",
        },
      },
      {
        keyword: "Sliding window counter",
        title: "Add the overlapping share of the last window",
        scene: SCENES.sliding,
        body: [
          "Cloudflare's **sliding window counter** adds the previous window's count, weighted by how much of it still overlaps, to the current window's count. It keeps just two numbers per counter.",
          "On the same burst, the sliding window counter in this simulation lets 10 of 20 through. The fixed window lets 18 through. This simulation takes a request only while the estimate, the request included, stays within the limit.",
        ],
        note: {
          kind: "cost",
          text: "It is an approximation that assumes the previous window's requests came evenly. In Cloudflare's analysis of 400 million requests, 0.003% were wrongly allowed or limited. So what if there were no windows at all, and each request took from an allowance that builds up at a steady rate? That is the **token bucket**.",
        },
      },
      {
        keyword: "Token bucket",
        title: "Send what the bucket has saved",
        scene: SCENES.bucket,
        body: [
          "A token bucket starts full and refills at a steady rate. Each request takes one token. Envoy v1.36 __local_ratelimit__ refills tokens continuously at tokens_per_fill / fill_interval. Go's golang.org/x/time/rate is a token bucket of size b refilled at r tokens per second.",
          "In this simulation (10 per second, max_tokens 10), the token bucket lets 14 of the same 20-request burst through. When the client sends 20 per second from 3 s on, the token bucket lets 1 through every 100 ms. The fixed window lets 10 through in the first 0.5 s of each second and rejects the rest.",
        ],
        note: {
          kind: "cost",
          text: "An idle client can burst up to the bucket size. Over any span T, at most max_tokens + rate x T requests get through. So far one bucket has counted every request. What happens to the limit when several instances take requests?",
        },
      },
      {
        keyword: "Local limit",
        title: "Each instance counts on its own",
        scene: SCENES.instances,
        body: [
          "A **local limit** grows with the number of instances. An Envoy local_ratelimit bucket is per Envoy process by default, so with N Envoys a client can send up to N times the limit.",
          "In this simulation the client sends 20 requests per second, split evenly over 2 Envoys with the same settings (10 per second, max_tokens 10). Neither bucket rejects anything, so 20 per second get through, twice the limit.",
          "For a **global limit**, the Envoy ratelimit filter asks an external gRPC service (reference implementation envoyproxy/ratelimit, backed by Redis). The Envoy docs suggest a local limit in front to absorb large bursts and reduce load on the global service.",
        ],
        note: {
          kind: "cost",
          text: "The call to the global service times out after 20 ms by default. If it fails, the request goes through unless __failure_mode_deny__ is set.",
        },
      },
    ],
  },
};
