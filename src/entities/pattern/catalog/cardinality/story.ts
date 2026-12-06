import type { SceneId } from "@/entities/pattern/catalog/cardinality/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/cardinality.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/cardinality에서 한 머신으로 기록한 로컬 실행입니다
// (14코어 호스트의 colima VM 4 vCPU, Prometheus 3.8.0, client_golang v1.25.0, 케이스마다 새 Prometheus).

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
        term: "시계열",
        gloss:
          "지표 이름과 라벨 값의 조합 하나에 쌓이는 시각과 값의 나열입니다. Prometheus는 조합마다 따로 저장합니다.",
      },
      {
        term: "카디널리티",
        gloss:
          "지표 하나가 가진 라벨 값 조합의 수입니다. 라벨마다 가진 값 수의 곱만큼 커질 수 있습니다.",
      },
      {
        term: "카디널리티 폭발",
        gloss:
          "라벨 값이 갑자기 크게 늘어 시계열이 쏟아지고, 수집 서버의 메모리가 바닥나는 일입니다.",
      },
      {
        term: "히스토그램",
        gloss:
          "관측값을 버킷별로 세는 지표입니다. 고전 히스토그램은 라벨 조합마다 버킷 수만큼 시계열을 만듭니다.",
        slug: "metric-types",
      },
      {
        term: "경로 템플릿",
        gloss:
          "/users/48213 같은 실제 경로 대신 라벨에 쓰는 /users/{id} 같은 라우트 모양입니다. 값의 수가 라우트 수로 묶입니다.",
      },
      {
        term: "sample_limit",
        gloss:
          "Prometheus 스크레이프 설정의 샘플 수 상한입니다. 넘으면 그 스크레이프 전체가 실패합니다.",
      },
    ],
    chapters: [
      {
        keyword: "시계열",
        title: "라벨 조합마다 시계열 하나",
        scene: "series",
        body: [
          "Prometheus는 지표 이름과 라벨 값의 조합마다 **시계열**을 하나씩 저장합니다. Prometheus 문서는 키와 값 쌍의 고유한 조합 하나하나가 새 시계열이 되어, 저장할 데이터가 크게 늘 수 있다고 경고합니다. 이 조합의 수가 **카디널리티**입니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. client_golang으로 만든 앱이 http_requests_total에 값 3개인 route 라벨과 값 2개인 status 라벨을 붙였고, Prometheus 3.8.0은 이 지표를 시계열 6개로 저장했습니다. Prometheus 자신의 지표까지 합친 head 시계열은 618개였습니다.",
        ],
        note: {
          kind: "limit",
          text: "라벨 하나를 더하면 시계열 수는 그 라벨이 가진 값의 수만큼 곱해질 수 있습니다. 요청마다 사용자 ID를 라벨로 붙이면 어떻게 될까요?",
        },
      },
      {
        keyword: "카디널리티 폭발",
        title: "사용자 ID를 라벨로 붙이기",
        scene: "explode",
        body: [
          "같은 지표에 user_id 라벨을 더하고 값의 수를 10개에서 100,000개까지 늘렸습니다. 케이스마다 새 Prometheus가 2초마다 30초 동안 긁었습니다. head 시계열은 628개, 1,618개, 10,618개, 100,618개로 값의 수를 그대로 따라갔습니다.",
          "100,000개에서 Prometheus의 메모리(RSS)는 337MB로 기준 79MB의 4배를 넘었고, 한 번 긁는 데 414ms가 걸렸습니다(기준 1.9ms). route별 요청률을 구하는 쿼리는 0.10ms에서 107ms가 됐고, 앱이 내보낸 텍스트는 7.3MB였습니다. Cloudflare는 어떤 지표의 라벨 값이 갑자기 크게 늘어 Prometheus의 메모리가 바닥나고 관측을 모두 잃는 일을 **카디널리티 폭발**이라고 부릅니다.",
        ],
        note: {
          kind: "limit",
          text: "카운터 하나에서도 이렇게 늘었습니다. 지연을 재려고 같은 라벨에 히스토그램을 더하면 어떻게 될까요?",
        },
      },
      {
        keyword: "히스토그램",
        title: "버킷 수만큼 곱해지는 시계열",
        scene: "histogram",
        body: [
          '고전 **히스토그램**은 라벨 조합마다 버킷 수만큼 시계열을 만들고, _sum과 _count를 하나씩 더합니다. client_golang 기본 버킷 11개에 le="+Inf"까지 더하면 라벨 조합 하나가 시계열 14개입니다.',
          "user_id 10,000개에 기본 버킷 히스토그램을 더하자 히스토그램 시계열만 140,084개, head 시계열은 150,702개가 됐고 메모리는 434MB였습니다. 같은 라벨의 네이티브 히스토그램은 라벨 조합마다 시계열 1개라서 10,006개였고, head 시계열 20,624개, 메모리 149MB였습니다. p99 쿼리는 고전 히스토그램에서 139ms, 네이티브 히스토그램에서 20.4ms였습니다.",
        ],
        note: {
          kind: "limit",
          text: "네이티브 히스토그램은 버킷의 곱을 없애지만, 사용자마다 시계열이 하나씩 생기는 것은 그대로입니다. 문제는 라벨 값의 수 자체입니다. 라벨 값의 수를 처음부터 묶어 두려면 어떻게 할까요?",
        },
      },
      {
        keyword: "경로 템플릿",
        title: "ID 대신 경로 템플릿으로 라벨 붙이기",
        scene: "template",
        body: [
          "요청 경로를 라벨에 그대로 넣으면 /users/48213처럼 ID가 든 경로마다 시계열이 생깁니다. 경로 10,000개를 route 라벨에 그대로 넣자 head 시계열은 10,618개, 메모리는 103MB, 쿼리는 12.9ms였습니다. 같은 경로를 들어맞는 **경로 템플릿** /users/{id}로 바꾸자 head 시계열은 기준과 같은 618개, 메모리 78MB, 쿼리 0.06ms였습니다.",
          "Prometheus 문서는 사용자 ID, 이메일 주소처럼 값이 한없이 늘 수 있는 차원을 라벨에 담지 말라고 합니다. Cloudflare는 누구든 무작위 경로로 요청을 보내 시계열을 만들 수 있으니, 믿을 수 없는 곳에서 온 값은 라벨에 받지 말라고 합니다. 이 페이지의 __route.go__는 어느 템플릿에도 맞지 않는 경로를 other 하나로 묶습니다.",
        ],
        note: {
          kind: "cost",
          text: "템플릿으로 묶으면 사용자별 수치는 지표에서 사라집니다. Prometheus 문서는 카디널리티가 100을 넘을 수 있으면 차원을 줄이거나 분석을 범용 처리 시스템으로 옮기라고 합니다. OpenTelemetry 문서는 지표의 메모리 비용이 요청 수가 아니라 속성 조합의 수를 따라 늘고, 로그는 그렇지 않다고 설명합니다. 그래도 누군가 실수로 고유 값을 라벨에 넣으면 무엇이 막아 줄까요?",
        },
      },
      {
        keyword: "sample_limit",
        title: "스크레이프 한도로 막기",
        scene: "limit",
        body: [
          "스크레이프 설정의 **sample_limit**는 한 번 긁은 샘플 수의 상한입니다. Prometheus 문서는 메트릭 재라벨링 뒤 샘플이 이보다 많으면 스크레이프 전체를 실패로 본다고 적습니다. label_limit, label_name_length_limit, label_value_length_limit도 넘으면 같은 방식으로 스크레이프 전체가 실패합니다.",
          "user_id 10,000개인 앱에 sample_limit 5000을 걸었습니다. 샘플이 10,015개라 30초 동안 15번의 스크레이프가 모두 실패했고, up은 0, 저장된 앱 시계열은 0개였습니다. 문제없던 route와 status 시계열 6개도 함께 빠졌습니다. 그래도 prometheus_tsdb_head_series는 5,603개로, 기준 실행의 618개보다 많았습니다. Prometheus 3.8.0 소스에서 한도는 샘플을 넣으면서 세므로, 한도에 닿기 전 샘플 5,000개의 시계열은 head에 먼저 만들어지고 스크레이프를 되돌려도 남습니다.",
          "Cloudflare는 모든 스크레이프에 sample_limit 200을 기본으로 걸고, 더 필요하면 팀이 설정에서 직접 올리게 합니다. 한도를 넘으면 스크레이프 전체를 버리는 대신 넘는 새 시계열만 버리도록 Prometheus를 고쳐 쓰기도 합니다. OpenTelemetry SDK는 지표 스트림마다 속성 조합을 기본 2,000개까지만 따로 세고, 넘는 측정값은 otel.metric.overflow=true인 점 하나로 합칩니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Time series",
        gloss:
          "The timestamp and value pairs stored for one combination of metric name and label values. Prometheus keeps each combination separately.",
      },
      {
        term: "Cardinality",
        gloss:
          "The number of unique label value combinations of a metric. It can grow as the product of each label's number of values.",
      },
      {
        term: "Cardinality explosion",
        gloss:
          "A sudden jump in label values that floods the server with new series until it runs out of memory.",
      },
      {
        term: "Histogram",
        gloss:
          "A metric that counts observations in buckets. A classic histogram makes as many series per label combination as it has buckets.",
        slug: "metric-types",
      },
      {
        term: "Route template",
        gloss:
          "The route shape, such as /users/{id}, used as the label instead of the actual path such as /users/48213. It bounds the values to the number of routes.",
      },
      {
        term: "sample_limit",
        gloss:
          "A Prometheus scrape setting that caps the samples in one scrape. Above it, the whole scrape fails.",
      },
    ],
    chapters: [
      {
        keyword: "Time series",
        title: "One series per label combination",
        scene: "series",
        body: [
          "Prometheus stores one **time series** per combination of metric name and label values. The Prometheus docs caution that every unique combination of key-value label pairs represents a new time series, which can dramatically increase the amount of data stored. The number of combinations is the **cardinality**.",
          "This scene is a local run recorded on one machine. An app built with client_golang labelled http_requests_total with route (3 values) and status (2 values), and Prometheus 3.8.0 stored the metric as 6 series. With Prometheus' own metrics, the head held 618 series.",
        ],
        note: {
          kind: "limit",
          text: "Adding a label can multiply the series by the number of values that label takes. What happens if every request is labelled with its user id?",
        },
      },
      {
        keyword: "Cardinality explosion",
        title: "Label requests with the user id",
        scene: "explode",
        body: [
          "The same metric got a user_id label, with 10 up to 100,000 values. Each case ran a fresh Prometheus scraping every 2 s for 30 s. The head series went 628, 1,618, 10,618 and 100,618, following the number of values exactly.",
          "At 100,000, Prometheus' resident memory was 337 MB, over four times the base 79 MB, and one scrape took 414 ms (base 1.9 ms). A query for the request rate per route went from 0.10 ms to 107 ms, and the app's text exposition was 7.3 MB. Cloudflare calls a metric suddenly adding a huge number of distinct label values, until Prometheus runs out of memory and you lose all observability, a **cardinality explosion**.",
        ],
        note: {
          kind: "limit",
          text: "That is a single counter. What happens when a histogram with the same labels is added to measure latency?",
        },
      },
      {
        keyword: "Histogram",
        title: "Series multiplied by the buckets",
        scene: "histogram",
        body: [
          'A classic **histogram** makes one series per bucket for every label combination, plus one _sum and one _count. client_golang\'s 11 default buckets plus le="+Inf" make 14 series per label combination.',
          "With 10,000 user ids and a default-bucket histogram, the histogram alone was 140,084 series, the head 150,702, and memory 434 MB. A native histogram with the same labels is one series per label combination: 10,006, with 20,624 in the head and 149 MB of memory. The p99 query took 139 ms on the classic histogram and 20.4 ms on the native one.",
        ],
        note: {
          kind: "limit",
          text: "A native histogram removes the bucket multiplier, but each user still gets a series. The problem is the number of label values itself. How can a label's values be bounded from the start?",
        },
      },
      {
        keyword: "Route template",
        title: "Label with the route template, not the id",
        scene: "template",
        body: [
          "A raw request path in a label makes one series per path that carries an id, such as /users/48213. With 10,000 paths in the route label as they were, the head held 10,618 series, memory was 103 MB and the query took 12.9 ms. With the same paths replaced by the **route template** they matched, /users/{id}, the head held the base 618, memory was 78 MB and the query took 0.06 ms.",
          "The Prometheus docs say not to use labels for dimensions with high cardinality, such as user IDs, email addresses or other unbounded sets of values. Cloudflare points out that anyone making random requests could force an app that labels by path to create a huge number of series, so label values should never come from untrusted sources. This page's __route.go__ puts every path that matches no template under a single other.",
        ],
        note: {
          kind: "cost",
          text: "With templates, per-user numbers leave the metrics. The Prometheus docs say a metric that could exceed a cardinality of 100 calls for fewer dimensions or for moving the analysis to a general-purpose processing system. The OpenTelemetry docs explain that the memory cost of metrics scales with the number of attribute combinations rather than request volume, unlike logs. Still, what stops someone from putting a unique value in a label by mistake?",
        },
      },
      {
        keyword: "sample_limit",
        title: "Stop it with a scrape limit",
        scene: "limit",
        body: [
          "**sample_limit** in a scrape config caps the samples in one scrape. The Prometheus docs say that with more samples than this after metric relabelling, the entire scrape is treated as failed. label_limit, label_name_length_limit and label_value_length_limit fail the whole scrape the same way.",
          "An app with 10,000 user ids ran behind sample_limit 5000. It exposed 10,015 samples, so all 15 scrapes in 30 s failed: up was 0 and no app series was stored. The 6 well-behaved route and status series were lost with them. prometheus_tsdb_head_series still read 5,603, above the base run's 618. In the Prometheus 3.8.0 source the limit is counted as samples are appended, so the series of the 5,000 samples appended before it was hit are created in the head and stay there when the scrape is rolled back.",
          "Cloudflare sets sample_limit 200 on every scrape by default, and teams raise it explicitly in their scrape configuration when they need more. It also runs Prometheus with a patch that, instead of failing the whole scrape, skips only the new series beyond the limit. The OpenTelemetry SDK tracks up to 2,000 attribute combinations per metric stream by default and folds further measurements into a single data point marked otel.metric.overflow=true.",
        ],
      },
    ],
  },
};
