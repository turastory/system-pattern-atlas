import type { SceneId } from "@/entities/pattern/catalog/red-method/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/red-method.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/red-method에서 한 머신으로 기록한 로컬 실행입니다
// (14코어 호스트의 colima VM 4 vCPU, Prometheus 3.8.0, client_golang v1.25.0).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The view of the recorded run the chapter's animation replays. */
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
        term: "자원 지표",
        gloss: "CPU, 메모리처럼 서버나 자원이 얼마나 바쁜지 보여 주는 지표입니다.",
      },
      {
        term: "Rate",
        gloss: "서비스가 받는 초당 요청 수입니다. 요청 카운터에 rate()를 씌워 읽습니다.",
      },
      {
        term: "Errors",
        gloss: "요청 가운데 실패한 수입니다. 전체 요청 수로 나눠 오류 비율로 봅니다.",
      },
      {
        term: "Duration",
        gloss: "요청이 걸린 시간의 분포입니다. 히스토그램으로 모아 백분위수로 읽습니다.",
      },
      {
        term: "포화도",
        gloss: "자원이 얼마나 찼는지, 처리하지 못하고 기다리는 일이 얼마나 되는지입니다.",
      },
      {
        term: "USE 방법",
        gloss: "자원마다 사용률, 포화도, 오류를 확인하는 방법입니다.",
        slug: "use-method",
      },
    ],
    chapters: [
      {
        keyword: "자원 지표",
        title: "CPU로 서비스 상태 보기",
        scene: "cpu",
        body: [
          "서비스를 처음 모니터링하면 CPU와 메모리 같은 **자원 지표**부터 봅니다. 서버가 얼마나 바쁜지는 알려 주지만, 요청이 성공했는지는 알려 주지 않습니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. client_golang으로 계측한 Go 서비스의 라우트 넷(items, search, cart, checkout)에 초당 100건을 보내고, 30초마다 장애를 하나씩 넣었습니다. search 요청의 5% 실패, cart 요청 3%에 400ms 지연, checkout 뒤 작업자의 지연입니다. 20초부터 120초까지 서비스 프로세스의 CPU는 3.6%에서 6.1% 사이였고, 장애 구간에서도 오르지 않았습니다.",
        ],
        note: {
          kind: "limit",
          text: "그동안 부하 생성기는 실패 응답 51건을 받았습니다. CPU는 사용자가 겪은 실패를 보여 주지 않습니다. 그렇다면 서버 대신 요청을 세면 어떨까요? 요청을 받는 서비스마다 요청 수, 오류, 소요 시간을 보는 방법이 RED이고, 첫 번째가 **Rate**입니다.",
        },
      },
      {
        keyword: "Rate",
        title: "라우트마다 초당 요청 수 세기",
        scene: "rate",
        body: [
          "Tom Wilkie는 2015년에 마이크로서비스를 위한 모니터링 방법으로 RED를 만들었습니다. 서비스마다 **Rate**(초당 요청 수), Errors(실패한 요청 수), Duration(요청이 걸린 시간)을 봅니다. Prometheus 문서도 온라인 서비스의 핵심 지표로 처리한 요청 수, 오류, 지연을 듭니다.",
          "서비스는 요청마다 카운터 __http_requests_total__을 라우트와 상태 코드 라벨로 올렸고, rate()로 초당 요청 수를 읽었습니다. 라벨에는 실제 경로 대신 라우트 패턴을 넣습니다. 이 실행에서 네 라우트의 요청 수는 초당 40, 30, 20, 10건으로 장애 내내 그대로였습니다.",
        ],
        note: {
          kind: "limit",
          text: "요청 수는 들어온 양만 셉니다. search가 요청의 5%를 실패하는 동안에도 search의 rate는 초당 30건 그대로였습니다. 실패한 요청을 따로 세면 어떨까요? 이것이 **Errors**입니다.",
        },
      },
      {
        keyword: "Errors",
        title: "실패한 요청의 비율 보기",
        scene: "errors",
        body: [
          "**Errors**는 실패한 요청 수입니다. Prometheus 문서는 실패를 세는 카운터와 함께 전체 시도 수를 나타내는 지표를 두라고 합니다. 둘을 나누면 오류 비율이 됩니다. 이 실행은 5xx 응답만 오류로 셌습니다.",
          "30초부터 search 요청의 5%가 500으로 끝났습니다. 58초에 20초 창으로 읽은 search의 5xx 비율은 5.2%였습니다. 라우트를 모두 합친 비율은 1.6%였습니다. 다른 세 라우트의 정상 요청이 분모에 더해졌기 때문입니다.",
        ],
        note: {
          kind: "limit",
          text: "60초부터 cart 요청의 3%가 400ms씩 늦어졌지만, 오류 비율은 모든 라우트에서 0이었습니다. 느린 성공은 오류로 세지 않습니다. 요청이 걸린 시간을 따로 보면 어떨까요? 이것이 **Duration**입니다.",
        },
      },
      {
        keyword: "Duration",
        title: "소요 시간을 분포로 보기",
        scene: "duration",
        body: [
          "**Duration**은 요청이 걸린 시간의 분포입니다. 평균은 느린 소수를 가리므로 [백분위수](percentiles)로 봅니다. 서비스는 라우트별 히스토그램 __http_request_duration_seconds__에 요청마다 걸린 시간을 넣었고, 버킷 경계는 OpenTelemetry HTTP 지표 규약이 권하는 값을 썼습니다. 라우트별 p99는 histogram_quantile()로 구했습니다.",
          "88초에 읽은 cart의 p99는 350ms로, 정상일 때의 48ms에서 뛰었습니다. 중앙값은 17ms대 그대로였고, 평균은 18.0ms에서 22.9ms로 조금 올랐습니다. 라우트를 모두 합친 p99는 59ms였습니다. 60초부터 88초까지 250ms를 넘긴 cart 요청은 10건으로, 이 구간 전체 요청 약 2,800건의 0.4%였습니다. 1%보다 적어서 합친 p99에는 거의 드러나지 않았습니다.",
        ],
        note: {
          kind: "cost",
          text: "라우트별 히스토그램은 라우트 수에 버킷 수를 곱한 만큼 시계열을 만듭니다. 이 실행에서 라우트 넷의 지연 히스토그램은 시계열 60개였고, 사용자 ID 같은 값을 라벨에 넣으면 [지표 카디널리티](cardinality)가 폭발합니다. 그런데 RED 세 값이 모두 멀쩡해도 서비스 안에서는 일이 쌓일 수 있습니다. RED가 보지 않는 것은 무엇일까요?",
        },
      },
      {
        keyword: "포화도",
        title: "RED가 놓치는 쌓이는 일",
        scene: "queue",
        body: [
          "checkout은 작업을 큐에 넣고 바로 202를 돌려줍니다. 큐는 작업자 둘이 비웁니다. 90초부터 작업자가 작업 하나에 400ms를 쓰자 초당 10건이 들어오고 5건이 처리됐습니다. 118초에 큐에는 134건이 쌓여 있었습니다.",
          "같은 시각 checkout의 RED는 초당 10건, 오류 0.0%, p99 21ms였습니다. 응답 시간에는 큐에 넣는 데까지만 들어가기 때문입니다. 자원이 얼마나 찼는지를 **포화도**라고 합니다. Google SRE 책의 [네 가지 황금 신호](golden-signals)는 지연, 트래픽, 오류에 포화도를 더하고, Grafana 블로그는 이것을 RED에 포화도를 더한 것이라고 설명합니다. Prometheus 문서는 비동기로 처리하는 단계마다 들어온 항목, 처리 중인 항목, 내보낸 항목을 세라고 합니다. 이렇게 쌓이는 일은 [큐 적체](queue-backlog)로 이어집니다.",
          "자원마다 사용률, 포화도, 오류를 확인하는 방법이 **USE 방법**입니다. Tom Wilkie는 USE와 RED를 같은 시스템을 보는 두 관점이라고 하며 함께 쓰라고 권합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Resource metrics",
        gloss: "Metrics such as CPU and memory that show how busy a server or resource is.",
      },
      {
        term: "Rate",
        gloss: "Requests per second a service receives, read with rate() over a request counter.",
      },
      {
        term: "Errors",
        gloss: "How many of those requests fail, read as a ratio to all requests.",
      },
      {
        term: "Duration",
        gloss:
          "The distribution of how long requests take, collected in a histogram and read as percentiles.",
      },
      {
        term: "Saturation",
        gloss: "How full a resource is: how much work waits because it cannot be served yet.",
      },
      {
        term: "USE Method",
        gloss: "A method that checks utilization, saturation and errors for every resource.",
        slug: "use-method",
      },
    ],
    chapters: [
      {
        keyword: "Resource metrics",
        title: "Watch the service through its CPU",
        scene: "cpu",
        body: [
          "Monitoring a service usually starts with **resource metrics** such as CPU and memory. They tell you how busy the server is, not whether requests succeed.",
          "This scene is a local run recorded on one machine. A Go service instrumented with client_golang got 100 requests per second across four routes (items, search, cart, checkout), and an incident went in every 30 s: 5% of search requests failing, 400 ms added to 3% of cart requests, and slow workers behind checkout. From 20 s to 120 s the service process used between 3.6% and 6.1% of a CPU, and it did not rise during the incidents.",
        ],
        note: {
          kind: "limit",
          text: "Meanwhile the load generator received 51 failed responses. CPU does not show the failures users saw. What if you counted requests instead of watching the server? Watching requests, errors and duration for every service is RED, and the first of the three is **Rate**.",
        },
      },
      {
        keyword: "Rate",
        title: "Count requests per second by route",
        scene: "rate",
        body: [
          "Tom Wilkie created the RED Method in 2015 as a monitoring philosophy for microservices. For each service you watch **Rate** (requests per second), Errors (how many of them fail) and Duration (how long they take). The Prometheus docs likewise name the number of performed queries, errors and latency as the key metrics of an online-serving system.",
          "The service incremented the counter __http_requests_total__ with route and status code labels on every request, and rate() turned it into requests per second. The label holds the route pattern, not the raw path. In this run the four routes stayed at 40, 30, 20 and 10 requests per second through every incident.",
        ],
        note: {
          kind: "limit",
          text: "Rate counts only what comes in. While search failed 5% of its requests, its rate stayed at 30 per second. What if failed requests were counted separately? That is **Errors**.",
        },
      },
      {
        keyword: "Errors",
        title: "Watch the share of requests that fail",
        scene: "errors",
        body: [
          "**Errors** is the number of requests that fail. The Prometheus docs say a counter of failures should come with some other metric for the total number of attempts. Dividing one by the other gives the error ratio. This run counted only 5xx responses as errors.",
          "From 30 s on, 5% of search requests ended in a 500. Read at 58 s over a 20 s window, search's 5xx share was 5.2%. Summed over all routes the share was 1.6%, because the other three routes' successful requests joined the denominator.",
        ],
        note: {
          kind: "limit",
          text: "From 60 s on, 3% of cart requests took 400 ms longer, yet the error ratio was 0 on every route. A slow success is not an error. What if the time requests take were watched separately? That is **Duration**.",
        },
      },
      {
        keyword: "Duration",
        title: "Watch duration as a distribution",
        scene: "duration",
        body: [
          "**Duration** is the distribution of how long requests take. An average hides the slow few, so you read it as [percentiles](percentiles). The service observed each request in the per-route histogram __http_request_duration_seconds__, with the bucket boundaries the OpenTelemetry HTTP metrics conventions recommend, and histogram_quantile() gave the p99 of each route.",
          "Read at 88 s, cart's p99 was 350 ms, up from 48 ms when healthy. Its median stayed in the 17 ms range and its average rose a little, from 18.0 ms to 22.9 ms. The p99 over all routes was 59 ms. From 60 s to 88 s, 10 cart requests took over 250 ms, 0.4% of the roughly 2,800 requests in that span. That is under 1%, so the combined p99 barely showed them.",
        ],
        note: {
          kind: "cost",
          text: "A per-route histogram makes as many series as routes times buckets. In this run the four routes' latency histogram was 60 series, and putting a value such as a user ID into a label makes the [metric cardinality](cardinality) explode. Yet work can pile up inside a service while all three RED numbers look fine. What does RED not watch?",
        },
      },
      {
        keyword: "Saturation",
        title: "The work RED does not see piling up",
        scene: "queue",
        body: [
          "checkout puts a job on a queue and answers 202 at once. Two workers drain the queue. From 90 s on each job took a worker 400 ms, so 10 jobs a second came in and 5 were done. At 118 s the queue held 134 jobs.",
          "At the same moment checkout's RED read 10 requests per second, 0.0% errors and a p99 of 21 ms, because the response time covers only putting the job on the queue. How full a resource is, is its **saturation**. The [Four Golden Signals](golden-signals) in Google's SRE book add saturation to latency, traffic and errors, and the Grafana blog describes them as RED with saturation added. The Prometheus docs say to track, for each stage of offline processing, the items coming in, those in progress and those sent out. Work piling up like this becomes a [queue backlog](queue-backlog).",
          "Checking utilization, saturation and errors for every resource is the **USE Method**. Tom Wilkie calls USE and RED two different views on the same system and recommends using both.",
        ],
      },
    ],
  },
};
