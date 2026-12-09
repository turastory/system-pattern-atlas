import type { SceneId } from "@/entities/pattern/catalog/littles-law/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/littles-law.tsv
// 기록한 실행: research/verify/littles-law/run.sh (results.tsv, recordedRuns.ts). 1장의 예는 만든 예입니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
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
        term: "리틀의 법칙",
        gloss:
          "시스템 안의 평균 항목 수 L이 평균 도착률 λ와 항목이 머무는 평균 시간 W의 곱이라는 관계(L = λW)입니다.",
      },
      {
        term: "λW",
        gloss:
          "초당 요청 수와 평균 지연의 곱으로 구한 평균 동시 요청 수입니다. 지연 히스토그램 합계의 증가율과 같습니다.",
      },
      {
        term: "워커 풀 크기",
        gloss:
          "초당 요청 수와 워커를 쥐는 시간의 곱이 평균적으로 바쁜 워커 수이고, 여기에 여유를 더해 풀 크기를 정합니다.",
      },
      {
        term: "안정 상태",
        gloss:
          "도착률과 체류 시간의 장기 평균이 존재하고 유한한 상태입니다. 큐가 끝없이 자라면 이 평균이 정해지지 않습니다.",
      },
      {
        term: "백분위수",
        gloss:
          "요청을 지연 순으로 세웠을 때 p%가 그 값 이하인 지점입니다. p99는 가장 느린 1% 근처를 봅니다.",
        slug: "percentiles",
      },
    ],
    chapters: [
      {
        keyword: "리틀의 법칙",
        title: "시스템 안 평균 요청 수를 넓이로 세기",
        scene: "area",
        body: [
          "**리틀의 법칙**은 시스템 안의 평균 항목 수 L이 평균 도착률 λ와 항목이 시스템 안에 머무는 평균 시간 W의 곱이라는 관계입니다(L = λW). John D. C. Little이 1961년 Operations Research에 증명을 실었습니다. 서버라면 L은 처리 중이거나 기다리는 요청 수, λ는 초당 요청 수, W는 요청 하나가 서버 안에 머무는 평균 시간입니다.",
          "장면은 설명을 위해 만든 예입니다. 4초 동안 요청 3개가 들어와 2초, 2초, 1초 머물고 나갑니다. 시간에 따른 요청 수 그래프 아래 넓이는 5 요청-초입니다. 넓이를 4초로 나누면 L = 1.25, 요청 3개로 나누면 W = 5/3초이고, λ = 3/4이라 L = λW가 정확히 맞습니다. Little은 줄에 선 항목이 세어지는 동안 기다린 시간도 쌓고 있어서, 같은 넓이를 L과 W에 두 번 쓸 수 있다고 설명합니다.",
        ],
        note: {
          kind: "limit",
          text: "도착 간격, 서비스 시간, 서버 수, 처리 순서에 대한 가정이 없습니다. 실제 서버에 부하를 걸어도 그대로 맞을까요?",
        },
      },
      {
        keyword: "λW",
        title: "실제 서버에서 L과 λW 비교하기",
        scene: "sweep",
        body: [
          "이 항목의 기록은 go test 안에서 실제 HTTP 서버(httptest)를 띄웠습니다. 요청은 워커 8개 가운데 하나를 기다렸다가 20ms 동안 쥐고 나갑니다. 부하 생성기는 앞 요청이 끝나기를 기다리지 않고 정해진 시각에 요청을 보내므로 서버가 느려져도 도착률이 줄지 않습니다. 앞 요청을 기다리는 도구에서 생기는 측정 문제는 [조정된 누락](coordinated-omission)에서 다룹니다.",
          "초당 100, 200, 300, 360건을 목표로 6초씩 보냈고, 실제 도착률은 초당 95.5, 201.2, 299.2, 346.3건이었습니다. L은 1.934, 4.128, 6.625, 10.001이었고, **λW**는 1.936, 4.133, 6.641, 10.038이었습니다. 차이는 모두 0.38% 이하였습니다. 5ms마다 읽은 동시 요청 게이지의 평균도 λW와 2.08% 안에서 맞았습니다.",
          "λW는 게이지 없이도 구할 수 있습니다. 지연 히스토그램의 합계는 요청마다 W초씩 늘어나므로, Prometheus에서 합계의 rate가 곧 λW입니다. 이 항목의 설정 예시가 이 계산을 __recording rule__로 두고 promtool로 검사합니다.",
        ],
        note: {
          kind: "limit",
          text: "평균 요청 수를 알면 워커를 몇 개 둬야 하는지도 정할 수 있을까요?",
        },
      },
      {
        keyword: "워커 풀 크기",
        title: "목표 처리량과 서비스 시간으로 워커 수 정하기",
        scene: "pool",
        body: [
          "워커만 떼어 법칙을 적용하면 평균적으로 바쁜 워커 수는 초당 요청 수와 워커를 쥐는 시간의 곱입니다. 초당 300건이 20ms씩 쥐면 6개입니다. 이보다 적으면 따라가지 못합니다. 예시 코드의 Workers는 이 곱을 목표 __이용률__ 0.75로 나눠 **워커 풀 크기** 8을 냅니다. [커넥션 풀링](connection-pooling)도 같은 계산으로 풀 크기를 어림합니다.",
          "같은 초당 300건을 워커 12, 8, 6, 4개에 보냈습니다. 평균 체류 시간은 20.30, 22.20, 121.88, 1088.47ms였고, p99는 24.77, 35.71, 200.79, 3193.07ms였습니다. 곱과 같은 6개는 초당 293건을 처리해 거의 따라갔지만 줄이 생겼고, 4개는 초당 196.8건만 처리했습니다.",
        ],
        note: {
          kind: "cost",
          text: "이용률 0.75는 평균적으로 워커 8개 가운데 2개를 비워 두는 값입니다. 그런데 워커 4개처럼 도착이 처리 용량을 넘으면, 이 법칙으로 낸 숫자를 믿을 수 있을까요?",
        },
      },
      {
        keyword: "안정 상태",
        title: "큐가 계속 자라 평균이 정해지지 않는 서버",
        scene: "unstable",
        body: [
          "워커 4개는 20ms씩 쥐면 초당 200건까지 처리합니다. 초당 299.2건이 들어오자 처리는 초당 196.8건이었고, 6초가 끝났을 때 서버 안에 614건이 남아 있었습니다. 앞 3초에 도착한 요청은 평균 0.85초, 뒤 3초에 도착한 요청은 2.46초 머물렀습니다. 오래 잴수록 W가 커지므로 정해진 평균이 없습니다.",
          "Little의 표본 경로 정리는 장기 평균 λ와 W가 존재하고 유한하면 L도 존재하고 L = λW라고 말합니다. 이 실행은 그런 **안정 상태**가 아닙니다. 6초 구간의 L은 323.3이었고, 그 구간에 완료된 요청의 W로 구한 λW는 325.6이었지만, 그 구간에 도착한 모든 요청의 W(1.63초)로 구하면 λW는 489.1이었습니다. 구간 끝에 남은 요청의 시간을 어느 평균에 넣느냐에 따라 숫자가 달라집니다.",
          "Little은 유한 구간 [0, T]에서는 같은 구간의 평균끼리 L = λW가 정확히 맞는다고 증명하면서, 그것은 이미 일어난 표본 경로를 두고서이며 예측이 아니라 측정의 일이라고 씁니다. 처리가 도착을 따라가지 못해 쌓이는 큐는 [큐 적체](queue-backlog)에서 다룹니다.",
        ],
        note: {
          kind: "limit",
          text: "안정적인 서버라면 평균만 보고 풀 크기와 지연 목표를 정해도 될까요?",
        },
      },
      {
        keyword: "백분위수",
        title: "평균이 가리는 꼬리 지연",
        scene: "tail",
        body: [
          "L, λ, W는 모두 평균이고, 이 법칙은 평균끼리의 관계입니다. 워커 8개 서버에 부하를 올리자 평균 체류 시간은 20.28, 20.54, 22.20, 28.99ms로 1.43배 늘었지만, p99는 21.03, 28.16, 35.71, 58.08ms로 2.76배 늘었습니다. 평균으로 정한 풀 크기는 꼬리 지연을 약속하지 않으므로, 지연은 **백분위수**로 따로 봐야 합니다.",
          "Little은 큐가 길어지면 메모리와 스레드 전환 같은 비용이 서비스를 느리게 해 큐가 비선형으로 커질 수 있다고 쓰고, 이것은 이 법칙에서 나오지 않는 2차 효과라 따로 모델이 필요하다고 설명합니다. 이 법칙은 측정한 세 값이 서로 맞는지 알려 주지만, 부하가 늘 때 W가 얼마가 될지는 알려 주지 않습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Little's law",
        gloss:
          "The average number of items in a system, L, equals the average arrival rate λ times the average time an item spends in it, W (L = λW).",
      },
      {
        term: "λW",
        gloss:
          "The mean number of requests in flight, from requests per second times mean latency. It equals the rate of a latency histogram's sum.",
      },
      {
        term: "Pool size",
        gloss:
          "Requests per second times the time each holds a worker is the mean number of busy workers; a pool is that plus headroom.",
      },
      {
        term: "Steady state",
        gloss:
          "A state where the long-run averages of arrival rate and time in the system exist and are finite. A queue that grows without end has no such averages.",
      },
      {
        term: "Percentiles",
        gloss:
          "The point at or below which p% of requests fall when sorted by latency. p99 looks at the slowest 1%.",
        slug: "percentiles",
      },
    ],
    chapters: [
      {
        keyword: "Little's law",
        title: "Count the mean number inside as an area",
        scene: "area",
        body: [
          "**Little's law** says the average number of items in a system, L, equals the average arrival rate λ times the average time an item spends in the system, W (L = λW). John D. C. Little published the proof in Operations Research in 1961. For a server, L is the requests being served or waiting, λ the requests per second, and W the mean time one request spends in the server.",
          "The scene is a constructed example. Three requests arrive within 4 s and stay 2 s, 2 s and 1 s. The area under the number-in-system curve is 5 request-seconds. Divided by the 4 s, it gives L = 1.25; divided by the 3 requests, W = 5/3 s; with λ = 3/4, L = λW holds exactly. Little explains that an item in queue is also waiting: while it is counted, it is accumulating time, so the same area serves for both L and W.",
        ],
        note: {
          kind: "limit",
          text: "Nothing is assumed about interarrival times, service times, the number of servers or the order of service. Does it still hold on a real server under load?",
        },
      },
      {
        keyword: "λW",
        title: "Compare L with λW on a real server",
        scene: "sweep",
        body: [
          "This entry's recorded runs start a real HTTP server (httptest) inside go test. A request waits for one of 8 workers, holds it for 20 ms and leaves. The load generator sends each request at its scheduled time without waiting for earlier ones, so the arrival rate does not drop when the server slows down. The measurement problem of tools that wait for the previous request is covered in [coordinated omission](coordinated-omission).",
          "The runs targeted 100, 200, 300 and 360 requests a second for 6 s each, and the measured arrival rates were 95.5, 201.2, 299.2 and 346.3 a second. L was 1.934, 4.128, 6.625 and 10.001, and **λW** was 1.936, 4.133, 6.641 and 10.038. Every gap was 0.38% or less. The in-flight gauge read every 5 ms and averaged also stayed within 2.08% of λW.",
          "λW needs no gauge. A latency histogram's sum grows by W seconds per request, so in Prometheus the rate of the sum is λW. This entry's config example keeps that calculation as a __recording rule__ and checks it with promtool.",
        ],
        note: {
          kind: "limit",
          text: "If the mean number of requests is known, can it also tell how many workers to run?",
        },
      },
      {
        keyword: "Pool size",
        title: "Pick the worker count from target throughput and service time",
        scene: "pool",
        body: [
          "Applied to the workers alone, the law says the mean number of busy workers is requests per second times the time each holds a worker. 300 a second at 20 ms each is 6; fewer cannot keep up. The example code's Workers divides that product by a target __utilization__ of 0.75 and returns a **pool size** of 8. [Connection pooling](connection-pooling) estimates its pool size with the same calculation.",
          "The same 300 a second went to 12, 8, 6 and 4 workers. The mean time in the server was 20.30, 22.20, 121.88 and 1088.47 ms, and the p99 was 24.77, 35.71, 200.79 and 3193.07 ms. Six, the product itself, completed 293 a second, nearly keeping up but with a queue; four completed only 196.8 a second.",
        ],
        note: {
          kind: "cost",
          text: "A utilization of 0.75 keeps 2 of the 8 workers free on average. And when arrivals exceed capacity, as on 4 workers, can the numbers from the law still be trusted?",
        },
      },
      {
        keyword: "Steady state",
        title: "A server whose queue keeps growing has no settled average",
        scene: "unstable",
        body: [
          "Four workers holding 20 ms each complete at most 200 requests a second. With 299.2 a second arriving they completed 196.8 a second, and when the 6 s ended 614 requests were still inside. Requests that arrived in the first 3 s stayed 0.85 s on average, those in the last 3 s 2.46 s. The longer the measurement, the larger W, so there is no settled average.",
          "Little's sample path theorem says that if the long-run averages λ and W exist and are finite, L exists too and L = λW. This run is not in such a **steady state**. Over the 6 s window L was 323.3 and λW from the W of the requests completed in it was 325.6, but from the W of every request that arrived in it (1.63 s) λW was 489.1. The numbers depend on which average the time of the requests still inside at the end goes into.",
          "Little proves that over a finite interval [0, T], L = λW holds exactly for averages over that same interval, and writes that this holds after the fact, for a known sample path: it is the measurement business, not the forecasting business. A queue that builds up because processing cannot keep up with arrivals is covered in [queue backlog](queue-backlog).",
        ],
        note: {
          kind: "limit",
          text: "On a stable server, is the mean enough to set a pool size and a latency target?",
        },
      },
      {
        keyword: "Percentiles",
        title: "The tail the mean hides",
        scene: "tail",
        body: [
          "L, λ and W are all averages, and the law relates averages. As load rose on the 8-worker server, the mean time in the server went from 20.28 to 20.54, 22.20 and 28.99 ms, 1.43 times, while the p99 went from 21.03 to 28.16, 35.71 and 58.08 ms, 2.76 times. A pool sized on the mean promises nothing about the tail, so latency needs its own look through **percentiles**.",
          "Little writes that large queues add costs such as memory and switching among threads that slow the service and make the queue grow in a nonlinear way, and that this is a second-order effect, not a consequence of the law, that needs its own submodel. The law tells whether three measured numbers agree; it does not tell what W will be as load rises.",
        ],
      },
    ],
  },
};
