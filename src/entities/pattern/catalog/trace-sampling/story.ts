import type { SamplingSceneId } from "@/entities/pattern/catalog/trace-sampling/SamplingScene";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/trace-sampling.tsv
// 기록한 실행: research/verify/trace-sampling/run.sh (results.tsv, verifiedRun.ts). 한 머신의
// Docker(colima VM 4 vCPU)에서 OpenTelemetry Go SDK v1.48.0과 Collector contrib 0.166.0으로
// 돌린 로컬 실행입니다.

export type SceneId = SamplingSceneId | "compare";

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** A model run, or the chart of the recorded runs ("compare"). */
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
        term: "분산 트레이싱",
        gloss: "요청 하나가 여러 서비스를 지나간 경로와 시간을 스팬의 트리로 기록하는 방법입니다.",
        slug: "distributed-tracing",
      },
      {
        term: "헤드 샘플링",
        gloss: "트레이스가 시작될 때, 트레이스 전체를 보지 않고 남길지를 정하는 방식입니다.",
      },
      {
        term: "부모 기반 샘플러",
        gloss:
          "부모 스팬이 있으면 부모의 sampled 플래그를 따르고, 루트 스팬일 때만 직접 고르는 샘플러입니다.",
      },
      {
        term: "테일 샘플링",
        gloss: "트레이스의 스팬을 모두 또는 대부분 모은 뒤 남길지를 정하는 방식입니다.",
      },
      {
        term: "decision_wait",
        gloss:
          "Collector의 tail_sampling 프로세서가 트레이스의 스팬을 모으며 결정을 미루는 시간입니다.",
      },
      {
        term: "적응형 샘플링",
        gloss: "고정 확률 대신 목표 수집량에 맞춰 샘플링 확률을 바꾸는 방식입니다.",
      },
    ],
    chapters: [
      {
        keyword: "전체 수집",
        title: "모든 트레이스 남기기",
        scene: "keepall",
        body: [
          "가장 단순한 운영은 **분산 트레이싱**이 만든 트레이스를 모두 저장하는 것입니다. 이 시뮬레이션에서 트레이스 40개는 스팬 284개가 되어 모두 저장소에 쌓입니다.",
          "기록한 로컬 실행에서 서비스 세 개에 요청 4,000건을 보내자 스팬 28,083개, Collector 파일 익스포터의 JSON으로 7.86MB가 쌓였습니다. 저장량은 트래픽에 비례해 늘어납니다. Dapper 논문은 Google의 운영 클러스터가 샘플링한 뒤에도 하루 1TB가 넘는 트레이스 데이터를 만든다고 썼습니다.",
          "OpenTelemetry 문서는 초당 1,000개 이상의 트레이스를 만들 때 샘플링을 고려하라고 합니다. 초당 수십 개 이하의 작은 트레이스만 만든다면 샘플링이 맞지 않을 수 있다고도 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "모든 트레이스를 남기면 비용이 트래픽만큼 커집니다. 그렇다면 요청이 시작될 때 일부만 고르면 어떨까요? 이 방식이 **헤드 샘플링**입니다.",
        },
      },
      {
        keyword: "헤드 샘플링",
        title: "루트에서 비율로 고르기",
        scene: "head",
        body: [
          "**헤드 샘플링**은 트레이스 전체를 보지 않고 가능한 한 일찍 남길지를 정합니다. OpenTelemetry Go SDK의 __TraceIDRatioBased__는 trace ID의 마지막 8바이트를 정수로 읽어 비율과 비교하므로, 같은 비율을 쓰는 서비스는 같은 trace ID에 같은 결정을 내립니다. 결정은 traceparent의 sampled 플래그에 실려 다음 서비스로 넘어갑니다.",
          "Dapper의 첫 운영 버전은 모든 프로세스에서 후보 1,024개 중 하나를 골랐고, 요청이 많은 서비스는 이 비율로도 데이터가 충분했다고 씁니다. Jaeger는 샘플링 설정이 없으면 모든 서비스에 확률 0.001(0.1%)의 기본 정책을 돌려줍니다.",
          "대가는 드문 트레이스입니다. 이 시뮬레이션에서 10%를 고르자 트레이스 40개 중 4개가 남았고, 오류 트레이스 3개는 하나도 남지 않았습니다. 기록한 실행에서 10%는 트레이스 414개를 남기며 오류 40건 중 4건, 느린 요청 83건 중 13건을 남겼습니다. 1%는 트레이스 31개를 남겼고 오류는 하나도 없었습니다(느린 요청 3건).",
        ],
        note: {
          kind: "limit",
          text: "결정은 루트 한 곳에서 내려져야 합니다. 하류 서비스가 부모의 결정을 무시하고 따로 고르면 트레이스의 일부만 남습니다. 이를 막는 것이 **부모 기반 샘플러**입니다.",
        },
      },
      {
        keyword: "부모 기반 샘플러",
        title: "부모의 결정을 따르기",
        scene: "partial",
        body: [
          "OpenTelemetry Go SDK의 **부모 기반 샘플러**(__ParentBased__)는 부모가 있는 스팬이면 부모의 sampled 플래그를 따르고, 루트 스팬일 때만 감싼 샘플러에 묻습니다. 그래서 하류 서비스는 루트가 버린 트레이스의 스팬을 만들지 않습니다. Go SDK는 부모의 결정을 존중하려면 TraceIDRatioBased를 ParentBased의 위임 샘플러로 쓰라고 합니다.",
          "이 시뮬레이션에서 루트가 25%를 고를 때, 하류가 ParentBased면 세 서비스의 기록이 늘 함께 움직이고 하류가 __AlwaysSample__이면 루트가 버린 트레이스마다 하류 스팬만 남습니다.",
          "기록한 실행에서 gateway는 10%를 고르고 orders와 payments는 부모를 무시하는 AlwaysSample을 쓰게 했습니다. 요청 4,000건 중 완전한 트레이스는 370개였고, 3,630개는 루트 스팬 없이 orders와 payments의 스팬만 남은 부분 트레이스였습니다. 부모가 수집되지 않은 고아 스팬도 3,630개였습니다. 세 서비스가 모두 ParentBased였던 10% 실행에는 부분 트레이스가 없었습니다.",
        ],
        note: {
          kind: "limit",
          text: "부모 기반으로 맞춰도 결정은 요청이 끝나기 전에 내려집니다. OpenTelemetry 문서는 헤드 샘플링만으로는 오류가 있는 트레이스를 모두 남길 수 없다고 씁니다. 그렇다면 트레이스가 끝난 뒤에 고르면 어떨까요? 이 방식이 **테일 샘플링**입니다.",
        },
      },
      {
        keyword: "테일 샘플링",
        title: "트레이스가 끝난 뒤 고르기",
        scene: "tail",
        body: [
          "**테일 샘플링**은 트레이스의 스팬을 모두 또는 대부분 본 뒤 남길지를 정합니다. 오류가 있는 트레이스를 항상 남기거나 전체 지연으로 고르는 정책을 쓸 수 있습니다. OpenTelemetry Collector의 __tail_sampling__ 프로세서는 **decision_wait**(기본 30초) 동안 트레이스의 스팬을 모은 뒤 정책을 적용하고, 정책 하나라도 sample이라고 하면 그 트레이스를 남깁니다.",
          "이 시뮬레이션에서 오류, 200ms 초과, 1% 확률 정책을 쓰자 트레이스 40개 중 7개가 남았고, 오류 트레이스 3개와 느린 트레이스 4개가 모두 들어 있었습니다.",
          "기록한 실행에서 같은 정책을 decision_wait 5초로 돌리자 트레이스 162개, 스팬 1,217개가 남았습니다. 모두 남긴 실행의 스팬 4.3%로 오류 40건과 느린 요청 83건을 모두 남겼고, 1% 정책이 고른 트레이스는 39개였습니다.",
        ],
        note: {
          kind: "cost",
          text: "결정 전까지 스팬을 모두 들고 있어야 하므로 그 비용은 Collector가 치릅니다. 무엇이 드는지 기록한 실행으로 보겠습니다.",
        },
      },
      {
        keyword: "decision_wait",
        title: "버퍼와 라우팅 비용 치르기",
        scene: "compare",
        body: [
          "OpenTelemetry 문서는 테일 샘플러가 많은 데이터를 받아 저장하는 상태 있는 시스템이어야 하고, 구현과 운영이 어렵다고 씁니다. tail_sampling은 결정을 기다리는 동안 스팬을 메모리에 두며, README는 __num_traces__(기본 50,000)를 늘리면 메모리 사용이 늘어난다고 씁니다.",
          "기록한 실행에서 Collector의 Go 힙 최댓값은 모두 남길 때 44.9MiB, decision_wait 5초에서 54.0MiB, 30초에서 57.6MiB였습니다. 초당 200건으로 20초 남짓 보낸 작은 실행이라 차이도 작았고, 결정 전에 밀려난 트레이스는 없었습니다. 힙은 부하가 끝나고 2초 뒤까지만 쟀으므로, 30초 실행은 그동안 결정을 하나도 내리지 않은 상태였습니다.",
          "한 트레이스의 스팬은 모두 같은 Collector 인스턴스에 도착해야 합니다. 인스턴스가 여럿이면 앞에 __loadbalancing__ 익스포터를 둔 Collector 계층을 하나 더 둡니다. 애플리케이션은 여전히 모든 트레이스를 기록하고 내보내야 하며, Jaeger 문서는 이 런타임 오버헤드와 백엔드의 메모리, 처리 비용을 테일 샘플링의 대가로 꼽습니다.",
        ],
        note: {
          kind: "limit",
          text: "고정 비율의 헤드 샘플링에도 남은 문제가 있습니다. Dapper 논문은 트래픽이 적은 작업은 낮은 비율에서 중요한 사건을 놓칠 수 있다고 씁니다. 엔드포인트마다 비율을 바꿔 수집량을 맞추는 방식이 **적응형 샘플링**입니다.",
        },
      },
      {
        keyword: "적응형 샘플링",
        title: "목표 수에 맞춰 비율 바꾸기",
        scene: "adaptive",
        body: [
          "**적응형 샘플링**은 고정 확률 대신 단위 시간당 원하는 트레이스 수를 정합니다. Dapper 논문은 당시 배포 중이던 이 방식에서 트래픽이 적은 작업은 샘플링 비율이 올라가고 많은 작업은 내려가 오버헤드가 유지된다고 씁니다. 실제로 쓴 확률은 트레이스와 함께 기록해 분석 도구가 빈도를 정확히 셀 수 있게 한다고 설명합니다.",
          "Jaeger의 adaptive sampling은 서비스와 엔드포인트 조합마다 확률을 다시 계산해 수집량을 __target_samples_per_second__에 맞춥니다. Uber는 비즈니스 트래픽에 강한 일별 계절성이 있어 고정 비율은 한가할 때 너무 낮고 붐빌 때 너무 높을 수 있다고 썼습니다.",
          "이 시뮬레이션에서 초당 1,000건과 10건인 엔드포인트에 0.1%를 쓰면 초당 1개와 0.01개가 남습니다. 목표를 초당 1개로 두면 두 번째 엔드포인트의 확률은 10%로 올라갑니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Distributed tracing",
        gloss: "Recording the path and timing of one request across services as a tree of spans.",
        slug: "distributed-tracing",
      },
      {
        term: "Head sampling",
        gloss:
          "Deciding whether to keep a trace when it starts, without looking at the whole trace.",
      },
      {
        term: "Parent-based sampler",
        gloss:
          "A sampler that follows the parent's sampled flag when there is a parent, and decides itself only for a root span.",
      },
      {
        term: "Tail sampling",
        gloss: "Deciding whether to keep a trace after collecting all or most of its spans.",
      },
      {
        term: "decision_wait",
        gloss:
          "How long the Collector's tail_sampling processor collects a trace's spans before deciding.",
      },
      {
        term: "Adaptive sampling",
        gloss: "Changing the sampling probability to meet a target volume instead of fixing it.",
      },
    ],
    chapters: [
      {
        keyword: "Keep everything",
        title: "Keep every trace",
        scene: "keepall",
        body: [
          "The simplest way to run **distributed tracing** is to store every trace it produces. In this simulation 40 traces become 284 spans, and all of them pile up in storage.",
          "In the recorded local run, 4,000 requests to three services produced 28,083 spans, 7.86 MB as JSON in the Collector's file exporter. Storage grows with traffic. The Dapper paper says Google's production clusters generated more than 1 terabyte of sampled trace data per day.",
          "The OpenTelemetry docs suggest considering sampling when you generate 1,000 or more traces per second. They also say sampling might not be appropriate if you generate tens of small traces per second or fewer.",
        ],
        note: {
          kind: "limit",
          text: "Keeping every trace makes the cost grow with traffic. So what if you pick some requests when they start? This is **head sampling**.",
        },
      },
      {
        keyword: "Head sampling",
        title: "Pick a ratio at the root",
        scene: "head",
        body: [
          "**Head sampling** makes the decision as early as possible, without inspecting the trace as a whole. The OpenTelemetry Go SDK's __TraceIDRatioBased__ reads the last 8 bytes of the trace ID as an integer and compares it with the ratio, so services with the same ratio make the same decision for the same trace ID. The decision travels to the next service in traceparent's sampled flag.",
          "Dapper's first production version sampled one trace for every 1,024 candidates in all processes, and found that enough for high-volume services. Jaeger returns a default probabilistic policy of 0.001 (0.1%) for all services when no sampling configuration is given.",
          "The price is the rare traces. In this simulation 10% kept 4 of 40 traces, and none of the 3 error traces. In the recorded run, 10% kept 414 traces, with 4 of 40 errors and 13 of 83 slow requests. 1% kept 31 traces and no error at all (3 slow requests).",
        ],
        note: {
          kind: "limit",
          text: "The decision has to be made in one place, the root. When a downstream service ignores its parent's decision and picks on its own, only part of the trace is kept. The **parent-based sampler** prevents this.",
        },
      },
      {
        keyword: "Parent-based sampler",
        title: "Follow the parent's decision",
        scene: "partial",
        body: [
          "The OpenTelemetry Go SDK's **parent-based sampler** (__ParentBased__) follows the parent's sampled flag when a span has a parent, and asks the sampler it wraps only for root spans. A downstream service therefore never records spans of a trace the root dropped. The Go SDK says that to respect the parent's sampled flag, TraceIDRatioBased should be used as a delegate of a ParentBased sampler.",
          "In this simulation the root picks 25%. With ParentBased children the three services always record together; with __AlwaysSample__ children, every trace the root dropped leaves downstream spans only.",
          "In the recorded run gateway picked 10% while orders and payments used AlwaysSample, which ignores the parent. Of 4,000 requests, 370 made complete traces and 3,630 made partial traces of orders and payments spans without their root span. There were also 3,630 orphan spans whose parent was never collected. The 10% run with ParentBased in all three services had no partial traces.",
        ],
        note: {
          kind: "limit",
          text: "Even parent-based, the decision is made before the request ends. The OpenTelemetry docs say head sampling alone cannot ensure that all traces with an error are sampled. So what if you pick after the trace has ended? This is **tail sampling**.",
        },
      },
      {
        keyword: "Tail sampling",
        title: "Pick after the trace has ended",
        scene: "tail",
        body: [
          "**Tail sampling** decides by considering all or most of the spans in a trace. Policies can always keep traces that contain an error, or pick by overall latency. The OpenTelemetry Collector's __tail_sampling__ processor collects a trace's spans for **decision_wait** (30 s by default), then applies its policies and keeps the trace when any policy says sample.",
          "In this simulation, policies for errors, latency over 200 ms and 1% probability kept 7 of 40 traces, including all 3 error traces and all 4 slow ones.",
          "In the recorded run the same policies with decision_wait 5s kept 162 traces and 1,217 spans. With 4.3% of the spans of the keep-everything run, they kept all 40 errors and all 83 slow requests, and the 1% policy picked 39 traces.",
        ],
        note: {
          kind: "cost",
          text: "Every span has to be held until the decision, so the Collector pays for it. The recorded runs show what it takes.",
        },
      },
      {
        keyword: "decision_wait",
        title: "Pay for the buffer and the routing",
        scene: "compare",
        body: [
          "The OpenTelemetry docs say tail samplers must be stateful systems that can accept and store a large amount of data, and can be difficult to implement and operate. tail_sampling keeps spans in memory while it waits to decide, and its README notes that raising __num_traces__ (50,000 by default) increases memory usage.",
          "In the recorded run the Collector's peak Go heap was 44.9 MiB when keeping everything, 54.0 MiB with decision_wait 5s and 57.6 MiB with 30s. The run was small, 200 requests per second for about 20 s, so the difference was small too, and no trace was dropped before its decision. The heap was sampled only until 2 s after the load ended, so the 30 s run had not made any decision by then.",
          "All spans of a trace must reach the same Collector instance. With several instances, add a layer of Collectors with the __loadbalancing__ exporter in front. The applications still record and export every trace, and the Jaeger docs name that runtime overhead and the backend's higher memory and processing costs as the price of tail sampling.",
        ],
        note: {
          kind: "limit",
          text: "Head sampling at a fixed ratio has a problem left. The Dapper paper notes that lower-traffic workloads may miss important events at low sampling rates. Changing the ratio per endpoint to meet a volume is **adaptive sampling**.",
        },
      },
      {
        keyword: "Adaptive sampling",
        title: "Change the ratio to meet a target",
        scene: "adaptive",
        body: [
          "**Adaptive sampling** sets a desired number of sampled traces per unit time instead of a fixed probability. The Dapper paper, describing a scheme it was then deploying, says workloads with low traffic then automatically raise their sampling rate and those with very high traffic lower it, keeping overheads under control. The probability actually used is recorded with the trace, so analysis tools can account for trace frequencies accurately.",
          "Jaeger's adaptive sampling recalculates probabilities for each service and endpoint combination so the collected volume matches __target_samples_per_second__. Uber wrote that business traffic shows strong daily seasonality, so a fixed rate could be too low off-peak and too high at peak.",
          "In this simulation, 0.1% on endpoints with 1,000 and 10 requests per second keeps 1 and 0.01 traces per second. With a target of 1 per second, the second endpoint's probability rises to 10%.",
        ],
      },
    ],
  },
};
