import type { RunSceneId } from "@/entities/pattern/catalog/percentiles/RunScene";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/percentiles.tsv
// 기록한 실행: research/verify/percentiles/run.sh (results.tsv, verifiedRun.ts). 한 머신의 Docker
// (colima VM 4 vCPU)에서 golang:1.26 컨테이너로 돌린 로컬 실행입니다.

export type SceneId = "mean" | "sorted" | RunSceneId;

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** A model run ("mean", "sorted") or a chart of the recorded runs. */
  readonly scene: SceneId;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "평균 지연",
        gloss: "요청 지연을 모두 더해 요청 수로 나눈 값입니다.",
      },
      {
        term: "백분위수",
        gloss:
          "지연을 작은 순서로 늘어놓았을 때 그 비율 지점의 값입니다. p99는 요청 100건 중 99건이 그 안에 끝나는 값입니다.",
      },
      {
        term: "히스토그램 집계",
        gloss:
          "인스턴스마다 지연 구간(버킷)별 요청 수를 세어 두고, 그 수를 먼저 더한 뒤 분위수를 구하는 방법입니다.",
        slug: "metric-types",
      },
      {
        term: "표본 수",
        gloss: "백분위수를 계산한 요청의 수입니다. 높은 백분위일수록 많이 필요합니다.",
      },
      {
        term: "꼬리 지연 증폭",
        gloss: "여러 서버를 함께 기다리는 요청이 가장 느린 한 곳 때문에 느려지는 현상입니다.",
        slug: "tail-latency-amplification",
      },
      {
        term: "조정된 누락",
        gloss:
          "부하 도구가 느린 응답을 기다리느라 요청을 덜 보내, 느린 구간의 지연이 측정에서 빠지는 현상입니다.",
        slug: "coordinated-omission",
      },
    ],
    chapters: [
      {
        keyword: "평균 지연",
        title: "지연을 평균 하나로 보기",
        scene: "mean",
        body: [
          "지연을 숫자 하나로 줄이는 가장 쉬운 방법은 **평균 지연**입니다. 그런데 요청 대부분은 빠르고 일부만 훨씬 느릴 수 있습니다. Google SRE 책은 단순한 평균이 꼬리 지연과 그 변화를 가린다고 씁니다. 평균 지연이 100ms이고 초당 1,000건을 받는 웹 서비스에서도 요청의 1%가 5초씩 걸릴 수 있다고 합니다.",
          "이 장면은 초당 100건이 몇 ms 안에 답하다가 서비스가 300ms 멈추는 경우입니다. 이 시뮬레이션에서 평균은 10.2ms로, 전형적인 요청(p50 2.6ms)보다 크고 멈춤에 걸린 요청보다는 훨씬 작습니다.",
          "기록한 로컬 실행도 같았습니다. Go HTTP 서버가 40초 동안 1초씩 두 번 멈추게 하고 초당 500건을 보내자 요청 2만 건의 평균은 28.27ms였습니다. 중앙값은 2.41ms였고, 50ms를 넘긴 요청이 956건이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "평균은 전형적인 요청도, 느린 요청도 보여 주지 않습니다. 그렇다면 분포의 여러 지점을 직접 읽으면 어떨까요?",
        },
      },
      {
        keyword: "백분위수",
        title: "분포를 백분위수로 읽기",
        scene: "sorted",
        body: [
          "지연을 작은 순서로 늘어놓았을 때 그 비율 지점의 값이 **백분위수**입니다. p99는 요청 100건 중 99건이 그 안에 끝나는 값입니다. Google SRE 책은 지연을 평균보다 분포로 보라고 합니다. 50번째 백분위(중앙값)는 전형적인 경우를, 99번째나 99.9번째 같은 높은 백분위는 그럴듯한 최악의 경우를 보여 줍니다.",
          "같은 기록한 실행의 요청 2만 건을 백분위로 읽으면 p50 2.41ms, p90 6.60ms, p99 806.61ms, p99.9 983.25ms, 최댓값 1,004.43ms입니다. 서버가 멈춘 시간은 40초 중 2초, 5%여서 p90은 몇 ms에 머물고 p99부터 멈춤이 드러납니다.",
          "Amazon은 평균이나 중앙값으로 정한 SLA가 분포 끝의 고객을 다루지 못한다고 보고, SLA를 99.9번째 백분위로 정하고 잽니다.",
        ],
        note: {
          kind: "limit",
          text: "서비스는 보통 여러 인스턴스에서 돌고, 인스턴스마다 자기 p99를 냅니다. 그렇다면 서비스 전체의 p99는 인스턴스별 p99의 평균일까요?",
        },
      },
      {
        keyword: "히스토그램 집계",
        title: "인스턴스별 p99를 평균 내지 않기",
        scene: "merge",
        body: [
          "백분위수는 더하거나 평균 낼 수 없습니다. Prometheus 문서는 summary가 미리 계산한 분위수를 평균 내면 통계적으로 의미 없는 값이 나온다고 하고, summary를 집계할 수 없는 유형으로 표시합니다. 히스토그램은 지연 구간(버킷)마다 요청 수를 세므로 **히스토그램 집계**가 됩니다. 인스턴스의 버킷 수를 sum by (le)로 먼저 더한 뒤 __histogram_quantile__로 분위수를 구합니다.",
          "기록한 실행은 인스턴스 4대가 요청을 40/30/20/10%로 나눠 받고 그중 한 대만 1초 멈추게 했습니다. 바쁜 인스턴스가 멈추자 p99 네 개의 평균은 208.46ms, 요청 전체의 p99는 503.06ms였습니다. 한가한 인스턴스가 멈추자 평균은 209.46ms로 거의 같았지만 전체 p99는 15.97ms였습니다. p99의 평균은 한 번은 실제의 절반 아래로, 한 번은 13배 위로 빗나갔습니다.",
        ],
        note: {
          kind: "cost",
          text: "버킷 경계는 계측할 때 정해야 하고, 분위수는 버킷 안에서 선형 보간한 추정값입니다. Prometheus 문서는 오차가 그 분위수가 든 버킷의 폭까지라고 씁니다. 기록한 실행에서 기본 버킷으로 추정한 전체 p99는 503.06ms 대신 512.35ms, 15.97ms 대신 20.92ms였습니다. 버킷을 잘 골라도 표본이 적으면 높은 백분위수는 흔들립니다. 그렇다면 몇 건을 모아야 할까요?",
        },
      },
      {
        keyword: "표본 수",
        title: "표본이 허락하는 백분위수까지만 읽기",
        scene: "samples",
        body: [
          "가장 가까운 순위로 구한 p99는 **표본 수**가 100개는 되어야 최댓값과 달라지고, p99.9는 1,000개가 필요합니다. 그보다 적으면 가장 느린 요청 하나가 그 값을 정합니다.",
          "기록한 실행은 요청의 2%가 10~30ms 걸리는 서버에 3만 건을 보내고, 100건, 1,000건, 10,000건씩 나눠 p99를 구했습니다. 100건씩 나눈 300개 창에서 p99는 2.66ms에서 59.09ms까지 흩어졌고, p99.9는 300개 창 모두에서 그 창의 최댓값이었습니다. 1,000건 창에서는 16.93~52.22ms, 10,000건 창에서는 23.45~30.08ms였고, 전체 3만 건의 p99는 25.96ms였습니다.",
        ],
        note: {
          kind: "limit",
          text: "서버 하나에서 p99를 넘는 호출은 100번에 1번뿐입니다. 그렇다면 요청 하나가 서버 여러 대를 함께 기다리면 어떻게 될까요?",
        },
      },
      {
        keyword: "꼬리 지연 증폭",
        title: "백엔드의 p99가 사용자의 중앙값이 되기",
        scene: "fanout",
        body: [
          "요청 하나가 백엔드 n대를 병렬로 부르고 모두 기다리면, 백엔드가 서로 독립일 때 하나라도 p99를 넘을 확률은 1-0.99^n입니다. 이것이 **꼬리 지연 증폭**입니다. Google SRE 책은 백엔드 하나의 99번째 백분위가 프론트엔드의 중앙값이 되기 쉽다고 씁니다.",
          "기록한 실행에서 같은 서버의 단일 호출 p99는 21.02ms였습니다. 백엔드 5대를 부르자 사용자 요청의 5%, 20대에서 20.9%, 100대에서 66.7%가 그 값을 넘었고, 식은 4.9%, 18.2%, 63.4%를 예측합니다. 100대에서는 사용자 요청의 p50도 25.34ms로 백엔드 p99보다 컸습니다.",
          "『The Tail at Scale』의 [헤지 요청](hedged-requests)은 이 백분위수를 기준으로 씁니다. 첫 요청이 95번째 백분위 예상 지연을 넘길 때까지 두 번째 요청을 미루면 추가 부하가 약 5%로 묶입니다.",
        ],
        note: {
          kind: "limit",
          text: "백분위수는 측정한 요청만큼만 정확합니다. 부하 도구가 느린 구간에 요청을 덜 보내면 높은 백분위수가 실제보다 낮게 나오는데, 이를 **조정된 누락**이라 합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Average latency",
        gloss: "The sum of request latencies divided by the number of requests.",
      },
      {
        term: "Percentile",
        gloss:
          "The latency below which a given share of requests finish. p99 is the value 99 of 100 requests stay under.",
      },
      {
        term: "Aggregating histograms",
        gloss:
          "Counting requests per latency bucket on every instance, adding the counts first, and only then computing the quantile.",
        slug: "metric-types",
      },
      {
        term: "Sample count",
        gloss:
          "How many requests a percentile was computed from. Higher percentiles need more of them.",
      },
      {
        term: "Tail latency amplification",
        gloss: "A request that waits on many servers is slowed down by the slowest of them.",
        slug: "tail-latency-amplification",
      },
      {
        term: "Coordinated omission",
        gloss:
          "A load generator waits on slow responses and sends fewer requests, so the latency of slow periods is left out of measurements.",
        slug: "coordinated-omission",
      },
    ],
    chapters: [
      {
        keyword: "Average latency",
        title: "Read latency as one average",
        scene: "mean",
        body: [
          "The easiest way to turn latency into one number is the **average latency**. But most requests may be fast while a few are much slower. The Google SRE book says a simple average can obscure tail latencies and changes in them. It notes that a web service with an average latency of 100 ms at 1,000 requests per second can easily have 1% of requests take 5 seconds.",
          "In this scene 100 requests per second answer within a few ms until the service pauses for 300 ms. In this simulation the mean is 10.2 ms, larger than the typical request (p50 2.6 ms) and far below the requests caught in the pause.",
          "The recorded local run looked the same. A Go HTTP server paused twice for 1 s in 40 s while it received 500 requests per second; the mean of the 20,000 requests was 28.27 ms. The median was 2.41 ms, and 956 requests took longer than 50 ms.",
        ],
        note: {
          kind: "limit",
          text: "The mean shows neither the typical request nor the slow ones. So what if you read several points of the distribution directly?",
        },
      },
      {
        keyword: "Percentile",
        title: "Read the distribution as percentiles",
        scene: "sorted",
        body: [
          "Line latencies up from smallest to largest, and the value at a given share is a **percentile**. p99 is the value 99 of 100 requests stay under. The Google SRE book treats latency as a distribution rather than an average. The 50th percentile (the median) emphasizes the typical case, and a high-order percentile such as the 99th or 99.9th shows a plausible worst case.",
          "Read as percentiles, the same 20,000 recorded requests give p50 2.41 ms, p90 6.60 ms, p99 806.61 ms, p99.9 983.25 ms and a max of 1,004.43 ms. The server was paused for 2 of 40 s, 5% of the time, so p90 stays at a few ms and the pauses show from p99 on.",
          "Amazon found that an SLA stated in terms of mean or median does not address customers at the high end of the distribution, so it expresses and measures SLAs at the 99.9th percentile.",
        ],
        note: {
          kind: "limit",
          text: "A service usually runs on several instances, and each reports its own p99. So is the service's p99 the average of the per-instance p99s?",
        },
      },
      {
        keyword: "Aggregating histograms",
        title: "Don't average per-instance p99s",
        scene: "merge",
        body: [
          "Percentiles cannot be added or averaged. The Prometheus docs say that averaging the precomputed quantiles of a summary yields statistically nonsensical values, and list summaries as not aggregatable. A histogram counts requests per latency bucket, so **aggregating histograms** works: add the instances' bucket counts with sum by (le) first, then take the quantile with __histogram_quantile__.",
          "The recorded run split requests 40/30/20/10% over 4 instances and paused only one of them for 1 s. When the busy instance paused, the average of the four p99s was 208.46 ms and the p99 of all requests 503.06 ms. When the quiet instance paused, the average was almost the same at 209.46 ms, but the overall p99 was 15.97 ms. The average of p99s missed below half the real value once and 13 times above it once.",
        ],
        note: {
          kind: "cost",
          text: "Bucket boundaries are fixed at instrumentation time, and the quantile is a linear interpolation inside a bucket. The Prometheus docs say the error is limited by the width of the bucket the quantile falls in. In the recorded run, the default buckets estimated the overall p99 as 512.35 ms instead of 503.06 ms, and 20.92 ms instead of 15.97 ms. Even with good buckets, a high percentile jumps around when there are few samples. So how many do you need?",
        },
      },
      {
        keyword: "Sample count",
        title: "Read only the percentiles your samples allow",
        scene: "samples",
        body: [
          "A nearest-rank p99 differs from the maximum only once the **sample count** reaches 100, and p99.9 needs 1,000. With fewer, the single slowest request sets the value.",
          "The recorded run sent 30,000 requests to a server where 2% take 10 to 30 ms, and computed p99 over windows of 100, 1,000 and 10,000 requests. Over the 300 windows of 100, p99 ranged from 2.66 ms to 59.09 ms, and p99.9 was the window's maximum in all 300. Windows of 1,000 gave 16.93 to 52.22 ms, windows of 10,000 gave 23.45 to 30.08 ms, and the p99 of all 30,000 was 25.96 ms.",
        ],
        note: {
          kind: "limit",
          text: "On one server only 1 call in 100 passes p99. So what happens when one request waits on several servers together?",
        },
      },
      {
        keyword: "Tail latency amplification",
        title: "A backend's p99 becomes the users' median",
        scene: "fanout",
        body: [
          "When a request calls n backends in parallel and waits for all of them, and the backends are independent, the chance that at least one passes its p99 is 1-0.99^n. This is **tail latency amplification**. The Google SRE book notes that the 99th percentile of one backend can easily become the median response of your frontend.",
          "In the recorded run the p99 of single calls to the server was 21.02 ms. Calling 5 backends, 5% of user requests passed it; 20.9% with 20 and 66.7% with 100, against 4.9%, 18.2% and 63.4% from the formula. With 100 backends even the user p50 was 25.34 ms, above the backend p99.",
          "[Hedged requests](hedged-requests) in The Tail at Scale use this percentile as the trigger. Deferring the secondary request until the first has been outstanding for more than the 95th-percentile expected latency limits the additional load to about 5%.",
        ],
        note: {
          kind: "limit",
          text: "A percentile is only as good as the requests it measured. When a load generator sends fewer requests during slow periods, high percentiles come out lower than reality; this is called **coordinated omission**.",
        },
      },
    ],
  },
};
