import {
  BURST_SCHEDULE,
  LeakyBucketRun,
  LIMIT,
  type Schedule,
  type SimulationParams,
} from "@/entities/pattern/catalog/leaky-bucket/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/leaky-bucket.tsv

/** What a scene row is called on the stage (copy.ts names each). */
export type RowLabel = "queue" | "meter" | "gcra" | "token" | "delayed" | "nodelay" | "delay2";

export interface SceneRow {
  readonly label: RowLabel;
  readonly params: SimulationParams;
}

/** One fixed run: every row gets the same schedule. */
export interface LeakyScene {
  readonly schedule: Schedule;
  readonly rows: readonly SceneRow[];
  readonly runMs: number;
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: LeakyScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const row = (
  label: RowLabel,
  algorithm: SimulationParams["algorithm"],
  extra: Partial<SimulationParams> = {},
): SceneRow => ({ label, params: { algorithm, ...LIMIT, schedule: BURST_SCHEDULE, ...extra } });

export const SCENES = {
  queue: { schedule: BURST_SCHEDULE, rows: [row("queue", "queue")], runMs: 3000 },
  meter: {
    schedule: BURST_SCHEDULE,
    rows: [row("queue", "queue"), row("meter", "meter")],
    runMs: 3000,
  },
  gcra: {
    schedule: BURST_SCHEDULE,
    rows: [row("gcra", "gcra"), row("token", "token")],
    runMs: 3000,
  },
  nginx: {
    schedule: BURST_SCHEDULE,
    rows: [
      row("delayed", "nginx"),
      row("nodelay", "nginx", { delay: "nodelay" }),
      row("delay2", "nginx", { delay: 2 }),
    ],
    runMs: 3000,
  },
} as const satisfies Record<string, LeakyScene>;

export function sceneRuns(scene: LeakyScene): LeakyBucketRun[] {
  return scene.rows.map((r) => new LeakyBucketRun(r.params));
}

/** Every row accepted exactly the same requests. */
export function sameDecisions(runs: readonly LeakyBucketRun[]): boolean {
  const key = (run: LeakyBucketRun) => run.arrivals.map((a) => (a.allowed ? 1 : 0)).join("");
  return runs.every((run) => key(run) === key(runs[0]!));
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "큐로서의 리키 버킷",
        gloss:
          "요청을 버킷(큐)에 담고 일정 속도로 하나씩 내보내는 방식입니다. 넘치는 요청은 버립니다. 출력 간격이 고릅니다.",
      },
      {
        term: "미터로서의 리키 버킷",
        gloss:
          "일정 속도로 줄어드는 카운터로 요청이 한도 안인지만 판정하는 방식입니다. 통과한 요청은 바로 보냅니다. 토큰 버킷과 같은 요청을 받습니다.",
      },
      {
        term: "GCRA",
        gloss:
          "Generic Cell Rate Algorithm. 다음 요청의 예정 도착 시각(TAT) 하나로 미터와 같은 판정을 내립니다.",
      },
      {
        term: "limit_req",
        gloss:
          "nginx의 요청 제한 모듈입니다. 미터로 받을지 정하고, burst 안의 요청은 기본으로 늦춰 보냅니다.",
      },
      {
        term: "토큰 버킷",
        gloss: "일정 속도로 차는 토큰을 요청마다 하나씩 꺼내 쓰는 방식입니다.",
        slug: "token-bucket",
      },
    ],
    chapters: [
      {
        keyword: "큐로서의 리키 버킷",
        title: "큐에 담아 일정 속도로 내보내기",
        scene: SCENES.queue,
        body: [
          "리키 버킷이라는 이름은 두 가지 방식을 가리킵니다. 첫째는 **큐로서의 리키 버킷**입니다. 들어온 요청을 버킷에 담고, 일정 속도로 하나씩 내보냅니다. 버킷이 차면 새 요청은 넘쳐 버려집니다.",
          "uber-go/ratelimit는 자신을 리키 버킷 구현이라고 소개합니다. 작업 전에 부르는 Take는 다음 차례까지 잠들어, 호출이 정해진 간격으로 나갑니다. 기본값 slack 10은 쉬는 동안 쓰지 않은 몫을 모아 두므로, 매번 간격을 지키려면 WithoutSlack을 줍니다.",
          "이 시뮬레이션은 초당 5건(200ms마다 1건)을 내보내고 5건까지 기다리게 합니다. 1초에 10건이 한꺼번에 오면 6건을 받고 4건을 버립니다. 받은 6건은 1초부터 2초까지 200ms 간격으로 나가고, 마지막으로 받은 요청은 0.95초를 기다립니다.",
        ],
        note: {
          kind: "cost",
          text: "출력은 고르지만, 받은 요청이 최대 버킷 크기 / 속도만큼 기다립니다. 기다리는 동안 연결과 메모리를 잡습니다. 그렇다면 기다리게 하지 않고, 받을지 말지만 같은 규칙으로 판정하면 어떨까요?",
        },
      },
      {
        keyword: "미터로서의 리키 버킷",
        title: "카운터로 판정하고 바로 보내기",
        scene: SCENES.meter,
        body: [
          "**미터로서의 리키 버킷**은 요청을 담지 않습니다. 일정 속도로 줄어드는 카운터 하나를 두고, 요청이 오면 카운터가 한도 이하인지 봅니다. 한도 이하면 요청을 받아 카운터에 1을 더하고 바로 보냅니다. 넘으면 거절하고 카운터는 그대로 둡니다.",
          "ATM Forum의 트래픽 관리 규격(TM 4.0)은 이 카운터를 연속 상태 리키 버킷이라 부르고, 유한한 큐의 작업량으로 볼 수도 있다고 설명합니다. Shopify REST Admin API는 앱과 스토어마다 크기 40, 초당 2씩 새는 버킷을 두고, 넘치면 429와 [Retry-After](retry-after)를 돌려줍니다.",
          "이 시뮬레이션에서 미터는 큐와 같은 6건을 받습니다. 큐는 마지막 요청을 0.95초 기다리게 하고, 미터는 6건을 모두 바로 보냅니다.",
        ],
        note: {
          kind: "limit",
          text: "미터는 받을 요청만 고르고 간격은 고르게 만들지 않습니다. 몰림이 그대로 뒤로 넘어가는 점은 **토큰 버킷**과 같습니다. 카운터와 마지막 갱신 시각을 함께 두는 대신 숫자 하나로 판정할 수는 없을까요?",
        },
      },
      {
        keyword: "GCRA",
        title: "예정 도착 시각 하나로 판정하기",
        scene: SCENES.gcra,
        body: [
          "**GCRA**(Generic Cell Rate Algorithm)는 같은 규칙을 다음 요청의 이론 도착 시각(TAT) 하나로 계산합니다. 요청이 TAT - L보다 늦게 오면 받고 TAT를 간격 I만큼 미룹니다. 너무 일찍 오면 거절하고 TAT를 그대로 둡니다. TM 4.0은 이 가상 스케줄링과 연속 상태 리키 버킷이 어떤 도착 순서에서도 같은 셀을 받는다고 정의합니다.",
          "Redis 모듈 redis-cell은 GCRA를 명령 하나로 제공하고, 키의 한도를 max_burst + 1로 돌려줍니다. 이 시뮬레이션에서 GCRA(초당 5, burst 5)와 토큰 6개짜리 토큰 버킷은 같은 요청을 받습니다.",
        ],
        note: {
          kind: "limit",
          text: "GCRA도 미터라서 받은 요청을 바로 보냅니다. 큐처럼 고르게 내보내려면 받은 요청을 따로 늦춰야 합니다. nginx는 이 둘을 한 설정에서 고르게 합니다.",
        },
      },
      {
        keyword: "limit_req",
        title: "미터로 거르고 지연으로 고르기",
        scene: SCENES.nginx,
        body: [
          "nginx __limit_req__는 문서에 리키 버킷 방식이라고 적혀 있습니다. 소스(ngx_http_limit_req_module.c)는 키마다 초과 요청 수 excess를 미터처럼 두고, burst를 넘으면 거절합니다. 받은 요청은 excess / rate만큼 늦춰 큐처럼 일정한 간격을 만듭니다.",
          "nodelay를 붙이면 burst 안의 요청을 늦추지 않습니다. delay=N(1.15.7부터)은 초과 요청 중 앞의 N건만 바로 보내고 나머지를 늦춥니다. 거절은 기본 503이고 limit_req_status로 바꿉니다.",
          "이 사이트가 이 페이지의 설정을 nginx 1.29.3에서 직접 측정했습니다. rate=5r/s burst=5에 10건을 동시에 보내자 6건이 200, 4건이 429를 받았습니다. 기본 설정은 200을 약 0.2초 간격으로 1초까지 나눠 보냈고, nodelay는 6건을 바로, delay=2는 3건을 바로, 3건을 0.6초까지 보냈습니다. 이 시뮬레이션의 세 줄도 같은 요청을 받고 같은 요청을 거절합니다.",
        ],
        note: {
          kind: "cost",
          text: "늦춰지는 요청은 nginx 안에서 연결을 잡은 채 기다립니다. nodelay는 기다림이 없는 대신 burst + 1건을 한꺼번에 뒤로 넘깁니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Leaky bucket as a queue",
        gloss:
          "Requests go into the bucket (a queue) and leave one at a time at a steady rate; requests that overflow are dropped. The output is evenly spaced.",
      },
      {
        term: "Leaky bucket as a meter",
        gloss:
          "A counter that drains at a steady rate decides only whether a request is within the limit, and a conforming request goes ahead at once. It accepts the same requests as a token bucket.",
      },
      {
        term: "GCRA",
        gloss:
          "Generic Cell Rate Algorithm. It makes the meter's decisions from one value, the theoretical arrival time (TAT) of the next request.",
      },
      {
        term: "limit_req",
        gloss:
          "nginx's request limiting module. A meter decides what gets in, and requests within the burst are delayed by default.",
      },
      {
        term: "Token bucket",
        gloss: "Each request takes one token from a bucket that refills at a steady rate.",
        slug: "token-bucket",
      },
    ],
    chapters: [
      {
        keyword: "Leaky bucket as a queue",
        title: "Queue requests and let them out at a steady rate",
        scene: SCENES.queue,
        body: [
          "The name leaky bucket covers two methods. The first is the **leaky bucket as a queue**. Incoming requests go into the bucket and leave one at a time at a steady rate. When the bucket is full, new requests overflow and are dropped.",
          "uber-go/ratelimit describes itself as an implementation of the leaky-bucket rate limit algorithm. Take, called before each operation, sleeps until the caller can continue, so calls go out at a fixed interval. The default slack of 10 saves unspent turns during a pause; WithoutSlack keeps the interval every time.",
          "This simulation lets out 5 requests per second (one every 200 ms) and lets up to 5 wait. When 10 arrive at once at 1 s, it takes 6 and drops 4. The 6 leave 200 ms apart from 1 s to 2 s, and the last one taken waits 0.95 s.",
        ],
        note: {
          kind: "cost",
          text: "The output is even, but accepted requests wait up to the bucket size / rate, holding connections and memory meanwhile. So what if requests didn't wait, and the same rule only decided whether to take them?",
        },
      },
      {
        keyword: "Leaky bucket as a meter",
        title: "Decide with a counter and send at once",
        scene: SCENES.meter,
        body: [
          "The **leaky bucket as a meter** holds no requests. It keeps one counter that drains at a steady rate, and when a request comes it checks whether the counter is within the limit. If it is, the request is taken, the counter goes up by 1, and the request goes ahead at once. If not, the request is rejected and the counter stays as it is.",
          "The ATM Forum's Traffic Management Specification (TM 4.0) calls this counter the continuous-state leaky bucket and says it can be viewed as the work load in a finite-capacity queue. The Shopify REST Admin API gives each app and store a bucket of 40 that leaks 2 per second, and answers 429 with [Retry-After](retry-after) when it is full.",
          "In this simulation the meter takes the same 6 requests as the queue. The queue makes the last one wait 0.95 s, and the meter sends all 6 at once.",
        ],
        note: {
          kind: "limit",
          text: "A meter only picks which requests get in; it does not space them out. Like a **token bucket**, it passes a burst straight through. Could one number decide instead of a counter plus the time it was last updated?",
        },
      },
      {
        keyword: "GCRA",
        title: "Decide from one theoretical arrival time",
        scene: SCENES.gcra,
        body: [
          "**GCRA** (Generic Cell Rate Algorithm) computes the same rule from one value, the theoretical arrival time (TAT) of the next request. A request arriving after TAT - L is taken and TAT moves on by the increment I. One that is too early is rejected and TAT stays. TM 4.0 defines this virtual scheduling algorithm and the continuous-state leaky bucket as accepting the same cells for any sequence of arrivals.",
          "The Redis module redis-cell offers GCRA as a single command and reports a key's limit as max_burst + 1. In this simulation GCRA (5 per second, burst 5) and a token bucket of 6 tokens take the same requests.",
        ],
        note: {
          kind: "limit",
          text: "GCRA is a meter too, so a request it takes goes ahead at once. Spacing them out like a queue needs a separate delay. nginx lets one setting choose between the two.",
        },
      },
      {
        keyword: "limit_req",
        title: "Filter with a meter, smooth with a delay",
        scene: SCENES.nginx,
        body: [
          "The nginx __limit_req__ docs say it uses the leaky bucket method. The source (ngx_http_limit_req_module.c) keeps each key's excess requests like a meter and rejects past burst. A request it takes is delayed by excess / rate, which spaces requests out like a queue.",
          "With nodelay, requests within the burst are not delayed. delay=N (since 1.15.7) lets the first N excess requests through at once and delays the rest. Rejections get 503 by default, changed with limit_req_status.",
          "This site measured this page's config on nginx 1.29.3. With rate=5r/s burst=5, 10 concurrent requests got 6 responses of 200 and 4 of 429. The default spread the 200s about 0.2 s apart up to 1 s, nodelay sent all 6 at once, and delay=2 sent 3 at once and 3 by 0.6 s. In this simulation the three rows also take and reject the same requests.",
        ],
        note: {
          kind: "cost",
          text: "A delayed request waits inside nginx with its connection held. nodelay drops the wait but passes burst + 1 requests on at once.",
        },
      },
    ],
  },
};
