import type { RunSceneId } from "@/entities/pattern/catalog/distributed-tracing/RunScene";
import type { TracingSceneId } from "@/entities/pattern/catalog/distributed-tracing/TracingScene";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/distributed-tracing.tsv
// 기록한 실행: research/verify/distributed-tracing/run.sh (results.tsv, verifiedRun.ts). 한 머신의
// Docker(colima VM 4 vCPU)에서 OpenTelemetry Go SDK v1.48.0, Collector contrib 0.166.0,
// Jaeger 2.23.0으로 돌린 로컬 실행입니다.

export type SceneId = TracingSceneId | RunSceneId;

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** A model run drawn as a waterfall, or a chart of the recorded runs. */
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
        term: "트레이스",
        gloss: "요청 하나가 여러 서비스를 지나간 경로를 스팬의 트리로 기록한 것입니다.",
      },
      {
        term: "스팬",
        gloss:
          "트레이스를 이루는 작업 단위입니다. 시작과 끝 시각, trace ID, span ID, 부모 span ID를 가집니다.",
      },
      {
        term: "컨텍스트 전파",
        gloss: "trace ID와 부모 span ID를 호출을 따라 다음 서비스로 넘기는 일입니다.",
      },
      {
        term: "traceparent",
        gloss:
          "W3C Trace Context가 정한 HTTP 헤더입니다. version, trace-id, parent-id, trace-flags를 담습니다.",
      },
      {
        term: "스팬 링크",
        gloss: "부모와 자식 관계가 아닌 다른 스팬과의 인과 관계를 잇는 참조입니다.",
      },
      {
        term: "트레이스 샘플링",
        gloss: "트레이스 일부만 남겨 기록과 저장 비용을 줄이는 방법입니다.",
        slug: "trace-sampling",
      },
    ],
    chapters: [
      {
        keyword: "서비스별 지표",
        title: "서비스별 지표로 느린 곳 찾기",
        scene: "metrics",
        body: [
          "요청 하나가 gateway, orders, payments를 차례로 지나간다고 합시다. 가장 쉬운 관찰 방법은 서비스마다 지연 지표를 따로 보는 것입니다.",
          "기록한 로컬 실행에서 요청 2,000건 중 95건은 payments 안의 __fraud.check__가 300ms 걸리게 했습니다. 서비스별 서버 지연의 [p99](percentiles)는 gateway 340.35ms, orders 337.67ms, payments 333.89ms로 셋 다 느려 보였습니다. 앞 서비스가 뒤 서비스를 기다리는 시간이 앞 서비스의 지연에도 들어가기 때문입니다.",
        ],
        note: {
          kind: "limit",
          text: "지표는 어느 서비스가 느린지 보여 주지만, 요청 하나의 시간이 어디에 쓰였는지는 보여 주지 않습니다. 그렇다면 요청마다 지나간 경로와 시간을 기록하면 어떨까요?",
        },
      },
      {
        keyword: "트레이스와 스팬",
        title: "요청 하나를 스팬 트리로 기록하기",
        scene: "waterfall",
        body: [
          "OpenTelemetry는 **트레이스**를 요청이 애플리케이션을 지나간 경로로 정의합니다. 트레이스를 이루는 작업 단위가 **스팬**이고, 스팬은 trace ID, span ID, 부모 span ID를 가집니다. 부모가 없는 스팬이 루트 스팬이고, 부모 ID를 따라가면 트리가 됩니다. Google의 Dapper 논문(2010)도 트레이스를 스팬의 트리로 모델링했습니다.",
          "트리가 있으면 스팬의 __자기 시간__을 구할 수 있습니다. 자기 시간은 스팬의 길이에서 자식 스팬이 차지한 시간을 뺀 값입니다. 이 시뮬레이션에서 요청은 312ms 걸렸고, 부모 스팬은 모두 길지만 자기 시간이 긴 스팬은 fraud.check(300ms) 하나입니다.",
          "기록한 실행의 느린 트레이스 95개 모두에서 자기 시간이 가장 긴 스팬은 payments의 fraud.check였습니다. 그 비중은 루트 스팬 길이의 중앙값 95.9%였습니다.",
        ],
        note: {
          kind: "limit",
          text: "스팬은 서비스마다 다른 프로세스에서 만들어집니다. 한 트레이스로 묶이려면 trace ID와 부모 span ID가 호출을 따라 넘어가야 합니다. 이 일을 **컨텍스트 전파**라 합니다.",
        },
      },
      {
        keyword: "컨텍스트 전파",
        title: "traceparent 헤더로 컨텍스트 넘기기",
        scene: "broken",
        body: [
          "OpenTelemetry의 기본 전파기는 W3C Trace Context 헤더를 씁니다. **traceparent** 헤더는 version, 32자리 trace-id, 16자리 parent-id, trace-flags를 하이픈으로 잇습니다. 헤더를 받은 쪽은 다음 호출에 이 헤더를 실어야 하고, 보통 parent-id를 자기 스팬의 ID로 바꿉니다.",
          "한 홉이 헤더를 빠뜨리면 트레이스가 끊깁니다. 기록한 실행에서 orders가 payments를 부를 때 traceparent를 넣지 않게 하자, 요청 2,000건이 트레이스 4,000개가 되었고 payments는 루트 스팬 2,000개를 새로 만들었습니다. Jaeger에서 느린 요청의 트레이스를 열면 gateway와 orders의 스팬 6개만 보였습니다(전파했을 때 9개). 이 트레이스에서 자기 시간이 가장 긴 스팬은 95개 모두 orders의 GET /payments 호출 스팬이었습니다. 기다렸다는 사실만 남고 이유는 보이지 않습니다.",
          "Dapper는 계측을 공통 스레딩, 제어 흐름, RPC 라이브러리에 두어 개발자가 신경 쓰지 않게 했습니다. 그래도 C++ 애플리케이션 40개와 Java 애플리케이션 33개는 전파 일부를 손으로 해야 했다고 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "HTTP 호출은 요청과 응답이 있어 부모와 자식이 분명합니다. 큐에 쌓인 메시지를 컨슈머가 여러 개 묶어 처리하면, 그 처리 스팬은 누구의 자식일까요? OpenTelemetry는 이 관계를 **스팬 링크**로 잇습니다.",
        },
      },
      {
        keyword: "스팬 링크",
        title: "큐 너머의 작업을 링크로 잇기",
        scene: "links",
        body: [
          "**스팬 링크**는 한 스팬을 하나 이상의 다른 스팬과 연결해 인과 관계를 나타냅니다. OpenTelemetry 문서는 나중에 실행될 작업을 큐에 넣는 비동기 처리를 예로 들고, 작업을 만드는 스팬은 Producer, 처리하는 스팬은 Consumer 종류로 구분합니다.",
          "부모 하나만 고르면 묶음 처리를 설명하기 어렵습니다. Dapper 논문은 여러 요청을 한 번에 처리하면 트레이스 ID가 하나뿐이라 그중 한 요청만 그 작업을 맡은 것처럼 보인다고 한계로 적었습니다.",
          "기록한 실행에서 orders는 요청마다 영수증 메시지를 큐에 넣으며 producer 스팬의 컨텍스트를 메시지에 실었습니다. 워커는 메시지를 묶어 98번 처리했고, 배치마다 새 트레이스의 consumer 스팬 하나에 링크를 평균 19.8개, 모두 1,944개 달았습니다. 링크 1,944개 모두 수집된 producer 스팬을 가리켰습니다.",
        ],
        note: {
          kind: "cost",
          text: "스팬은 만들 때마다 CPU와 메모리를 쓰고, 어딘가로 보내야 합니다. 요청마다 스팬이 늘수록 이 비용도 늘어납니다. 스팬 하나는 얼마일까요?",
        },
      },
      {
        keyword: "계측 비용",
        title: "스팬 하나의 비용 재기",
        scene: "overhead",
        body: [
          "Dapper 논문은 루트 스팬을 만들고 없애는 데 평균 204ns, 루트가 아닌 스팬에 176ns가 든다고 보고했습니다. 웹 검색 클러스터에서 모든 요청을 트레이스하면 평균 지연이 16.3% 늘었고, 샘플링 비율이 1/16보다 낮으면 차이가 측정 오차 안에 들었습니다.",
          "기록한 실행에서는 OpenTelemetry Go SDK v1.48.0으로 속성 3개를 단 자식 스팬 하나를 만들고 끝내는 비용을 CPU 2개로 제한한 컨테이너에서 쟀습니다. 계측을 끈 noop은 48ns, 샘플링되지 않은 스팬은 286ns, 기록해서 아무것도 하지 않는 익스포터로 넘기면 932~1,052ns였습니다. 스팬마다 OTLP/HTTP로 바로 보내는 동기 처리기는 72,635ns로, 스팬마다 네트워크 왕복이 들어갔습니다.",
          "Go SDK는 이 동기 처리기(__SimpleSpanProcessor__)를 운영에 권하지 않고 __BatchSpanProcessor__를 권합니다. 배치 처리기는 기본으로 스팬을 최대 2,048개 큐에 담고 5초마다 최대 512개씩 보냅니다. 저장할 양도 있습니다. 기록한 실행의 요청 2,000건은 스팬 16,193개, Collector 파일 익스포터의 JSON으로 4.66MB였습니다.",
        ],
        note: {
          kind: "limit",
          text: "트래픽이 많을수록 모든 요청을 기록하고 저장하는 비용이 커집니다. 그래서 트레이싱은 일부 트레이스만 남기는 **트레이스 샘플링**을 전제로 운영합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Trace",
        gloss: "The path of one request through several services, recorded as a tree of spans.",
      },
      {
        term: "Span",
        gloss:
          "A unit of work in a trace, with start and end times, a trace ID, a span ID and a parent span ID.",
      },
      {
        term: "Context propagation",
        gloss:
          "Passing the trace ID and the parent span ID along with each call to the next service.",
      },
      {
        term: "traceparent",
        gloss:
          "The HTTP header defined by W3C Trace Context, carrying version, trace-id, parent-id and trace-flags.",
      },
      {
        term: "Span link",
        gloss:
          "A reference that ties a span to other spans it is causally related to, outside parent and child.",
      },
      {
        term: "Trace sampling",
        gloss: "Keeping only some traces to cut the cost of recording and storing them.",
        slug: "trace-sampling",
      },
    ],
    chapters: [
      {
        keyword: "Per-service metrics",
        title: "Find the slow part with per-service metrics",
        scene: "metrics",
        body: [
          "Say one request passes through gateway, orders and payments in turn. The easiest way to watch it is a latency metric for each service on its own.",
          "In the recorded local run, 95 of 2,000 requests made __fraud.check__ inside payments take 300 ms. The [p99](percentiles) of server latency per service was 340.35 ms for gateway, 337.67 ms for orders and 333.89 ms for payments, so all three looked slow. The time a service spends waiting on the next one counts in its own latency too.",
        ],
        note: {
          kind: "limit",
          text: "Metrics show which services are slow, but not where the time of one request went. So what if you record the path and timing of every request?",
        },
      },
      {
        keyword: "Traces and spans",
        title: "Record one request as a tree of spans",
        scene: "waterfall",
        body: [
          "OpenTelemetry defines a **trace** as the path of a request through your application. A trace is made of **spans**, units of work that each carry a trace ID, a span ID and a parent span ID. A span without a parent is the root span, and following the parent IDs gives a tree. Google's Dapper paper (2010) modelled traces as trees of spans as well.",
          "With the tree you can compute a span's __self time__: its duration minus the time its child spans cover. In this simulation the request takes 312 ms; every parent span is long, but the only span with a long self time is fraud.check (300 ms).",
          "In all 95 slow traces of the recorded run, the span with the most self time was payments' fraud.check. Its median share of the root span's duration was 95.9%.",
        ],
        note: {
          kind: "limit",
          text: "Each service creates its spans in a different process. To join one trace, the trace ID and parent span ID have to travel with each call. This is called **context propagation**.",
        },
      },
      {
        keyword: "Context propagation",
        title: "Pass the context in the traceparent header",
        scene: "broken",
        body: [
          "OpenTelemetry's default propagator uses the W3C Trace Context headers. The **traceparent** header joins version, a 32-hex-digit trace-id, a 16-hex-digit parent-id and trace-flags with hyphens. A receiver must send it on in its outgoing requests, and typically replaces parent-id with the ID of its own span.",
          "When one hop drops the header, the trace breaks. In the recorded run orders stopped injecting traceparent into its calls to payments: 2,000 requests became 4,000 traces, and payments started 2,000 new root spans. In Jaeger, the trace of a slow request held only the 6 spans of gateway and orders (9 when propagated). In all 95 of these traces, the span with the most self time was orders' GET /payments client span. The trace shows that orders waited, not why.",
          "Dapper put its instrumentation in common threading, control flow and RPC libraries so developers need not think about it. Even so, it reports 40 C++ and 33 Java applications that required some manual trace propagation.",
        ],
        note: {
          kind: "limit",
          text: "An HTTP call has a request and a response, so parent and child are clear. When a consumer takes several queued messages and processes them together, whose child is that span? OpenTelemetry ties them with **span links**.",
        },
      },
      {
        keyword: "Span link",
        title: "Tie work across a queue with links",
        scene: "links",
        body: [
          "A **span link** associates one span with one or more other spans, implying a causal relationship. The OpenTelemetry docs use asynchronous work queued for later as the example, and mark the span that creates a job as Producer and the one that processes it as Consumer.",
          "Picking a single parent cannot describe batched work. The Dapper paper lists it as a limitation: when several traced requests are batched together, only one of them appears responsible, because each trace has one trace ID.",
          "In the recorded run orders put a receipt message on a queue for every request, carrying the producer span's context in the message. The worker processed the messages in 98 batches, and each batch's consumer span, the root of a new trace, carried 19.8 links on average, 1,944 in all. Every one of the 1,944 links pointed at a collected producer span.",
        ],
        note: {
          kind: "cost",
          text: "Every span costs CPU and memory to create, and has to be sent somewhere. More spans per request means more of that cost. So what does one span cost?",
        },
      },
      {
        keyword: "Instrumentation cost",
        title: "Measure the cost of one span",
        scene: "overhead",
        body: [
          "The Dapper paper reports 204 ns on average to create and destroy a root span and 176 ns for a non-root span. Tracing every request in a web search cluster raised average latency by 16.3%, and at sampling rates below 1/16 the difference was within the experimental error.",
          "The recorded run measured, with the OpenTelemetry Go SDK v1.48.0 in a container limited to 2 CPUs, the cost of starting and ending one child span with three attributes. The noop tracer took 48 ns, an unsampled span 286 ns, and a recorded span handed to an exporter that discards it 932 to 1,052 ns. A simple processor that exports each span over OTLP/HTTP right away took 72,635 ns, a network round trip per span.",
          "The Go SDK does not recommend this __SimpleSpanProcessor__ for production and recommends the __BatchSpanProcessor__ instead. By default the batch processor queues up to 2,048 spans and exports up to 512 every 5 seconds. Storage adds to it: the 2,000 requests of the recorded run produced 16,193 spans, 4.66 MB as JSON in the Collector's file exporter.",
        ],
        note: {
          kind: "limit",
          text: "The more traffic, the more it costs to record and store every request. So tracing is run on the assumption of **trace sampling**, keeping only some traces.",
        },
      },
    ],
  },
};
