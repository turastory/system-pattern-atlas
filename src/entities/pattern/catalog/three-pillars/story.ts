import type { SceneId } from "@/entities/pattern/catalog/three-pillars/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/three-pillars.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/three-pillars에서 한 머신으로 기록한 로컬 실행입니다
// (14코어 호스트의 colima VM 4 vCPU, prom/prometheus v3.8.0, OpenTelemetry Go SDK 1.48).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded runs the chapter's animation replays. */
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
        term: "지표",
        gloss: "실행 중에 잰 측정을 시간 구간마다 통계로 합친 숫자입니다.",
        slug: "metric-types",
      },
      {
        term: "로그",
        gloss: "사건 하나를 시각과 함께 남긴 기록입니다.",
      },
      {
        term: "트레이스",
        gloss: "요청 하나가 서비스들을 지나는 경로를 스팬의 트리로 남긴 기록입니다.",
        slug: "distributed-tracing",
      },
      {
        term: "exemplar",
        gloss: "지표의 한 값에 붙인, 그 값을 낸 트레이스 같은 바깥 데이터에 대한 참조입니다.",
      },
      {
        term: "와이드 이벤트",
        gloss: "요청마다 서비스마다 한 번, 필드를 얼마든지 담아 남기는 구조화 이벤트입니다.",
      },
    ],
    chapters: [
      {
        keyword: "지표",
        title: "지표로 이상 알아차리기",
        scene: "metrics",
        body: [
          "OpenTelemetry는 신호를 시스템의 활동을 설명하는 출력으로 정의하고 트레이스, 지표, 로그를 지원합니다. **지표**는 실행 중에 잰 측정이고, 많은 측정을 시간 구간마다 통계로 합친 집계 정보를 줍니다. Google SRE 책은 모니터링이 답할 두 질문으로 무엇이 고장 났는지와 왜인지를 듭니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. shop이 inventory를 400ms 제한으로 부르고, 초당 요청 20개를 90초 동안 보냈습니다. 30초부터 60초까지 inventory가 w3 창고를 조회할 때 DB 대기가 5에서 20ms에서 150에서 600ms로 늘었습니다. Prometheus가 5초마다 모은 히스토그램으로 구한 shop의 p99는 30초에 0.032초, 60초에 0.489초였고, 5xx 비율은 0%에서 11.2%로 올랐습니다. 부하 생성기가 직접 잰 장애 구간의 p99는 406.4ms였습니다. 둘이 다른 것은 Prometheus의 histogram_quantile이 0.25초와 0.5초 버킷 안을 선형 보간으로 짐작하기 때문입니다([백분위수와 평균](percentiles)). rate 창이 30초여서 p99는 장애가 끝난 뒤에도 80초까지 높게 남았습니다.",
        ],
        note: {
          kind: "limit",
          text: "히스토그램의 라벨은 route와 code뿐이었습니다. Prometheus 문서는 라벨 값의 조합마다 새 시계열이 생긴다며 사용자 ID 같은 값을 라벨에 넣지 말라고 합니다([지표 카디널리티](cardinality)). 어느 창고의 요청이 왜 504가 됐는지는 이 숫자에 없습니다. 요청 하나하나의 기록이 필요합니다. 그것이 **로그**입니다.",
        },
      },
      {
        keyword: "로그",
        title: "로그로 어떤 요청인지 찾기",
        scene: "logs",
        body: [
          "OpenTelemetry는 **로그**를 시각이 붙은 텍스트 기록으로 정의하고, 구조화된 로그를 권합니다([구조화 로깅](structured-logging)). 이 실행의 shop은 요청마다 status, duration_ms, user_id, sku, warehouse, trace_id를 담은 JSON 한 줄을 남겼습니다.",
          "장애 구간에 shop이 남긴 5xx 줄 68개는 모두 504 'inventory: context deadline exceeded after 400ms'였고, warehouse 필드는 모두 w3이었습니다. 같은 30초 동안 w0, w1, w2의 요청은 5xx가 0개였습니다. 지표가 알린 이상이 어느 창고의 요청에서, 어떤 오류로 났는지 로그가 답했습니다.",
        ],
        note: {
          kind: "limit",
          text: "shop의 줄이 아는 것은 inventory를 400ms 기다리다 끊었다는 사실까지입니다. inventory 안에서 시간이 어디에 들었는지는 inventory의 줄을 따로 찾아 맞춰 봐야 합니다. 요청 하나가 지난 길을 한 번에 보여 주는 기록이 **트레이스**입니다.",
        },
      },
      {
        keyword: "트레이스",
        title: "트레이스로 시간이 어디에 들었는지 보기",
        scene: "traces",
        body: [
          "OpenTelemetry는 **트레이스**를 요청이 애플리케이션을 지나는 경로로 설명합니다. 스팬은 작업 하나를 나타내는 트레이스의 구성 요소이고, parent_id가 스팬 사이의 계층을 만듭니다. 서비스 사이에서는 스팬 컨텍스트를 요청과 함께 넘기는 __컨텍스트 전파__가 스팬들을 한 트레이스로 묶습니다. 이 실행은 W3C traceparent 헤더로 넘겼습니다.",
          "장애 구간에서 가장 느린 exemplar의 트레이스는 스팬 4개였습니다. shop의 GET /order 407.0ms 가운데 406.6ms가 inventory의 db.query 스팬의 자기 시간이었고, 나머지 세 스팬의 자기 시간은 각각 1ms가 안 됐습니다. shop이 400ms에 요청을 끊자 inventory는 'client closed request: context canceled'로 끝났습니다.",
        ],
        note: {
          kind: "cost",
          text: "이 실행은 모든 트레이스를 남겨, 요청 1,800개에 스팬 7,200개가 쌓였습니다. Dapper 논문은 Google의 첫 운영 버전이 후보 1,024개 중 평균 1개만 샘플링했다고 적습니다. 그렇다면 p99 그래프에서 어느 트레이스를 열어야 할까요? 지표와 트레이스를 잇는 고리가 **exemplar**입니다.",
        },
      },
      {
        keyword: "exemplar",
        title: "trace_id로 세 신호 잇기",
        scene: "link",
        body: [
          "OpenMetrics는 **exemplar**를 MetricSet 밖 데이터에 대한 참조로 정의하고, 흔한 쓰임으로 프로그램 트레이스의 ID를 듭니다. 라벨 이름과 값은 합쳐 128자를 넘을 수 없습니다. Prometheus는 --enable-feature=exemplar-storage로 켜야 exemplar를 저장하고, 모든 시리즈가 함께 쓰는 고정 크기 원형 버퍼에 둡니다.",
          "이 실행은 히스토그램 관측마다 trace_id를 exemplar로 붙였고, 로그 핸들러가 같은 trace_id를 모든 줄에 넣었습니다. 장애 구간의 exemplar를 /api/v1/query_exemplars로 조회해 가장 느린 0.407초짜리를 골랐습니다. 그 trace_id로 스팬 4개와 로그 2줄이 나왔습니다. shop의 504 줄과 inventory의 499 줄입니다. OpenTelemetry 로그 명세는 로그 레코드에 TraceId와 SpanId를 넣어 같은 실행 맥락의 로그와 트레이스를 바로 잇는다고 설명합니다.",
        ],
        note: {
          kind: "limit",
          text: "exemplar는 표본입니다. 요청 1,800개에 shop의 exemplar는 71개였고, 장애 구간에 40개, 그중 5xx 요청을 가리킨 것은 6개였습니다. 세 신호를 따로 모아 ID로 잇는 구조 자체를 문제로 보는 시각도 있습니다. 그 대안이 **와이드 이벤트**입니다.",
        },
      },
      {
        keyword: "와이드 이벤트",
        title: "세 기둥 대신 넓은 이벤트 하나",
        scene: "wide",
        body: [
          "Charity Majors는 지표, 로그, 트레이스가 데이터 형식일 뿐이고 관측 가능성과는 관계가 없다고 썼습니다. 그는 관측 가능성을 시스템이 빠질 수 있는 어떤 내부 상태든 밖에서 질문만으로 이해할 수 있는지로 정의하고, 요청마다 서비스마다 필드를 얼마든지 담은 이벤트 하나를 남기자고 합니다. 이것이 **와이드 이벤트**입니다. 2024년 글에서는 세 기둥 세대의 도구를 Observability 1.0으로, 넓은 구조화 로그 이벤트를 하나의 진실 공급원으로 쓰는 도구를 2.0으로 나눕니다.",
          "같은 요청 1,800개에 이 실행이 남긴 양은 지표 샘플 960개(약 107.1KB), 로그 3,600줄(986.0KB), 스팬 7,200개(5.74MB)였습니다. 지표의 양은 요청 수가 아니라 시리즈 수와 수집 횟수로 정해집니다. shop의 줄은 요청마다 duration_ms, status, warehouse, trace_id를 담은 넓은 줄이어서, 장애가 지난 뒤 warehouse로 묶어 p99를 바로 구할 수 있었습니다. w3은 402.8ms, 다른 창고는 25.4ms에서 29.9ms였습니다. 지표에는 warehouse 라벨이 없어 이 질문에 답할 수 없었습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Metrics",
        gloss: "Measurements captured at runtime and combined into statistics per time window.",
        slug: "metric-types",
      },
      {
        term: "Logs",
        gloss: "Timestamped records of single events.",
      },
      {
        term: "Traces",
        gloss: "The path of one request through services, recorded as a tree of spans.",
        slug: "distributed-tracing",
      },
      {
        term: "Exemplar",
        gloss:
          "A reference attached to one metric value pointing to data outside the metrics, such as the trace that produced it.",
      },
      {
        term: "Wide event",
        gloss: "One structured event per request per service, holding as many fields as needed.",
      },
    ],
    chapters: [
      {
        keyword: "Metrics",
        title: "Notice the problem with metrics",
        scene: "metrics",
        body: [
          "OpenTelemetry defines signals as system outputs that describe the underlying activity, and supports traces, metrics and logs. **Metrics** are measurements of a service captured at runtime, and give statistical information in aggregate, many measurements combined per time window. The Google SRE book says a monitoring system should address two questions: what's broken, and why.",
          "This scene is a local run recorded on one machine. A shop service called an inventory service with a 400 ms timeout, at 20 requests per second for 90 s. From 30 s to 60 s, inventory's database wait for warehouse w3 grew from 5 to 20 ms to 150 to 600 ms. The shop's p99 from the histogram Prometheus scraped every 5 s was 0.032 s at 30 s and 0.489 s at 60 s, and the 5xx ratio rose from 0% to 11.2%. The load generator's own p99 for the incident was 406.4 ms: Prometheus's histogram_quantile estimates within the 0.25 s to 0.5 s bucket by linear interpolation ([Percentiles vs Averages](percentiles)). With a 30 s rate window, the p99 stayed high until 80 s, after the incident had ended.",
        ],
        note: {
          kind: "limit",
          text: "The histogram's labels were route and code only. The Prometheus docs note that every unique combination of label pairs is a new time series and advise against labels such as user IDs ([Metric Cardinality](cardinality)). Which warehouse's requests failed with 504, and why, is not in these numbers. That needs a record per request: **logs**.",
        },
      },
      {
        keyword: "Logs",
        title: "Find which requests with logs",
        scene: "logs",
        body: [
          "OpenTelemetry defines **logs** as timestamped text records and recommends structured ones ([Structured Logging](structured-logging)). In this run the shop wrote one JSON line per request with status, duration_ms, user_id, sku, warehouse and trace_id.",
          "All 68 5xx lines the shop wrote during the incident were 504 'inventory: context deadline exceeded after 400ms', and every one had warehouse w3. In the same 30 s, requests for w0, w1 and w2 had no 5xx. The logs answered where and with which error the problem the metrics showed happened.",
        ],
        note: {
          kind: "limit",
          text: "The shop's line knows only that it waited 400 ms for inventory and gave up. Where the time went inside inventory takes finding inventory's lines and matching them up. The record that shows one request's whole path at once is a **trace**.",
        },
      },
      {
        keyword: "Traces",
        title: "See where the time went with traces",
        scene: "traces",
        body: [
          "OpenTelemetry describes **traces** as the path of a request through an application. A span is a unit of work, the building block of a trace, and the parent_id field forms the hierarchy. Between services, __context propagation__, passing the span context along with the request, assembles the spans into one trace. This run passed it in the W3C traceparent header.",
          "The trace of the slowest exemplar in the incident had four spans. Of the shop's 407.0 ms GET /order, 406.6 ms was the self time of inventory's db.query span; the other three spans had under 1 ms of self time each. When the shop cut the request at 400 ms, inventory ended with 'client closed request: context canceled'.",
        ],
        note: {
          kind: "cost",
          text: "This run kept every trace: 7,200 spans for 1,800 requests. The Dapper paper says the first production version at Google sampled on average one trace for every 1024 candidates. So which trace should a p99 graph open? The link between metrics and traces is the **exemplar**.",
        },
      },
      {
        keyword: "Exemplar",
        title: "Join the three signals by trace_id",
        scene: "link",
        body: [
          "OpenMetrics defines **exemplars** as references to data outside of the MetricSet, a common use case being IDs of program traces. Their label names and values together must not exceed 128 UTF-8 characters. Prometheus stores exemplars only with --enable-feature=exemplar-storage, in a fixed size circular buffer shared by all series.",
          "This run attached the trace_id as an exemplar to every histogram observation, and the log handler put the same trace_id in every line. A query to /api/v1/query_exemplars over the incident returned the exemplars, and the slowest, 0.407 s, was picked. Its trace_id found four spans and two log lines: the shop's 504 and inventory's 499. The OpenTelemetry logs specification includes TraceId and SpanId in log records to directly correlate logs and traces of the same execution context.",
        ],
        note: {
          kind: "limit",
          text: "Exemplars are a sample. For 1,800 requests the shop had 71 exemplars, 40 during the incident, and 6 of those pointed to 5xx requests. Some see the very design of collecting three signals apart and joining them by ID as the problem. Their alternative is the **wide event**.",
        },
      },
      {
        keyword: "Wide event",
        title: "One wide event instead of three pillars",
        scene: "wide",
        body: [
          "Charity Majors wrote that metrics, logs and traces are just data types, which actually has nothing to do with observability. She defines observability as whether you can understand any internal state the system may get itself into simply by asking questions from the outside, and argues for one arbitrarily-wide event per service per request: a **wide event**. In 2024 she called the three-pillars generation of tooling Observability 1.0, and tools built on arbitrarily-wide structured log events as a single source of truth 2.0.",
          "For the same 1,800 requests this run kept 960 metric samples (about 107.1 KB), 3,600 log lines (986.0 KB) and 7,200 spans (5.74 MB). The metrics' volume depends on the series and the scrapes, not on the request count. The shop's line was a wide line per request with duration_ms, status, warehouse and trace_id, so after the incident a group by warehouse gave the p99 directly: 402.8 ms for w3, 25.4 ms to 29.9 ms for the others. The metrics had no warehouse label and could not answer that.",
        ],
      },
    ],
  },
};
