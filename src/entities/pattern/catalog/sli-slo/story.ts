import type { SceneId } from "@/entities/pattern/catalog/sli-slo/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/sli-slo.tsv (guide.ts와 같은 주장만 씁니다)
// 1장부터 4장의 장면과 수치는 research/verify/sli-slo에서 한 머신으로 기록한 로컬 실행입니다
// (14코어 호스트의 colima VM 4 vCPU, Prometheus 3.8.0, client_golang v1.25.0, nginx 1.30.8).
// 5장은 sli.ts로 계산한 60일 모델입니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The view of the recorded run or the model the chapter's animation replays. */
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
        term: "SLI",
        gloss:
          "서비스 수준의 한 측면을 정량으로 잰 지표입니다. 좋은 이벤트 수를 전체 이벤트 수로 나눈 비율로 둡니다.",
      },
      {
        term: "지연 SLI",
        gloss:
          "정한 임계값보다 빨리 끝난 요청의 비율입니다. 요청 수를 더해 어느 기간으로도 다시 구합니다.",
      },
      {
        term: "SLO",
        gloss: "SLI로 잰 서비스 수준의 목표 값이나 범위입니다. 4주 같은 기간 위에서 판정합니다.",
      },
      {
        term: "오류 예산",
        gloss: "SLO를 놓쳐도 되는 비율입니다. 100%에서 SLO를 뺀 만큼입니다.",
        slug: "error-budget",
      },
      {
        term: "측정 위치",
        gloss:
          "SLI를 세는 곳입니다. 서버, 로드 밸런서, 클라이언트로 갈수록 사용자가 겪은 실패를 더 많이 셉니다.",
      },
      {
        term: "롤링 창",
        gloss:
          "판정하는 날까지 최근 며칠을 보는 기간입니다. 달력 창은 달력 경계에서 새로 시작합니다.",
      },
    ],
    chapters: [
      {
        keyword: "SLI",
        title: "좋은 요청의 비율로 서비스 재기",
        scene: "availability",
        body: [
          "Google SRE 책은 **SLI**(service level indicator)를 서비스 수준의 한 측면을 신중하게 정의해 정량으로 잰 지표라고 정의합니다. SRE Workbook은 SLI를 좋은 이벤트 수를 전체 이벤트 수로 나눈 비율로 두라고 합니다. 0%는 아무것도 동작하지 않는 상태, 100%는 아무것도 고장 나지 않은 상태입니다. 가용성 SLI라면 5xx로 끝나지 않은 요청의 비율입니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. Go 서비스를 nginx 뒤에 두고 300초 동안 초당 100건을 보냈고, Prometheus 3.8.0이 서비스의 카운터를 1초마다 수집했습니다. 150초부터 60초 동안 100건에 1건이 500으로 끝났습니다. 서비스가 센 요청은 29,501건, 그중 좋은 요청은 29,441건이었고, 가용성 SLI는 99.797%였습니다.",
        ],
        note: {
          kind: "limit",
          text: "이 비율은 실패만 셉니다. 응답이 늦어도 200으로 끝나면 좋은 요청입니다. 느린 요청은 어떻게 셀까요? 임계값을 정해 나누는 것이 **지연 SLI**입니다.",
        },
      },
      {
        keyword: "지연 SLI",
        title: "임계값보다 빠른 요청의 비율로 지연 재기",
        scene: "latency",
        body: [
          "SRE Workbook은 **지연 SLI**를 정한 임계값보다 빠른 요청의 비율로 둡니다. Google SRE 책의 SLO 예도 Get RPC 호출의 99%가 100ms 안에 끝난다는 식입니다. Prometheus 문서는 이런 SLO를 히스토그램에서 정확히 계산하려면 정확히 그 임계값을 상한으로 하는 버킷을 두라고 합니다.",
          "60초부터 60초 동안 33건에 1건이 150ms를 더 기다렸습니다. 10초 창 30개 가운데 6개의 p99가 100ms를 넘었고, 가장 높은 창은 183.9ms였습니다. 창 p99 30개의 평균은 75.1ms, 실행 전체 요청의 p99는 58.5ms로 서로 달랐습니다. Prometheus 문서는 분위수를 평균 내면 통계적으로 의미 없는 값이 된다고 적습니다([백분위수와 평균](percentiles)). 100ms 이하로 끝난 요청은 5xx가 아닌 29,441건 중 29,259건, 99.38%였습니다. 요청 수는 더할 수 있으므로 어느 기간으로 잘라도 이 비율은 다시 구해집니다.",
        ],
        note: {
          kind: "cost",
          text: "임계값을 바꾸면 히스토그램 버킷도 바꿔야 합니다. 이제 SLI가 둘 생겼습니다. 이 숫자가 충분히 좋은지는 무엇으로 판단할까요? 그 기준이 **SLO**입니다.",
        },
      },
      {
        keyword: "SLO",
        title: "목표 값을 정하고 판정하기",
        scene: "objective",
        body: [
          "Google SRE 책은 **SLO**(service level objective)를 SLI로 잰 서비스 수준의 목표 값이나 범위라고 정의합니다. SLA는 SLO를 지키거나 놓쳤을 때의 결과를 담은 사용자와의 계약입니다. 책은 SLO를 늘 지키라고 요구하는 것은 비현실적이고 바람직하지도 않다며, SLO를 놓쳐도 되는 비율인 **오류 예산**을 두고 매일이나 매주 추적하라고 합니다.",
          "이 실행에서 서비스가 센 가용성 SLI는 99.797%였습니다. 목표가 99%면 지켰고, 99.9%면 놓쳤습니다. 같은 300초의 요청이 목표에 따라 다르게 판정됩니다. 장면의 선은 99.9% 아래로 내려간 구간에서 빨간색입니다.",
        ],
        note: {
          kind: "limit",
          text: "이 판정은 서비스가 센 요청만 봅니다. 서비스에 닿지 못한 요청은 이 숫자에 없습니다. 그렇다면 어디서 세야 할까요? 이것이 **측정 위치**의 문제입니다.",
        },
      },
      {
        keyword: "측정 위치",
        title: "어디서 셀지 정하기",
        scene: "vantage",
        body: [
          "SRE Workbook은 같은 SLI를 여러 곳에서 잴 수 있다며 **측정 위치**를 비교합니다. 서버 로그는 백엔드에 닿지 못한 요청을 놓칩니다. 로드 밸런서 지표는 이미 있고 앱 서버 로그보다 사용자 경험에 가깝습니다. 클라이언트 쪽 프로브는 네트워크에 닿지 못한 오류도 잡습니다. Google SRE 책도 클라이언트에서 재지 않으면 사용자에게 영향을 주는 문제를 놓칠 수 있다고 적습니다.",
          "240초에 서비스가 5초 동안 연결을 받지 않았고, nginx는 그동안 502 Bad Gateway 응답을 502건 돌려줬습니다. 서비스 카운터의 가용성은 99.797%였고, nginx 접근 로그로 세면 30,001건 중 29,439건, 98.127%였습니다. 부하 생성기가 센 값도 같았습니다. 목표가 99%라면 서비스 기준으로는 지켰고 nginx 기준으로는 놓쳤습니다. 서버에 닿지 않은 실패는 [블랙박스 모니터링](black-box-monitoring)처럼 밖에서 재야 보입니다.",
        ],
        note: {
          kind: "limit",
          text: "어디서 세든 SLI는 어떤 기간 위의 비율입니다. 같은 장애도 기간을 어떻게 자르느냐에 따라 목표를 지키기도 놓치기도 합니다. 기간을 정하는 방법 하나가 **롤링 창**입니다.",
        },
      },
      {
        keyword: "롤링 창",
        title: "롤링 창과 달력 창 고르기",
        scene: "window",
        body: [
          "SRE Workbook은 **롤링 창**이 사용자 경험에 더 가깝고, 달력 창은 사업 계획과 프로젝트 작업에 더 가깝다고 적습니다. 롤링 창은 주말 수가 늘 같도록 주 단위로 정하라고 하고, 4주 롤링 창이 범용으로 좋았다고 합니다. Google Cloud Monitoring 문서도 롤링 기간은 가장 오래된 데이터가 계산에서 빠지고, 달력 기간은 준수 기간과 오류 예산이 달력 경계에서 초기화된다고 설명합니다.",
          "이 시뮬레이션은 하루 10만 건, 평소 하루 20건 실패에 27일 2,000건, 41일 600건의 실패를 더하고 99.9% SLO로 판정합니다. 30일 달력 창은 첫 달 99.913%로 목표를 지켰고, 둘째 달은 41일의 장애만 담아 내내 목표 위였습니다. 28일 롤링 창은 두 장애를 함께 담아 41일부터 54일까지 99.9% 아래였고, 41일에는 99.887%였습니다. 이 SLO가 허용하는 실패량을 예산처럼 쓰는 방법은 [오류 예산](error-budget)에서 다룹니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "SLI",
        gloss:
          "A quantitative measure of some aspect of the level of service, kept as good events divided by total events.",
      },
      {
        term: "Latency SLI",
        gloss:
          "The share of requests faster than a threshold. Counts add up, so it can be recomputed over any period.",
      },
      {
        term: "SLO",
        gloss:
          "A target value or range for a service level measured by an SLI, judged over a period such as four weeks.",
      },
      {
        term: "Error budget",
        gloss: "The rate at which the SLOs can be missed: 100% minus the SLO.",
        slug: "error-budget",
      },
      {
        term: "Measurement point",
        gloss:
          "Where the SLI is counted. From server to load balancer to client, more of the failures users saw get counted.",
      },
      {
        term: "Rolling window",
        gloss:
          "A period of the most recent days up to the day judged. A calendar window starts over at calendar boundaries.",
      },
    ],
    chapters: [
      {
        keyword: "SLI",
        title: "Measure the service as a share of good requests",
        scene: "availability",
        body: [
          "The Google SRE book defines an **SLI** (service level indicator) as a carefully defined quantitative measure of some aspect of the level of service that is provided. The SRE Workbook recommends treating the SLI as the number of good events divided by the total number of events: 0% means nothing works, and 100% means nothing is broken. For availability, it is the share of requests that did not end in a 5xx.",
          "This scene is a local run recorded on one machine. A Go service sat behind nginx and got 100 requests per second for 300 s, and Prometheus 3.8.0 scraped the service's counters every second. From 150 s for 60 s, 1 request in 100 ended with a 500. The service counted 29,501 requests, 29,441 of them good: an availability SLI of 99.797%.",
        ],
        note: {
          kind: "limit",
          text: "This ratio only counts failures. A late response that ends with a 200 is still a good request. How should slow requests be counted? Splitting them at a threshold is the **latency SLI**.",
        },
      },
      {
        keyword: "Latency SLI",
        title: "Measure latency as the share faster than a threshold",
        scene: "latency",
        body: [
          "The SRE Workbook defines **latency SLIs** as the proportion of requests that are faster than defined thresholds. The Google SRE book's example SLO reads the same way: 99% of Get RPC calls will complete in less than 100 ms. The Prometheus docs say that to compute such an SLO exactly from a histogram, configure a bucket whose upper bound is exactly that threshold.",
          "From 60 s for 60 s, 1 request in 33 waited 150 ms more. Of the 30 windows of 10 s, 6 had a p99 over 100 ms, the highest 183.9 ms. The mean of the 30 window p99s was 75.1 ms, while the p99 of all requests in the run was 58.5 ms. The Prometheus docs say averaging quantiles yields statistically nonsensical values ([percentiles](percentiles)). 29,259 of the 29,441 requests that did not end in a 5xx finished within 100 ms: 99.38%. Request counts add up, so this share can be recomputed for any period.",
        ],
        note: {
          kind: "cost",
          text: "Changing the threshold means changing the histogram's buckets. There are now two SLIs. What decides whether these numbers are good enough? That target is the **SLO**.",
        },
      },
      {
        keyword: "SLO",
        title: "Set a target and judge against it",
        scene: "objective",
        body: [
          "The Google SRE book defines an **SLO** (service level objective) as a target value or range of values for a service level that is measured by an SLI. An SLA is a contract with users that includes consequences of meeting or missing the SLOs it contains. The book says it is both unrealistic and undesirable to insist that SLOs be met 100% of the time, and instead allows an **error budget**, a rate at which the SLOs can be missed, tracked daily or weekly.",
          "In this run the availability SLI the service counted was 99.797%. Against a 99% target it met the SLO; against 99.9% it missed it. The same 300 s of requests is judged differently by the target. The scene's line is red where it fell under 99.9%.",
        ],
        note: {
          kind: "limit",
          text: "This verdict only sees requests the service counted. Requests that never reached it are not in the number. Where should requests be counted, then? That is the question of the **measurement point**.",
        },
      },
      {
        keyword: "Measurement point",
        title: "Choose where to count",
        scene: "vantage",
        body: [
          "The SRE Workbook compares the places the same SLI can be measured, its **measurement points**. Server logs miss requests that fail to reach the backend. Load balancer metrics are already available and closer to the user's experience than the application server's logs. Client-side probes also catch errors when requests cannot reach the network. The Google SRE book likewise says that not measuring at the client can miss a range of problems that affect users.",
          "At 240 s the service stopped accepting connections for 5 s, and nginx answered 502 Bad Gateway 502 times. The service's counters gave an availability of 99.797%; nginx's access log gave 29,439 of 30,001, or 98.127%. The load generator counted the same. Against a 99% target, the service met it and nginx missed it. Failures that never reach the server only show when measured from outside, as in [black-box monitoring](black-box-monitoring).",
        ],
        note: {
          kind: "limit",
          text: "Wherever it is counted, an SLI is a share over some period. The same incident can meet or miss the target depending on how the period is cut. One way to set the period is the **rolling window**.",
        },
      },
      {
        keyword: "Rolling window",
        title: "Pick a rolling or a calendar window",
        scene: "window",
        body: [
          "The SRE Workbook says **rolling windows** are more closely aligned with user experience, and calendar windows with business planning and project work. It recommends a rolling window of an integral number of weeks, so it always contains the same number of weekends, and found four weeks a good general-purpose interval. The Google Cloud Monitoring docs likewise say that with a rolling period the oldest data drops out of the calculation, while with a calendar period the compliance period and error budget reset on calendar boundaries.",
          "This simulation has 100,000 requests a day, 20 of them bad, plus 2,000 bad on day 27 and 600 on day 41, judged against a 99.9% SLO. The 30-day calendar window met the target in the first month at 99.913%, and the second month held only the day 41 incident and stayed above it throughout. The 28-day rolling window held both incidents and was under 99.9% from day 41 to day 54, at 99.887% on day 41. Spending what this SLO allows as a budget is the subject of [error budget](error-budget).",
        ],
      },
    ],
  },
};
