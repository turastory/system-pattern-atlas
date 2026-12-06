import type { SceneId } from "@/entities/pattern/catalog/metric-types/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/metric-types.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/metric-types에서 한 머신으로 기록한 로컬 실행입니다
// (14코어 호스트의 colima VM 4 vCPU, Prometheus 3.8.0, client_golang v1.25.0).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded run the chapter's animation replays. */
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
        term: "게이지",
        gloss:
          "오르내리는 현재 값 하나를 내보내는 지표입니다. 처리 중인 요청 수와 메모리 사용량이 예입니다.",
      },
      {
        term: "카운터",
        gloss: "처리한 요청 수처럼 늘어나기만 하는 누적 값입니다. rate()로 초당 증가량을 읽습니다.",
      },
      {
        term: "카운터 리셋",
        gloss:
          "프로세스가 재시작해 카운터가 0부터 다시 시작하는 일입니다. rate()와 increase()가 보정합니다.",
      },
      {
        term: "요약",
        gloss:
          "인스턴스 안에서 정해 둔 분위수를 계산해 내보내는 지표입니다. 인스턴스끼리 합칠 수 없습니다.",
      },
      {
        term: "히스토그램",
        gloss:
          "관측값을 버킷별로 세어 내보내는 지표입니다. 여러 인스턴스의 버킷을 더해 분위수를 구합니다.",
      },
      {
        term: "버킷 경계",
        gloss:
          "고전 히스토그램이 관측값을 나누는 상한값(le)입니다. 분위수 추정의 오차가 이 간격으로 정해집니다.",
      },
      {
        term: "네이티브 히스토그램",
        gloss:
          "해상도만 정하면 지수 간격의 버킷이 생기고, 히스토그램 하나가 시계열 하나인 Prometheus 히스토그램입니다.",
      },
    ],
    chapters: [
      {
        keyword: "게이지",
        title: "지금 값을 그대로 내보내기",
        scene: "gauge",
        body: [
          "**게이지**는 오르내리는 값 하나를 그때그때 내보냅니다. Prometheus 문서는 온도, 메모리 사용량, 동시에 처리 중인 요청 수를 예로 듭니다. Prometheus는 정해진 간격(scrape_interval)으로 값을 긁어 가므로, 저장되는 것은 긁는 순간의 값입니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. client_golang으로 만든 앱에 초당 20건을 보내고, 7초마다 1초 동안 300건을 더 보냈습니다. 앱은 직전 1초에 처리한 요청 수를 게이지 __demo_requests_last_second__로 내보냈고, Prometheus 3.8.0이 5초마다 긁었습니다. 300건이 몰린 9번 가운데 게이지에 잡힌 것은 2번이었습니다. 표본 하나가 5초를 대표한다고 보고 더하면 4,180건으로, 실제로 처리한 3,898건과 달랐습니다.",
        ],
        note: {
          kind: "limit",
          text: "게이지는 긁는 순간의 값만 남기므로 그 사이에 일어난 일은 보이지 않습니다. Google SRE 책은 CPU 부하를 1분 단위로 보면 꽤 오래 이어진 급등도 드러나지 않는다고 적습니다. 그렇다면 순간 값 대신 처리한 요청을 계속 더해 두면 어떨까요? 이것이 **카운터**입니다.",
        },
      },
      {
        keyword: "카운터",
        title: "누적 값을 세고 rate로 읽기",
        scene: "counter",
        body: [
          "**카운터**는 늘어나기만 하는 누적 값입니다. Prometheus 문서는 처리한 요청 수, 끝낸 작업 수, 오류 수를 예로 들고, 줄어들 수 있는 값에는 쓰지 말라고 합니다. 읽을 때는 rate()로 초당 증가량을 구합니다. 긁는 사이에 몰린 요청도 다음 표본의 누적 값에 들어 있습니다.",
          "같은 부하에서 30초에 앱을 재시작하자 카운터가 0부터 다시 시작했습니다. 이것이 **카운터 리셋**입니다. rate()와 increase()는 값이 줄어든 지점을 리셋으로 보고 보정합니다. 표본 사이의 증가분을 이렇게 더하면 3,881건이었고, 마지막 값에서 처음 값을 빼면 재시작 뒤의 2,095건만 남았습니다. increase()는 범위 끝까지 늘려 잡아 3,985.2건을 냈습니다.",
        ],
        note: {
          kind: "cost",
          text: "첫 프로세스는 마지막으로 긁힌 뒤 종료될 때까지 17건을 더 처리했고, 이 17건은 어느 표본에도 남지 않았습니다. 요청 수는 이렇게 셉니다. 그런데 요청마다 걸린 시간처럼 분포를 봐야 하는 값은 숫자 하나에 담기지 않습니다. 앱 안에서 분위수를 계산해 내보내면 어떨까요? 이것이 **요약(summary)**입니다.",
        },
      },
      {
        keyword: "요약",
        title: "인스턴스 안에서 분위수 계산하기",
        scene: "summary",
        body: [
          "**요약**은 인스턴스 안에서 정해 둔 분위수를 계산해 관측 수, 합계와 함께 내보냅니다. Prometheus 문서는 이 분위수가 대개 매우 정확하지만, 나중에 다른 분위수나 다른 시간 창으로 다시 계산할 수 없다고 적습니다. client_golang의 요약은 기본으로 최근 10분의 관측을 씁니다.",
          "인스턴스 셋에 지연 표본을 넣었습니다. a와 b는 중앙값 40ms와 60ms로 18,000건과 10,000건, c는 중앙값 400ms로 2,000건입니다. 요약이 낸 p99는 a 101.0ms, b 149.8ms, c 829.8ms로, 각 인스턴스의 실제 값 101.1ms, 149.5ms, 809.1ms와 가까웠습니다.",
        ],
        note: {
          kind: "limit",
          text: "세 p99를 평균하면 360.2ms지만, 요청 30,000건 전체의 실제 p99는 546.3ms였습니다. Prometheus 문서는 요약의 분위수는 합칠 수 없고, 평균을 내면 통계적으로 의미 없는 값이 된다고 적습니다. 그렇다면 분위수 대신 구간별 개수를 내보내 서버에서 더하면 어떨까요? 이것이 **히스토그램**입니다.",
        },
      },
      {
        keyword: "히스토그램",
        title: "구간별로 세고 서버에서 합치기",
        scene: "histogram",
        body: [
          "**히스토그램**은 관측값을 버킷별로 셉니다. 고전 히스토그램은 버킷마다 상한값 le 라벨이 붙은 누적 카운터 _bucket과 _sum, _count를 내보냅니다. 버킷 수는 카운터처럼 더할 수 있으므로, 인스턴스들의 버킷을 sum by (le)로 더한 뒤 histogram_quantile()로 분위수를 구합니다.",
          "같은 세 인스턴스의 지연을 10ms 버킷 히스토그램에도 넣었습니다. 버킷을 더한 히스토그램의 p99는 545.7ms로 실제 546.3ms와 거의 같았습니다.",
        ],
        note: {
          kind: "cost",
          text: "히스토그램은 버킷 안에서 값이 어디 있었는지 모릅니다. histogram_quantile()은 버킷 안에 값이 고르게 퍼져 있다고 보고 보간합니다. 같은 데이터를 client_golang 기본 버킷에 넣자 p99는 680.9ms였습니다. 버킷 경계는 정확도를 얼마나 바꿀까요?",
        },
      },
      {
        keyword: "버킷 경계",
        title: "버킷 경계가 정하는 정확도",
        scene: "buckets",
        body: [
          "300ms 근처에 몰린 지연 10,000건(표준편차 10ms)을 두 히스토그램에 넣었습니다. client_golang 기본 버킷 __DefBuckets__는 0.25초 다음 **버킷 경계**가 0.5초라서, 10,000건이 모두 (0.25, 0.5] 버킷 하나에 들어갔습니다. 실제 p99는 323.9ms인데 histogram_quantile()은 497.5ms를, 10ms 버킷은 326.3ms를 냈습니다.",
          "Prometheus 문서는 고전 히스토그램의 분위수 오차가 그 분위수가 든 버킷의 폭으로 제한된다고 적습니다. 경계를 촘촘히 하면 정확해지지만, 고전 히스토그램은 버킷마다 시계열을 하나씩 만듭니다. 이 실행에서 기본 버킷 히스토그램은 인스턴스 하나에 시계열 14개, 10ms 버킷은 107개였습니다.",
        ],
        note: {
          kind: "limit",
          text: "버킷 경계는 계측할 때 정해야 하고, 바꾸면 이전 데이터와 합치기 어렵습니다. 라벨 조합마다 시계열이 버킷 수만큼 생기므로 [지표 카디널리티](cardinality)도 커집니다. 버킷을 미리 정하지 않고도 촘촘하게 셀 수는 없을까요? 이것이 **네이티브 히스토그램**입니다.",
        },
      },
      {
        keyword: "네이티브 히스토그램",
        title: "버킷을 정하지 않는 네이티브 히스토그램",
        scene: "native",
        body: [
          "**네이티브 히스토그램**은 해상도만 정하면 지수 간격의 버킷이 관측값에 따라 생깁니다. 샘플 하나에 개수, 합계, 버킷이 모두 들어가므로 히스토그램 하나가 시계열 하나입니다. Prometheus 문서는 네이티브 히스토그램은 해상도가 달라도 늘 서로 합칠 수 있다며, 쓸 수 있으면 고전 히스토그램과 요약보다 네이티브 히스토그램을 권합니다. OpenTelemetry의 지수 히스토그램은 Prometheus에 들어오면 네이티브 히스토그램이 됩니다.",
          "client_golang에서 __NativeHistogramBucketFactor__를 1.1로 두고 Prometheus의 scrape_native_histograms를 켰습니다. 300ms 근처 데이터의 p99는 324.2ms, 세 인스턴스를 합친 p99는 547.0ms였고, 시계열은 인스턴스마다 1개였습니다. 요약도 324.1ms로 정확했지만, 요약은 인스턴스끼리 합칠 수 없습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Gauge",
        gloss:
          "A metric that exposes one current value that goes up and down, such as requests in progress or memory in use.",
      },
      {
        term: "Counter",
        gloss:
          "A cumulative value that only goes up, such as requests served. You read it with rate() as a per-second increase.",
      },
      {
        term: "Counter reset",
        gloss:
          "A counter starting again from zero because its process restarted. rate() and increase() adjust for it.",
      },
      {
        term: "Summary",
        gloss:
          "A metric that computes preset quantiles inside each instance and exposes them. Instances' quantiles cannot be combined.",
      },
      {
        term: "Histogram",
        gloss:
          "A metric that counts observations in buckets. Adding the buckets of several instances gives their combined quantiles.",
      },
      {
        term: "Bucket boundaries",
        gloss:
          "The upper bounds (le) a classic histogram sorts observations by. Their spacing bounds the error of a quantile estimate.",
      },
      {
        term: "Native histogram",
        gloss:
          "A Prometheus histogram with exponential buckets created from a chosen resolution, stored as one series per histogram.",
      },
    ],
    chapters: [
      {
        keyword: "Gauge",
        title: "Expose the current value as it is",
        scene: "gauge",
        body: [
          "A **gauge** exposes one value that goes up and down. The Prometheus docs give temperatures, current memory usage and the number of concurrent requests as examples. Prometheus scrapes the value at a fixed interval (scrape_interval), so what it stores is the value at the moment of each scrape.",
          "This scene is a local run recorded on one machine. An app built with client_golang got 20 requests per second, plus 300 more within one second every 7 s. It exposed the requests it served in the previous second as the gauge __demo_requests_last_second__, and Prometheus 3.8.0 scraped it every 5 s. Of the 9 bursts of 300, the gauge caught 2. Counting each sample as standing for 5 s gives 4,180 requests, against the 3,898 actually served.",
        ],
        note: {
          kind: "limit",
          text: "A gauge keeps only the value at each scrape, so whatever happens in between is invisible. The Google SRE book notes that observing CPU load over the time span of a minute won't reveal even quite long-lived spikes. What if, instead of the current value, the app kept adding up the requests it served? That is a **counter**.",
        },
      },
      {
        keyword: "Counter",
        title: "Count cumulatively and read it with rate",
        scene: "counter",
        body: [
          "A **counter** is a cumulative value that only goes up. The Prometheus docs give requests served, tasks completed and errors as examples, and say not to use one for a value that can decrease. You read it with rate(), the per-second increase. Requests that pile up between scrapes are still in the next sample's total.",
          "Under the same load the app restarted at 30 s and its counter started again from 0. That is a **counter reset**. rate() and increase() treat the drop as a reset and adjust for it. Adding the increases between samples this way gives 3,881 requests; the last sample minus the first leaves only the 2,095 served after the restart. increase() extrapolated to the ends of the range and returned 3,985.2.",
        ],
        note: {
          kind: "cost",
          text: "The first process served 17 more requests after its last scrape and before it exited, and those 17 are in no sample. That is how requests are counted. A value whose distribution matters, such as how long each request took, does not fit in one number. What if the app computed the quantiles itself and exposed them? That is a **summary**.",
        },
      },
      {
        keyword: "Summary",
        title: "Compute quantiles inside each instance",
        scene: "summary",
        body: [
          "A **summary** computes preset quantiles inside the instance and exposes them with the count and sum of observations. The Prometheus docs say these quantiles are usually very accurate, but cannot be recalculated later for another quantile or time window. client_golang summaries use the last 10 minutes of observations by default.",
          "Three instances got latency samples: a and b 18,000 and 10,000 with medians of 40 ms and 60 ms, c 2,000 with a median of 400 ms. Their summaries reported p99s of 101.0 ms, 149.8 ms and 829.8 ms, close to each instance's true 101.1 ms, 149.5 ms and 809.1 ms.",
        ],
        note: {
          kind: "limit",
          text: "The average of the three p99s is 360.2 ms, but the true p99 of all 30,000 requests was 546.3 ms. The Prometheus docs say summary quantiles cannot be aggregated, and averaging them yields statistically nonsensical values. What if the instances exposed counts per range instead and the server added them up? That is a **histogram**.",
        },
      },
      {
        keyword: "Histogram",
        title: "Count per bucket and combine on the server",
        scene: "histogram",
        body: [
          "A **histogram** counts observations in buckets. A classic histogram exposes a cumulative counter _bucket per bucket, labelled with its upper bound le, plus _sum and _count. Bucket counts add up like counters, so you sum the instances' buckets by le and then take histogram_quantile().",
          "The same three instances' latencies also went into histograms with 10 ms buckets. The p99 of the summed histogram was 545.7 ms, almost the true 546.3 ms.",
        ],
        note: {
          kind: "cost",
          text: "A histogram does not know where in a bucket each value was. histogram_quantile() assumes values are spread evenly inside the bucket and interpolates. With the same data in client_golang's default buckets the p99 came out at 680.9 ms. How much do bucket boundaries change the accuracy?",
        },
      },
      {
        keyword: "Bucket boundaries",
        title: "Bucket boundaries set the accuracy",
        scene: "buckets",
        body: [
          "10,000 latencies around 300 ms (standard deviation 10 ms) went into two histograms. client_golang's default __DefBuckets__ puts its **bucket boundaries** at 0.25 s and then 0.5 s, so all 10,000 fell into the one bucket (0.25, 0.5]. The true p99 was 323.9 ms; histogram_quantile() returned 497.5 ms from those buckets and 326.3 ms from 10 ms buckets.",
          "The Prometheus docs say the quantile error of a classic histogram is limited by the width of the bucket the quantile is in. Finer boundaries are more accurate, but a classic histogram makes one series per bucket. In this run the default-bucket histogram was 14 series per instance and the 10 ms one 107.",
        ],
        note: {
          kind: "limit",
          text: "Bucket boundaries have to be picked at instrumentation time, and changing them makes old and new data hard to combine. Every label combination gets as many series as there are buckets, so the [metric cardinality](cardinality) grows too. Can a histogram count finely without picking buckets in advance? That is a **native histogram**.",
        },
      },
      {
        keyword: "Native histogram",
        title: "A native histogram picks no buckets",
        scene: "native",
        body: [
          "A **native histogram** takes a resolution, and exponential buckets appear as observations arrive. One sample holds the count, the sum and the buckets, so one histogram is one series. The Prometheus docs say native histograms are always aggregatable with each other, even if the resolution changed, and recommend them over classic histograms and summaries when you can use them. OpenTelemetry's exponential histograms become native histograms when Prometheus ingests them.",
          "client_golang ran with __NativeHistogramBucketFactor__ 1.1 and Prometheus with scrape_native_histograms on. The p99 of the data around 300 ms came out at 324.2 ms and the three instances' combined p99 at 547.0 ms, from one series per instance. The summary was accurate too at 324.1 ms, but summaries cannot be combined across instances.",
        ],
      },
    ],
  },
};
