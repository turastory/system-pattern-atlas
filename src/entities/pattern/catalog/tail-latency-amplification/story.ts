import {
  BASE_PARAMS,
  type SimulationParams,
} from "@/entities/pattern/catalog/tail-latency-amplification/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/tail-latency-amplification.tsv
// 기록한 실행: research/verify/tail-latency-amplification/run.sh (results.tsv, verifiedRun.ts)

/** One fixed run of the fan-out model. */
export interface FanOutScene {
  readonly params: SimulationParams;
  readonly seed: number;
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** A model run, or "run" for the recorded fan-out run. */
  readonly scene: FanOutScene | "run";
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const BAD_LEAF = { pSlow: 0, badLeaf: { leaf: 37, pSlow: 0.5 } } as const;

export const SCENES = {
  oneLeaf: { params: { ...BASE_PARAMS, leaves: 1 }, seed: 1 },
  hundred: { params: BASE_PARAMS, seed: 1 },
  probation: {
    params: { ...BASE_PARAMS, ...BAD_LEAF, probation: { window: 4, slowCalls: 2 } },
    seed: 1,
  },
  hedge: { params: { ...BASE_PARAMS, hedgeAfterMs: 100 }, seed: 1 },
  goodEnough: { params: { ...BASE_PARAMS, need: 95 }, seed: 1 },
} as const satisfies Record<string, FanOutScene>;

/** The bad-leaf setting without probation, which chapter 4's text compares against. */
export const BAD_LEAF_ONLY: FanOutScene = { params: { ...BASE_PARAMS, ...BAD_LEAF }, seed: 1 };

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "팬아웃",
        gloss: "요청 하나를 여러 서버의 하위 요청으로 나눠 동시에 보내고 응답을 모으는 방식입니다.",
      },
      {
        term: "꼬리 지연",
        gloss:
          "요청 대부분보다 훨씬 늦게 끝나는 소수 요청의 지연입니다. 보통 p99 같은 높은 백분위로 봅니다.",
      },
      {
        term: "백분위 지연",
        gloss:
          "지연을 작은 순서로 늘어놓았을 때 그 비율 지점의 값입니다. p99는 요청 100건 중 99건이 그 안에 끝나는 값입니다.",
        slug: "percentiles",
      },
      {
        term: "지연 기반 격리",
        gloss:
          "유독 느린 서버를 잠시 요청 대상에서 빼고, 그림자 요청으로 지연을 계속 재다가 회복하면 되돌리는 방법입니다.",
      },
      {
        term: "헤지 요청",
        gloss: "응답이 늦은 요청을 다른 복제본에도 보내 먼저 온 응답을 쓰는 방법입니다.",
        slug: "hedged-requests",
      },
      {
        term: "충분한 결과",
        gloss:
          "리프 서버 일부만 응답했을 때 조금 불완전한 결과로 먼저 답하는 방법입니다. 원문은 good enough입니다.",
      },
    ],
    chapters: [
      {
        keyword: "팬아웃",
        title: "요청 하나를 서버 한 대에 묻기",
        scene: SCENES.oneLeaf,
        body: [
          "대규모 서비스는 요청 하나를 많은 서버에 나눠 처리합니다. 루트가 요청을 리프 서버들에 **팬아웃**하고 응답을 합칩니다. 각 리프는 데이터의 자기 몫을 맡고, 응답이 모두 정해진 시간 안에 와야 서비스가 빠르게 느껴집니다.",
          "『The Tail at Scale』의 예에서 서버 하나는 보통 10ms에 답하고 100번에 1번은 1초 걸립니다. 사용자 요청을 이런 서버 한 대가 처리하면 느린 요청은 100건에 1건입니다.",
          "이 장면의 리프는 보통 30~60ms에 답하고 100번에 1번 400ms 걸립니다. 리프가 한 대이므로 이 시뮬레이션에서 요청 16건이 모두 60ms 안에 끝납니다.",
        ],
        note: {
          kind: "limit",
          text: "드문 지연은 거의 보이지 않습니다. 그렇다면 같은 요청이 이런 서버 100대의 응답을 모두 기다리면 어떻게 될까요?",
        },
      },
      {
        keyword: "꼬리 지연",
        title: "가장 느린 리프를 기다리는 요청",
        scene: SCENES.hundred,
        body: [
          "모든 응답을 기다리는 요청은 가장 느린 리프만큼 늦습니다. 리프마다 느릴 확률이 p로 독립이면, 리프 n대에 팬아웃한 요청이 느린 리프를 하나라도 만날 확률은 1-(1-p)^n입니다. 서버 100대의 응답을 모두 모으면 사용자 요청의 63%가 1초를 넘깁니다. 서버 하나의 드문 **꼬리 지연**이 서비스 전체에서는 흔한 지연이 됩니다.",
          "서버 하나에서 1만 번에 1번만 1초를 넘겨도, 이런 서버 2,000대를 쓰는 서비스에서는 사용자 요청의 거의 5분의 1이 1초를 넘깁니다. Google의 실제 팬아웃 서비스에서 리프 하나의 99번째 백분위 지연은 10ms였지만, 모든 리프가 끝나는 99번째 백분위 지연은 140ms였습니다.",
          "이 장면은 같은 리프 100대에 팬아웃합니다. 이 시뮬레이션에서 요청 16건 중 10건이 400ms 리프를 기다렸습니다. 식이 예측하는 63%에 가깝습니다.",
        ],
        note: {
          kind: "limit",
          text: "서버마다 보면 모두 건강해 보이고, 평균을 보면 이 변화가 잘 드러나지 않습니다. 그렇다면 무엇을 봐야 이 꼬리가 보일까요?",
        },
      },
      {
        keyword: "백분위 지연",
        title: "평균과 중앙값에 가려지는 꼬리",
        scene: "run",
        body: [
          "평균 지연은 꼬리 지연과 그 변화를 가립니다. Google SRE 책은 요청 대부분이 빠르고 일부가 훨씬 느릴 수 있으므로 지연을 분포로 보고, p99나 p99.9 같은 **백분위 지연**으로 그럴듯한 최악의 경우를 보라고 합니다. 사용자가 여러 웹 서비스에 의존하면 백엔드 하나의 99번째 백분위가 프론트엔드의 중앙값이 되기 쉽다고도 씁니다.",
          "Amazon의 페이지 요청 하나는 보통 150개가 넘는 서비스에 요청을 보내 응답을 만듭니다. 그래서 Amazon은 SLA를 평균이나 중앙값이 아니라 99.9번째 백분위로 정하고 잽니다.",
          "이 장면은 Go HTTP 리프로 기록한 실행입니다. 리프는 10ms에 답하고 100번에 1번 100ms 걸립니다. 요청 1,000건씩 보내자 느린 요청 비율이 리프 1대에서 1%, 10대에서 9%, 100대에서 64%였고, 식이 예측한 값과 3%포인트 안에서 맞았습니다. 리프 100대에서는 p50도 102.6ms였습니다.",
        ],
        note: {
          kind: "limit",
          text: "『The Tail at Scale』은 큰 시스템에서 지연 편차의 원인을 모두 없애는 일은 현실적이지 않다고 합니다. 그렇다면 남는 편차를 견디는 방법이 필요합니다. 먼저, 유독 느린 서버를 피할 수는 없을까요?",
        },
      },
      {
        keyword: "지연 기반 격리",
        title: "유독 느린 서버를 잠시 빼기",
        scene: SCENES.probation,
        body: [
          "중간 서버는 각 서버의 응답 지연 분포를 보고, 유독 느린 서버를 빼는 편이 낫다고 판단할 때가 있습니다. 『The Tail at Scale』은 이를 **지연 기반 격리**(latency-induced probation)라 부릅니다. 느린 원인은 관련 없는 네트워크 트래픽이나 같은 머신의 다른 작업처럼 일시적인 경우가 많습니다. 격리한 서버에도 그림자 요청을 계속 보내 지연을 재고, 문제가 사라지면 되돌립니다.",
          "이 장면은 무작위 지연 없이 리프 하나가 호출의 절반에서 400ms 걸리는 경우입니다. 같은 머신의 다른 작업이 자원을 빼앗는 [시끄러운 이웃](noisy-neighbor)이 이런 원인이 됩니다. 이 시뮬레이션에서 격리가 없으면 요청 16건 중 7건이 느립니다. 최근 4건 중 2번 느린 리프를 빼고 복제본이 대신 답하게 하면 2건만 느립니다.",
          "Elasticsearch도 비슷하게 검색 요청을 보낼 노드를 고릅니다. 기본으로 켜진 adaptive replica selection은 이전 응답 시간, 이전 검색에 걸린 시간, 검색 스레드 풀의 큐 길이를 보고 복제본을 고릅니다.",
        ],
        note: {
          kind: "cost",
          text: "격리는 서빙 용량을 줄입니다. 이 방법이 통하는 것은 느림이 한 머신에 머물 때뿐이고, 어느 리프에서나 가끔 생기는 지연은 그대로입니다. 그렇다면 늦은 하위 요청 하나만 다른 곳에서 받으면 어떨까요?",
        },
      },
      {
        keyword: "헤지 요청",
        title: "늦은 하위 요청만 복제본에 다시 보내기",
        scene: SCENES.hedge,
        body: [
          "하위 요청이 정해 둔 시간 안에 답하지 않으면 같은 요청을 다른 복제본에 보내 먼저 온 응답을 씁니다. 이것이 **헤지 요청**입니다. 지연의 원인이 요청 자체보다 다른 간섭인 경우가 많아, 다른 복제본은 같은 요청에 금방 답합니다.",
          "이 장면은 100ms 동안 답이 없는 리프에 사본을 보냅니다. 이 시뮬레이션에서 가장 느린 요청이 400ms에서 159ms로 줄고, 사본은 호출의 0.8%입니다. 기록한 실행에서 리프 100대에 30ms 뒤 헤지를 붙이자 p99가 114.4ms에서 77.5ms로 줄었고, 리프 호출 10만 건에 사본이 1,252건 더 나갔습니다.",
        ],
        note: {
          kind: "cost",
          text: "사본만큼 백엔드 부하가 늘고, 복제본이 있어야 합니다. 원인이 모든 복제본에 함께 걸리면 효과가 없습니다. 그렇다면 리프 전부를 기다리지 않아도 되는 요청이라면 어떨까요?",
        },
      },
      {
        keyword: "충분한 결과",
        title: "일부 응답만으로 먼저 답하기",
        scene: SCENES.goodEnough,
        body: [
          "대규모 정보 검색 시스템에서는 좋은 결과를 빨리 주는 편이 가장 좋은 결과를 늦게 주는 것보다 낫습니다. 『The Tail at Scale』은 리프 서버 중 충분한 비율이 응답하면 조금 불완전한 **충분한 결과**(good enough)로 답하는 방법을 소개합니다. 특정 리프가 그 질의의 가장 좋은 결과를 가질 확률은 1,000번에 1번보다 낮다고 합니다. 웹 검색에서 광고나 맞춤법 교정 결과가 제시간에 오지 않으면 빼고 답하는 것도 같은 방법입니다.",
          "이 장면은 리프 100대 중 95대가 답하면 바로 답합니다. 이 시뮬레이션에서 가장 느린 요청은 60ms입니다. 기록한 실행에서 95대가 답하면 답하게 하자 리프 100대의 p99가 114.4ms에서 21.3ms로 줄었습니다.",
        ],
        note: {
          kind: "cost",
          text: "답에 일부 결과가 빠집니다. 정확한 전체 결과가 필요한 요청에는 쓸 수 없습니다. Google의 검색 시스템은 충분한 결과로 답하는 일이 드물게 남도록 조정한다고 합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Fan-out",
        gloss:
          "Splitting one request into sub-requests sent to many servers at once and merging their responses.",
      },
      {
        term: "Tail latency",
        gloss:
          "The latency of the few requests that finish far later than most. It is usually read at a high percentile such as p99.",
      },
      {
        term: "Percentile latency",
        gloss:
          "The latency below which a given share of requests finish. p99 is the value 99 of 100 requests stay under.",
        slug: "percentiles",
      },
      {
        term: "Latency-induced probation",
        gloss:
          "Taking an unusually slow server out of rotation for a while, measuring it with shadow requests, and bringing it back once it recovers.",
      },
      {
        term: "Hedged requests",
        gloss:
          "Sending a late request to another replica as well and using whichever response arrives first.",
        slug: "hedged-requests",
      },
      {
        term: "Good enough",
        gloss:
          "Answering with slightly incomplete results once a sufficient fraction of the leaf servers have responded.",
      },
    ],
    chapters: [
      {
        keyword: "Fan-out",
        title: "Ask one server per request",
        scene: SCENES.oneLeaf,
        body: [
          "Large services split one request across many servers. In a **fan-out**, a root sends the request to leaf servers and merges their responses. Each leaf holds its portion of the data, and all of them must answer within a strict deadline for the service to feel responsive.",
          "In the example from The Tail at Scale, a server typically responds in 10 ms but takes one second for 1 request in 100. If one such server handles each user request, 1 user request in 100 is slow.",
          "The leaves in this scene usually answer in 30 to 60 ms and take 400 ms one call in 100. With a single leaf, all 16 requests finish within 60 ms in this simulation.",
        ],
        note: {
          kind: "limit",
          text: "The rare delay barely shows. So what happens when the same request waits for responses from 100 such servers?",
        },
      },
      {
        keyword: "Tail latency",
        title: "A request waits for its slowest leaf",
        scene: SCENES.hundred,
        body: [
          "A request that waits for every response is as slow as its slowest leaf. If each leaf is slow with probability p, independently, a request fanned out to n leaves meets at least one slow leaf with probability 1-(1-p)^n. Collecting responses from 100 servers, 63% of user requests take more than one second. A rare **tail latency** on one server becomes common latency for the whole service.",
          "Even if only 1 request in 10,000 takes more than one second on one server, a service using 2,000 such servers sees almost one in five user requests take more than one second. In a real Google fan-out service, the 99th-percentile latency for one leaf was 10 ms, while the 99th-percentile latency for all leaves to finish was 140 ms.",
          "This scene fans out to 100 of the same leaves. In this simulation 10 of 16 requests waited on a 400 ms leaf, close to the 63% the formula predicts.",
        ],
        note: {
          kind: "limit",
          text: "Each server looks healthy on its own, and the average hides the change. So what should you look at to see this tail?",
        },
      },
      {
        keyword: "Percentile latency",
        title: "A tail hidden by the mean and the median",
        scene: "run",
        body: [
          "A simple average can obscure tail latencies and changes in them. The Google SRE book says most requests may be fast while a long tail is much slower, so it treats latency as a distribution and uses a high-order **percentile latency** such as p99 or p99.9 to show a plausible worst case. It also notes that when users depend on several web services, the 99th percentile of one backend can easily become the median response of the frontend.",
          "A page request to an Amazon e-commerce site typically sends requests to over 150 services to build its response. Amazon therefore expresses and measures SLAs at the 99.9th percentile rather than the mean or median.",
          "This scene is a recorded run with Go HTTP leaves that answer in 10 ms and take 100 ms one call in 100. Over 1,000 requests each, the slow share was 1% with 1 leaf, 9% with 10 and 64% with 100, within 3 percentage points of the formula. With 100 leaves even p50 was 102.6 ms.",
        ],
        note: {
          kind: "limit",
          text: "The Tail at Scale says eliminating every source of latency variability in large systems is impractical, so the remaining variability has to be tolerated. First, can a request avoid an unusually slow server?",
        },
      },
      {
        keyword: "Latency-induced probation",
        title: "Take an unusually slow server out for a while",
        scene: SCENES.probation,
        body: [
          "Intermediate servers watch the latency distribution of each machine and sometimes find that the system does better without a particularly slow one. The Tail at Scale calls this **latency-induced probation**. The slowness is frequently temporary, such as unrelated network traffic or another job on the machine. The system keeps sending shadow requests to the excluded server to measure it, and brings it back when the problem abates.",
          "In this scene there are no random delays, but one leaf takes 400 ms on half of its calls. A [noisy neighbor](noisy-neighbor), another workload taking shared resources on the same machine, is one such cause. In this simulation 7 of 16 requests are slow without probation. Taking a leaf out after 2 slow calls in its last 4, and letting its replica answer, leaves 2 slow requests.",
          "Elasticsearch picks the node for a search in a similar way. Adaptive replica selection, on by default, chooses a copy by the response time of prior requests, how long the node took to run previous searches, and the queue size of its search thread pool.",
        ],
        note: {
          kind: "cost",
          text: "Probation removes serving capacity. It helps only while the slowness stays on one machine; the occasional delay on any leaf remains. So what if only the late sub-request were answered somewhere else?",
        },
      },
      {
        keyword: "Hedged requests",
        title: "Resend only the late sub-request to a replica",
        scene: SCENES.hedge,
        body: [
          "When a sub-request has not answered within a set time, send the same request to another replica and use the first response. These are **hedged requests**. The source of latency is often other interference rather than the request itself, so another replica answers the same request quickly.",
          "This scene sends a copy for any leaf with no answer after 100 ms. In this simulation the slowest request drops from 400 ms to 159 ms, and copies are 0.8% of calls. In the recorded run, a hedge after 30 ms cut p99 at 100 leaves from 114.4 ms to 77.5 ms, with 1,252 extra copies over 100,000 leaf calls.",
        ],
        note: {
          kind: "cost",
          text: "The copies add backend load, and replicas must exist. When the cause affects every replica at once, hedging does not help. So what if a request did not need every leaf at all?",
        },
      },
      {
        keyword: "Good enough",
        title: "Answer with part of the responses",
        scene: SCENES.goodEnough,
        body: [
          "In large information-retrieval systems, returning good results quickly is better than returning the best results slowly. The Tail at Scale describes answering with slightly incomplete, **good enough** results once a sufficient fraction of leaf servers has responded. The chance that a particular leaf has the best result for a query is less than one in 1,000. Web search skipping ads or spelling-correction results that do not respond in time is the same technique.",
          "This scene answers as soon as 95 of the 100 leaves are back. In this simulation the slowest request takes 60 ms. In the recorded run, answering once 95 leaves were back cut p99 at 100 leaves from 114.4 ms to 21.3 ms.",
        ],
        note: {
          kind: "cost",
          text: "Part of the results are missing from the answer, so requests that need the exact full result cannot use it. Google's search systems are tuned so that good-enough answers remain rare.",
        },
      },
    ],
  },
};
