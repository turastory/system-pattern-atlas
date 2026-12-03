import {
  BACKEND,
  RECOVERY,
  REJECT_COST,
  SHORT_WINDOW,
  SURGE,
  ThrottleRun,
  type BackendPhase,
  type SimulationParams,
} from "@/entities/pattern/catalog/adaptive-throttling/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/adaptive-throttling.tsv

/** What a scene row is called on the stage (copy.ts names each). */
export type RowLabel = "none" | "k2" | "k11";

export interface SceneRow {
  readonly label: RowLabel;
  readonly params: SimulationParams;
}

/** What the ending reports. */
export type SceneOutcome =
  /** Each row's accepts and backend rejections per second over [fromMs, toMs). */
  | { readonly kind: "rates"; readonly fromMs: number; readonly toMs: number }
  /** How long after `fromMs` each row's accepts reach 95% of `rps`. */
  | { readonly kind: "recovery"; readonly fromMs: number; readonly rps: number };

/** One fixed run per row, all with the same load and backend. */
export interface ThrottleScene {
  readonly rows: readonly SceneRow[];
  readonly runMs: number;
  /** Top of the rate charts, requests per second. */
  readonly rateMax: number;
  readonly outcome: SceneOutcome;
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: ThrottleScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const SEED = 7;

const row = (
  label: RowLabel,
  backend: readonly BackendPhase[],
  runMs: number,
  k?: number,
): SceneRow => ({
  label,
  params: {
    load: SURGE,
    backend,
    rejectCost: REJECT_COST,
    ...(k === undefined ? {} : { throttle: { k, ...SHORT_WINDOW } }),
    runMs,
    seed: SEED,
  },
});

export const SCENES = {
  none: {
    rows: [row("none", BACKEND, 5000)],
    runMs: 5000,
    rateMax: 300,
    outcome: { kind: "rates", fromMs: 3000, toMs: 5000 },
  },
  throttle: {
    rows: [row("none", BACKEND, 5000), row("k2", BACKEND, 5000, 2)],
    runMs: 5000,
    rateMax: 300,
    outcome: { kind: "rates", fromMs: 3000, toMs: 5000 },
  },
  k: {
    rows: [row("k2", BACKEND, 5000, 2), row("k11", BACKEND, 5000, 1.1)],
    runMs: 5000,
    rateMax: 300,
    outcome: { kind: "rates", fromMs: 3000, toMs: 5000 },
  },
  recovery: {
    rows: [row("k2", RECOVERY, 6500, 2), row("k11", RECOVERY, 6500, 1.1)],
    runMs: 6500,
    rateMax: 300,
    outcome: { kind: "recovery", fromMs: 3000, rps: 300 },
  },
} as const satisfies Record<string, ThrottleScene>;

/** The scene's rows as runs; every decision is made up front. */
export function sceneRuns(scene: ThrottleScene): ThrottleRun[] {
  return scene.rows.map((r) => new ThrottleRun(r.params));
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "거절 비용",
        gloss:
          "백엔드가 요청을 거절하는 데 쓰는 자원입니다. 보통 처리보다 싸지만 0은 아니고, 처리와 거의 같은 요청도 있습니다. 거절이 많으면 그것만으로 과부하될 수 있습니다.",
      },
      {
        term: "서킷 브레이커",
        gloss: "실패가 이어지는 대상을 잠시 호출하지 않고 바로 실패시키는 방식입니다.",
        slug: "circuit-breaker",
      },
      {
        term: "적응형 스로틀링",
        gloss:
          "클라이언트가 최근 요청 수(requests)와 백엔드가 받아 준 수(accepts)를 세어, 보내기 전에 확률적으로 요청을 버리는 방식입니다.",
      },
      {
        term: "K",
        gloss:
          "accepts에 곱하는 배수입니다. requests가 K x accepts를 넘으면 클라이언트가 버리기 시작합니다.",
      },
      {
        term: "회복 전파",
        gloss:
          "백엔드가 다시 요청을 받기 시작한 것을 클라이언트들이 알아채기까지 걸리는 시간입니다.",
      },
      {
        term: "재시도 예산",
        gloss: "재시도가 전체 요청에서 차지할 수 있는 비율의 상한입니다.",
        slug: "retry-budget",
      },
    ],
    chapters: [
      {
        keyword: "거절 비용",
        title: "백엔드가 모두 거절하기",
        scene: SCENES.none,
        body: [
          "과부하된 백엔드는 처리하지 못하는 요청을 빨리 거절합니다. 거절이 처리보다 훨씬 싸다는 가정입니다. Google SRE 책은 이 가정이 모든 서비스에 맞지는 않는다고 말합니다. RAM 조회 하나로 끝나는 요청은 거절하는 비용이 처리하는 비용과 거의 같습니다.",
          "이 장면의 백엔드는 초당 100건을 처리할 수 있고, 거절 하나에 처리 하나의 1/4만큼 자원을 씁니다. 클라이언트는 초당 80건을 보내다가 1초부터 300건을 보냅니다.",
        ],
        note: {
          kind: "limit",
          text: "이 시뮬레이션에서 백엔드는 초당 267건을 거절하느라 34건만 처리합니다. SRE 책은 거절이 많으면 CPU 대부분을 거절에만 쓰면서도 과부하될 수 있다고 말합니다. **서킷 브레이커**는 호출을 통째로 끊습니다. 모두 끊지 않고, 거절되는 만큼만 클라이언트가 미리 버리면 어떨까요?",
        },
      },
      {
        keyword: "적응형 스로틀링",
        title: "requests와 accepts로 미리 버리기",
        scene: SCENES.throttle,
        body: [
          "Google은 이것을 **적응형 스로틀링**이라고 부릅니다. 각 클라이언트는 최근 2분 동안 애플리케이션이 시도한 요청 수 __requests__와 백엔드가 받아 준 수 __accepts__를 셉니다. 평소에는 둘이 같습니다. requests가 accepts의 K배를 넘으면, 새 요청을 확률 max(0, (requests - K x accepts) / (requests + 1))로 네트워크에 보내기 전에 버립니다.",
          "클라이언트가 버린 요청도 requests에 들어가므로, 백엔드가 받아 주는 양보다 많이 시도할수록 버릴 확률이 오릅니다. 판단은 클라이언트의 로컬 정보만으로 하므로 다른 의존성이나 지연이 붙지 않습니다.",
          "이 시뮬레이션은 2분 창을 2초로 줄이고 K = 2를 씁니다. 300건 중 144건을 클라이언트가 버리고, 백엔드는 초당 82건을 처리하고 75건을 거절합니다.",
        ],
        note: {
          kind: "cost",
          text: "K = 2이면 백엔드는 처리하는 요청 하나마다 거절도 하나 합니다. SRE 책은 큰 과부하에서도 이 비율로 요청이 안정된다고 말합니다. 처리 비용과 거절 비용이 비슷한 서비스에서는 백엔드 자원의 절반 가까이가 거절에 쓰입니다. 그렇다면 K를 낮추면 어떨까요?",
        },
      },
      {
        keyword: "K",
        title: "K를 낮춰 백엔드 거절 줄이기",
        scene: SCENES.k,
        body: [
          "**K**를 낮추면 클라이언트가 더 일찍, 더 많이 버립니다. SRE 책의 예로 K를 1.1로 두면 백엔드는 받아 주는 요청 10개마다 하나만 거절합니다. K를 높이면 덜 버립니다.",
          "Envoy __admission_control__ 필터는 같은 식을 성공률로 씁니다. sr_threshold로 나눈 성공 수를 K x accepts 자리에 쓰므로, aggression이 1이면 식에서 sr_threshold 50%가 K = 2입니다. aggression으로 확률 곡선을 바꾸고, max_rejection_probability로 상한을 둡니다. 다만 Envoy는 필터가 거절한 요청을 요청 수에 넣지 않습니다. 책은 로컬에서 거절한 요청도 requests에 넣으므로, 같은 값에서도 버리는 양이 다릅니다.",
          "이 시뮬레이션의 난수 시드 7에서 K = 1.1이면 백엔드는 초당 98건을 처리하고 2건만 거절합니다. K = 2는 82건을 처리하고 75건을 거절합니다.",
          "이 결과는 시드에 따라 다릅니다. 시드를 1부터 12까지 바꾸면 K = 2는 매번 초당 79건에서 85건을 처리합니다. K = 1.1은 시드 3과 12에서 accepts가 무너져 3초부터 5초까지 초당 20건 이하만 처리합니다.",
        ],
        note: {
          kind: "cost",
          text: "그래도 SRE 책은 보통 K = 2를 고릅니다. 백엔드에 거절될 요청을 더 보내 자원을 더 쓰지만, 백엔드 상태가 클라이언트에 더 빨리 전해지기 때문입니다. 백엔드가 회복하면 어떻게 될까요?",
        },
      },
      {
        keyword: "회복 전파",
        title: "백엔드가 회복할 때",
        scene: SCENES.recovery,
        body: [
          "SRE 책은 K가 클수록 백엔드가 거절을 멈췄을 때 모든 클라이언트가 그 변화를 알아채기까지의 시간이 짧다고 말합니다. 이 시뮬레이션에서 백엔드에 닿는 요청은 2초 창 안 accepts의 K배 근처에 묶입니다. 그래서 백엔드가 회복해도 accepts가 늘어나는 속도는 K가 정합니다.",
          "이 장면에서는 3초에 백엔드가 초당 400건을 처리할 수 있게 됩니다. 이 시뮬레이션의 시드 7에서 K = 2는 1.28초 만에 초당 300건의 95%를 처리하고, K = 1.1은 3.5초 뒤에도 초당 98건을 처리합니다. 시드를 1부터 12까지 바꿔도 K = 2는 1.5초 안에 이 수준에 닿고, K = 1.1은 3.5초 안에 닿지 못합니다.",
        ],
        note: {
          kind: "cost",
          text: "요청을 아주 드물게 보내는 클라이언트에는 잘 맞지 않습니다. 각 클라이언트가 보는 백엔드 상태가 크게 줄기 때문입니다. Google은 요청 중요도마다 통계를 따로 두고, 재시도에는 클라이언트별 **재시도 예산**을 따로 둡니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Cost of rejecting",
        gloss:
          "What the backend spends to turn a request away. It is usually less than processing it but never zero, and for some requests about the same. Many rejections alone can overload a backend.",
      },
      {
        term: "Circuit breaker",
        gloss: "Failing calls at once, for a while, to a target that keeps failing.",
        slug: "circuit-breaker",
      },
      {
        term: "Adaptive throttling",
        gloss:
          "The client counts its recent requests and the backend's accepts, and drops new requests with a probability before sending them.",
      },
      {
        term: "K",
        gloss:
          "The multiplier on accepts. Once requests exceed K x accepts, the client starts rejecting locally.",
      },
      {
        term: "Recovery propagation",
        gloss:
          "How long it takes clients to notice that the backend has started accepting requests again.",
      },
      {
        term: "Retry budget",
        gloss: "A cap on the share of all requests that retries may take.",
        slug: "retry-budget",
      },
    ],
    chapters: [
      {
        keyword: "Cost of rejecting",
        title: "Let the backend reject everything",
        scene: SCENES.none,
        body: [
          "An overloaded backend rejects the requests it can't process, quickly. That assumes rejecting is much cheaper than processing. The Google SRE book says this doesn't hold for every service. For a request that needs a simple RAM lookup, rejecting is almost as expensive as running it.",
          "The backend in this scene can process 100 requests per second, and rejecting one takes a quarter of what processing one takes. The client sends 80 per second, then 300 per second from 1 s.",
        ],
        note: {
          kind: "limit",
          text: "In this simulation the backend rejects 267 per second and processes only 34. The SRE book says a backend can become overloaded even though the vast majority of its CPU is spent just rejecting requests. A **circuit breaker** cuts the calls off altogether. What if, instead, the client dropped only as many as would be rejected?",
        },
      },
      {
        keyword: "Adaptive throttling",
        title: "Drop early from requests and accepts",
        scene: SCENES.throttle,
        body: [
          "Google calls this **adaptive throttling**. Each client keeps, for the last two minutes, __requests__, the requests the application attempted, and __accepts__, the requests the backend accepted. Normally the two are equal. Once requests exceed K times accepts, a new request is rejected before it reaches the network with probability max(0, (requests - K x accepts) / (requests + 1)).",
          "Requests the client rejects still count in requests, so the more the client attempts beyond what the backend accepts, the higher the probability. The decision uses only the client's local information, with no extra dependency or latency.",
          "This simulation shortens the two-minute window to 2 s and uses K = 2. The client drops 144 of the 300 per second; the backend processes 82 and rejects 75.",
        ],
        note: {
          kind: "cost",
          text: "With K = 2 the backend rejects one request for each request it processes. The SRE book says this leads to stable request rates even in large overloads. For a service where processing and rejecting cost about the same, close to half the backend's resources go to rejecting. So what if K were lower?",
        },
      },
      {
        keyword: "K",
        title: "Lower K to cut the backend's rejections",
        scene: SCENES.k,
        body: [
          "A lower **K** makes the client drop earlier and more. In the SRE book's example, K = 1.1 means the backend rejects only one request for every 10 it accepts. A higher K drops less.",
          "Envoy's __admission_control__ filter uses the same formula on success rate. Successes divided by sr_threshold take the place of K x accepts, so with aggression at 1 an sr_threshold of 50% is K = 2 in the formula. aggression reshapes the probability curve and max_rejection_probability caps it. Envoy, however, does not count the requests the filter rejects. The book counts locally rejected requests in requests, so the same values drop a different amount.",
          "In this simulation with random seed 7, with K = 1.1 the backend processes 98 per second and rejects 2. With K = 2 it processes 82 and rejects 75.",
          "These results depend on the seed. Across seeds 1 to 12, K = 2 processes 79 to 85 per second every time. With K = 1.1, at seeds 3 and 12 the accepts collapse, and the backend processes 20 per second or fewer from 3 s to 5 s.",
        ],
        note: {
          kind: "cost",
          text: "Even so, the SRE book generally prefers K = 2. Letting more requests reach the backend than it will accept wastes backend resources, but it also speeds up how state travels from the backend to the clients. What happens when the backend recovers?",
        },
      },
      {
        keyword: "Recovery propagation",
        title: "When the backend recovers",
        scene: SCENES.recovery,
        body: [
          "The SRE book says that with a larger K, when the backend stops rejecting traffic, the delay until all clients detect the change is shorter. In this simulation the requests that reach the backend stay near K times the accepts in the 2 s window. So after the backend recovers, K sets how fast the accepts can grow.",
          "In this scene the backend can process 400 per second again from 3 s. In this simulation with seed 7, K = 2 reaches 95% of the 300 per second in 1.28 s, and K = 1.1 still processes 98 per second 3.5 s later. Across seeds 1 to 12, K = 2 gets there within 1.5 s and K = 1.1 does not within 3.5 s.",
        ],
        note: {
          kind: "cost",
          text: "It does not work well for clients that send requests only very sporadically, because each client's view of the backend's state shrinks drastically. Google keeps separate statistics per request criticality, and caps retries with a per-client **retry budget**.",
        },
      },
    ],
  },
};
