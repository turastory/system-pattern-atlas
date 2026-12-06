import type { RowKind } from "@/entities/pattern/catalog/coordinated-omission/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/coordinated-omission.tsv
// 기록한 실행: research/verify/coordinated-omission/run.sh (results.tsv, k6-summary.txt,
// verifiedRun.ts). 한 머신의 Docker(colima VM 4 vCPU)에서 돌린 로컬 실행입니다.

/** Rows of the model to draw, or "run" for the chart of the recorded runs. */
export type SceneId = readonly RowKind[] | "run";

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: SceneId;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const SCENES = {
  steady: ["steady"],
  omission: ["closed"],
  pool: ["poolSend", "poolIntended"],
  corrected: ["corrected", "open"],
} as const satisfies Record<string, readonly RowKind[]>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "닫힌 루프",
        gloss:
          "응답을 받은 뒤에야 다음 요청을 보내는 부하 생성 방식입니다. 응답이 늦어지면 보내는 속도도 떨어집니다.",
      },
      {
        term: "조정된 누락",
        gloss:
          "측정하는 쪽이 느린 응답을 기다리느라 요청을 덜 보내, 느린 구간의 지연이 측정에서 빠지는 현상입니다.",
      },
      {
        term: "백분위수",
        gloss: "지연을 작은 순서로 늘어놓았을 때 그 비율 지점의 값입니다.",
        slug: "percentiles",
      },
      {
        term: "열린 루프",
        gloss: "응답과 관계없이 정해진 일정대로 요청을 보내는 부하 생성 방식입니다.",
      },
      {
        term: "의도한 시작 시각",
        gloss:
          "일정상 요청을 보냈어야 할 시각입니다. 지연을 이 시각부터 재면 보내기 전에 기다린 시간도 들어갑니다.",
      },
      {
        term: "기대 간격 보정",
        gloss:
          "기대 간격보다 큰 기록 하나에, 그동안 보냈어야 할 요청이 겪었을 값을 덧붙이는 사후 보정입니다.",
      },
    ],
    chapters: [
      {
        keyword: "닫힌 루프",
        title: "응답이 오면 다음 요청 보내기",
        scene: SCENES.steady,
        body: [
          "부하 테스트의 가장 단순한 형태는 요청을 보내고, 응답을 받고, 다음 요청을 보내는 반복입니다. 이것이 **닫힌 루프**입니다. k6 문서는 이를 닫힌 모델(closed model)이라 부르고, 이 모델에서는 반복 하나의 실행 시간이 테스트에서 실행되는 반복 수를 정한다고 설명합니다. 정해진 수의 스레드가 동기 요청을 반복해서 보내는 벤치마크가 여기에 속합니다.",
          "이 장면은 루프 두 개가 각자 20ms마다 요청을 보내 초당 100건을 만듭니다. 서비스가 2ms에 답하는 동안 이 시뮬레이션에서 600건을 모두 보내고, p99는 2ms입니다.",
        ],
        note: {
          kind: "limit",
          text: "k6 문서는 대상 시스템이 느려지면 닫힌 모델의 부하 테스트가 기다리고, 새 반복이 들어오는 속도가 줄어든다고 씁니다. 그렇다면 서비스가 잠시 멈추면 측정에는 무엇이 남을까요?",
        },
      },
      {
        keyword: "조정된 누락",
        title: "멈춘 동안 보내지 않은 요청",
        scene: SCENES.omission,
        body: [
          "서비스가 멈추면 루프마다 요청 하나만 멈춤에 걸리고, 그동안 보냈어야 할 요청은 나가지 않습니다. 측정하는 쪽이 측정 대상과 보조를 맞추는 바람에 느린 값을 재지 못하는 이 현상이 **조정된 누락**입니다. 이 이름은 Gil Tene가 붙였습니다. wrk2 README는 높은 지연의 응답 때문에 부하 생성기가 서버와 보조를 맞추게 되고, 그래서 서버가 보인 높은 지연 대부분이 무시된다고 설명합니다.",
          "이 장면에서 서비스가 300ms 멈추자 이 시뮬레이션의 닫힌 루프는 느린 기록 2건만 남기고 요청 28건을 덜 보냈습니다. p99는 여전히 2ms입니다.",
          "기록한 로컬 실행에서는 Go HTTP 서버를 40초 동안 1초씩 두 번 멈추게 하고, 8ms마다 보내는 닫힌 루프 4개로 초당 500건을 노렸습니다. 기록은 18,531건, p99는 9.88ms, p99.9는 24.21ms였습니다. 50ms를 넘긴 기록은 루프 4개가 멈춤마다 한 건씩 남긴 8건뿐이었고, 최댓값 1,008.10ms만 멈춤을 보여 줍니다.",
        ],
        note: {
          kind: "limit",
          text: "느린 구간의 요청이 빠지면서 높은 **백분위수**가 실제보다 낮게 나옵니다. 그렇다면 응답과 관계없이 정해진 시각에 계속 보내면 어떨까요?",
        },
      },
      {
        keyword: "열린 루프",
        title: "응답을 기다리지 않고 일정대로 보내기",
        scene: "run",
        body: [
          "**열린 루프**는 응답과 관계없이 정해진 일정대로 요청을 보냅니다. wrk2는 -R(--rate)로 받은 초당 요청 수를 일정하게 유지하고, 지연을 요청을 보냈어야 할 시각부터 잽니다. k6는 constant-arrival-rate와 ramping-arrival-rate 실행기로 열린 모델을 구현하며, 이 실행기는 시스템 응답과 관계없이 반복을 시작합니다.",
          "같은 멈춤을 열린 루프로 재자 기록한 실행에서 2만 건을 모두 보냈고, p99는 812.44ms, p99.9는 991.77ms, 50ms를 넘긴 기록은 963건이었습니다. 닫힌 루프의 p99 9.88ms보다 약 80배 큽니다. 이 페이지의 k6 스크립트로 같은 서버를 재자 constant-vus의 p99는 9.72ms, constant-arrival-rate의 p99는 820.74ms였습니다.",
          "wrk2 README의 예도 같습니다. 1.4초 멈춤을 넣자 보정한 99번째 백분위는 1.27초, 보정하지 않은 값은 6.04ms로 200배 차이가 났습니다.",
        ],
        note: {
          kind: "cost",
          text: "열린 루프는 멈춘 동안 쌓인 요청을 모두 동시에 들고 있어야 합니다. 기록한 k6 실행에서 테스트 전체의 VU 수는 최대 447개였습니다. 그렇다면 보낼 수단이 모자라 요청이 일정보다 늦게 나가면, 지연은 어느 시각부터 재야 할까요?",
        },
      },
      {
        keyword: "의도한 시작 시각",
        title: "보냈어야 할 시각부터 재기",
        scene: SCENES.pool,
        body: [
          "열린 루프라도 보낼 슬롯이 모자라면 요청은 일정보다 늦게 나갑니다. 지연을 실제로 보낸 시각부터 재면 그 대기가 빠집니다. YCSB의 수정 노트는 원래 YCSB가 응답 시간으로 부하를 조절하고, 지연을 의도한 시작이 아니라 요청을 시작한 때부터 쟀다고 적습니다. 그래서 목표 처리량(-target)이 있을 때 **의도한 시작 시각**부터 재는 measurement.interval=intended 옵션을 더했습니다.",
          "이 장면은 보낼 슬롯이 2개인 열린 루프입니다. 이 시뮬레이션에서 실제로 보낸 시각부터 잰 p99는 2ms, 보냈어야 할 시각부터 잰 p99는 248ms입니다. 기록한 실행에서 슬롯 4개로 보내자 실제로 보낸 시각부터 잰 p99는 9.39ms, 의도한 시각부터 잰 p99는 848.91ms였습니다.",
        ],
        note: {
          kind: "limit",
          text: "이미 닫힌 루프로 잰 결과만 있다면 같은 조건으로 다시 재기 어렵습니다. 그렇다면 빠진 표본을 나중에 채울 수는 없을까요?",
        },
      },
      {
        keyword: "기대 간격 보정",
        title: "빠진 표본을 기대 간격으로 채우기",
        scene: SCENES.corrected,
        body: [
          "HdrHistogram의 recordValueWithExpectedInterval은 기록한 값이 기대 간격보다 크면, 그 값에서 기대 간격씩 줄어드는 값들을 기대 간격까지 더 기록합니다. 멈춘 루프가 일정대로 보냈다면 기록했을 값을 채우는 **기대 간격 보정**입니다. HdrHistogram README의 예에서 10ms마다 표본을 뜨다 100초 멈춤에 표본 하나만 남기면, 보정하지 않은 결과는 약 99.99%가 1ms 이하이고 보정한 결과는 약 50%만 1ms 이하입니다.",
          "이 장면에서 닫힌 루프의 기록을 20ms 간격으로 보정하자 이 시뮬레이션에서 p99가 2ms에서 252ms로 올라 열린 루프의 242ms에 가까워졌습니다. 기록한 실행에서 닫힌 루프 기록을 8ms 간격으로 보정하자 19,584건, p99 809.15ms가 되어 열린 루프의 812.44ms에 가까웠습니다. hdrhistogram-go v1.4.0의 RecordCorrectedValue도 p99 808.45ms를 냈습니다.",
        ],
        note: {
          kind: "cost",
          text: "보정은 루프가 기대 간격마다 보냈으리라는 가정에서 나온 추정입니다. HdrHistogram 문서는 기록할 때 보정하는 방법과 기록한 뒤 보정하는 copyCorrectedForCoordinatedOmission이 서로 배타적이라 한 데이터에는 하나만 쓰라고 합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Closed loop",
        gloss:
          "A way of generating load that sends the next request only after the previous response. When responses slow down, so does the sending.",
      },
      {
        term: "Coordinated omission",
        gloss:
          "The measuring side waits on slow responses and sends fewer requests, so the latency of slow periods is left out of the measurement.",
      },
      {
        term: "Percentile",
        gloss: "The latency below which a given share of requests finish.",
        slug: "percentiles",
      },
      {
        term: "Open loop",
        gloss:
          "A way of generating load that sends requests on a fixed schedule, whatever the responses do.",
      },
      {
        term: "Intended start time",
        gloss:
          "When the schedule meant a request to go out. Latency measured from it includes the time spent waiting to be sent.",
      },
      {
        term: "Expected-interval correction",
        gloss:
          "A correction after the fact that adds, for one record larger than the expected interval, the values the requests that should have been sent meanwhile would have seen.",
      },
    ],
    chapters: [
      {
        keyword: "Closed loop",
        title: "Send the next request when the answer arrives",
        scene: SCENES.steady,
        body: [
          "The simplest load test sends a request, waits for the response, then sends the next. This is a **closed loop**. The k6 docs call it the closed model, where the execution time of each iteration dictates the number of iterations executed in the test. A benchmark where a fixed number of threads send requests synchronously in a loop is one.",
          "In this scene two loops each send every 20 ms, 100 requests per second in all. While the service answers in 2 ms, all 600 requests go out in this simulation and p99 is 2 ms.",
        ],
        note: {
          kind: "limit",
          text: "The k6 docs say that when the target system starts to respond more slowly, a closed model load test will wait, and the arrival rate of new iterations tapers off. So what is left in the measurement when the service pauses for a moment?",
        },
      },
      {
        keyword: "Coordinated omission",
        title: "Requests not sent during the pause",
        scene: SCENES.omission,
        body: [
          "When the service pauses, each loop has one request caught in the pause, and the requests it should have sent meanwhile never go out. The measuring system coordinates with the system being measured in a way that avoids measuring outliers: this is **coordinated omission**, a term coined by Gil Tene. The wrk2 README explains that high latency responses result in the load generator coordinating with the server, so most of the high latency artifacts the server exhibits are ignored.",
          "In this scene the service pauses for 300 ms. In this simulation the closed loop records only 2 slow values and sends 28 fewer requests; p99 stays at 2 ms.",
          "In the recorded local run a Go HTTP server paused twice for 1 s in 40 s, and 4 closed loops sending every 8 ms aimed at 500 requests per second. They recorded 18,531 latencies with p99 9.88 ms and p99.9 24.21 ms. Only 8 were over 50 ms, one per loop per pause, and only the max of 1,008.10 ms shows the pauses.",
        ],
        note: {
          kind: "limit",
          text: "With the requests of slow periods missing, high **percentiles** come out lower than reality. So what if the generator kept sending at the scheduled times, whatever the responses do?",
        },
      },
      {
        keyword: "Open loop",
        title: "Send on schedule without waiting",
        scene: "run",
        body: [
          "An **open loop** sends requests on a fixed schedule, whatever the responses do. wrk2 keeps the throughput given with -R (--rate) constant and measures response latency from the time the transmission should have occurred. k6 implements the open model with the constant-arrival-rate and ramping-arrival-rate executors, which start iterations independently of system response.",
          "Measured with an open loop, the same pauses gave 20,000 requests sent, p99 812.44 ms, p99.9 991.77 ms and 963 records over 50 ms in the recorded run. That is about 80 times the closed loop's p99 of 9.88 ms. Measuring the same server with this page's k6 script gave p99 9.72 ms for constant-vus and 820.74 ms for constant-arrival-rate.",
          "The wrk2 README example agrees. With a 1.4 s disruption, the corrected 99th percentile was 1.27 s and the uncorrected one 6.04 ms, 200 times apart.",
        ],
        note: {
          kind: "cost",
          text: "An open loop has to hold every request that piles up during a pause at once. In the recorded k6 run the test-wide VU count peaked at 447. So when the means to send run short and requests leave later than scheduled, from when should latency be measured?",
        },
      },
      {
        keyword: "Intended start time",
        title: "Measure from when the request was due",
        scene: SCENES.pool,
        body: [
          "Even an open loop sends late when it runs out of send slots. Measured from the actual send, that wait drops out. The YCSB change notes say the original YCSB controlled load by response time and measured from the beginning of the request rather than the intended beginning. They added the measurement.interval=intended option, which measures from the **intended start time** when a target throughput (-target) is set.",
          "In this scene the open loop has 2 send slots. In this simulation p99 measured from the actual send is 2 ms, and from when the request was due 248 ms. In the recorded run with 4 send slots, p99 from the actual send was 9.39 ms and from the intended time 848.91 ms.",
        ],
        note: {
          kind: "limit",
          text: "If all you have are results from a closed loop, the same conditions are hard to measure again. So can the missing samples be filled in afterwards?",
        },
      },
      {
        keyword: "Expected-interval correction",
        title: "Fill in missing samples at the expected interval",
        scene: SCENES.corrected,
        body: [
          "HdrHistogram's recordValueWithExpectedInterval, given a value larger than the expected interval, also records a series of decreasingly smaller values down to the expected interval. This **expected-interval correction** fills in what the stalled loop would have recorded had it kept its schedule. In the HdrHistogram README example, sampling every 10 ms with a 100 second pause that leaves a single sample, the raw results show about 99.99% at 1 ms or below, and the corrected ones only about 50%.",
          "In this scene the closed loop's records are corrected at a 20 ms interval. In this simulation p99 rises from 2 ms to 252 ms, close to the open loop's 242 ms. In the recorded run, correcting the closed-loop records at 8 ms gave 19,584 values with p99 809.15 ms, close to the open loop's 812.44 ms. hdrhistogram-go v1.4.0 RecordCorrectedValue gave p99 808.45 ms.",
        ],
        note: {
          kind: "cost",
          text: "The correction is an estimate that assumes the loop would have sent at every expected interval. The HdrHistogram docs say the at-recording correction and the post-recording copyCorrectedForCoordinatedOmission are mutually exclusive, and only one should be used on a given data set.",
        },
      },
    ],
  },
};
