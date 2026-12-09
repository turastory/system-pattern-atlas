import type { SceneId } from "@/entities/pattern/catalog/universal-scalability-law/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/universal-scalability-law.tsv
// 장면과 수치는 research/verify/universal-scalability-law에서 한 머신으로 기록한 로컬 실행입니다
// (Apple M4 Pro, go test -bench, 작업자 1에서 10개, 다섯 번의 중앙값, 다른 작업과 함께 쓴 머신).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded series and lines the chapter's plot draws. */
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
        term: "선형 확장",
        gloss:
          "작업자를 N배로 늘리면 처리량도 N배가 되는 경우입니다. 작업자끼리 나누는 것이 없을 때 가깝게 나옵니다.",
      },
      {
        term: "경합",
        gloss:
          "잠금이나 DB 한 대처럼 함께 쓰는 자원을 줄 서서 기다리느라 생기는 손실입니다. USL의 α이고, Gunther의 하드웨어 식에서는 σ로 씁니다.",
      },
      {
        term: "암달의 법칙",
        gloss: "경합만 있는 USL(β = 0)입니다. 처리량이 1/α 아래에서 평평해질 뿐 줄어들지 않습니다.",
        slug: "amdahls-law",
      },
      {
        term: "일관성 비용",
        gloss:
          "작업자끼리 데이터를 서로 맞추느라 드는 지연입니다. 작업자 쌍마다 생긴다고 보아 N(N - 1)에 곱하는 β이고, 하드웨어 식에서는 κ로 씁니다.",
      },
      {
        term: "역행 구간",
        gloss:
          "작업자를 더 늘렸는데 처리량이 오히려 줄어드는 구간입니다. β가 0보다 클 때만 USL이 그립니다.",
      },
      {
        term: "외삽",
        gloss: "측정한 범위 밖의 값을 맞춘 곡선으로 어림하는 일입니다.",
      },
    ],
    chapters: [
      {
        keyword: "선형 확장",
        title: "아무것도 나누지 않는 작업자 늘리기",
        scene: "free",
        body: [
          "작업자끼리 나누는 것이 없으면 작업자를 N배로 늘릴 때 처리량도 N배에 가깝게 늡니다. [수평 확장](horizontal-scaling)으로 인스턴스를 더할 때 기대하는 것도 이 **선형 확장**입니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. Apple M4 Pro(성능 코어 10개)에서 go test -bench의 b.RunParallel로 작업자 1개에서 10개까지 돌리고, 다섯 번씩 재서 중앙값을 썼습니다. 다른 작업이 같은 머신을 쓰고 있어 부하 평균이 12.69였고, 다섯 번 사이의 차이가 중앙값보다 큰 점도 있습니다. 작업마다 xorshift를 8,000번 돌리는 __free__ 작업은 작업자 10개에서 9.57배였습니다.",
        ],
        note: {
          kind: "limit",
          text: "실제 작업은 잠금, 커넥션 풀, DB 한 대처럼 함께 쓰는 것을 거칩니다. 모든 작업이 잠금 하나를 거치면 처리량은 어떻게 될까요?",
        },
      },
      {
        keyword: "경합",
        title: "잠금 하나를 줄 서서 기다리기",
        scene: "lock",
        body: [
          "__lock__ 작업은 같은 일 뒤에 sync.Mutex 하나를 잡고 xorshift를 1,500번 더 돌립니다. 처리량은 작업자 5개까지 3.91배로 오른 뒤 3.6배 언저리에서 멈췄습니다. 함께 쓰는 자원을 줄 서서 기다리는 이 손실을 Gunther는 **경합**(α)이라 부릅니다.",
          "경합만 있다고 보면 **암달의 법칙** C(N) = N / (1 + α(N - 1))이 됩니다. 처리량은 1/α에 다가갈 뿐 넘지 못합니다. 이 항목의 usl.go로 α만 맞추자 α 0.17, 상한 6.1배, 평균 오차 11.6%였습니다.",
        ],
        note: {
          kind: "limit",
          text: "작업자 5개 뒤로 측정값은 3.91배에서 3.56배까지 내려갔지만 암달의 곡선은 내려가지 않습니다. 작업자끼리 데이터를 서로 맞춰야 하면 어떻게 될까요?",
        },
      },
      {
        keyword: "일관성 비용",
        title: "모든 작업자와 맞추느라 줄어드는 처리량",
        scene: "coherent",
        body: [
          "__coherent__ 작업에서는 잠금을 잡은 작업자가 모든 작업자의 캐시 줄을 16개씩 읽고 확인 값을 써 넣습니다. 그 줄은 방금 다른 코어가 쓴 것이라, 잠금 안의 일이 작업자 수만큼 늘어납니다. 처리량은 작업자 4개에서 2.64배로 가장 높았고 10개에서는 2.34배였습니다. 작업자를 더해 처리량이 줄어드는 이 구간이 **역행 구간**입니다.",
          "Gunther의 범용 확장성 법칙(USL)은 경합에 **일관성 비용**(β) 항을 더해 C(N) = N / (1 + α(N - 1) + βN(N - 1))로 씁니다. 데이터를 맞추는 지연이 작업자 쌍마다 생긴다고 보는 항입니다. β가 0보다 크면 처리량은 sqrt((1 - α)/β)개에서 정점을 찍고 떨어집니다. 이 실행에 맞추자 α 0.089, β 0.0281, 정점 5.7개, 평균 오차 3.9%였고, 같은 점에 암달만 맞추면 오차가 11.0%였습니다.",
          "측정값은 작업자 4개에서 6개까지 2.64배, 2.63배, 2.57배로 거의 평평했습니다. 정점 5.7개는 그 평평한 구간 안을 가리키는 어림이고, 측정한 최고점은 4개였습니다.",
        ],
        note: {
          kind: "cost",
          text: "계수 두 개를 얻으려면 작업자 수를 바꿔 가며 여러 번 재야 합니다. 측정을 아껴 앞쪽 몇 점만 재면 어떻게 될까요?",
        },
      },
      {
        keyword: "외삽",
        title: "앞쪽 측정점만으로 정점 어림하기",
        scene: "extrapolate",
        body: [
          "lock 작업의 작업자 1에서 4개 측정만으로 USL을 맞추자 α 0.028, β 0으로 정점이 없었습니다. 이 곡선을 작업자 10개까지 **외삽**하면 7.98배지만 측정은 3.56배였고, 5개부터의 오차는 최대 124.5%였습니다. 앞쪽 네 점에는 5개부터 드러나는 한계의 정보가 없었습니다.",
          "Gunther 등은 J2EE 애플리케이션에서 같은 일을 보고합니다. 처음 데이터로는 정점이 사용자 약 12,000명으로 어림됐지만, 부하를 더 올려 잰 뒤에는 약 2,000명이었습니다. 그들은 처음 예측이 틀린 것이 아니라 처음 데이터에 JVM의 뒤쪽 한계 정보가 없었다고 설명합니다. Gunther는 적어도 측정점 여섯 개 정도를 모으라고 권합니다.",
        ],
        note: {
          kind: "limit",
          text: "점을 충분히 모아 잘 맞췄다면, 계수만 보고 무엇을 고칠지도 정할 수 있을까요?",
        },
      },
      {
        keyword: "계수 해석",
        title: "계수를 원인으로 읽지 않기",
        scene: "cause",
        body: [
          "lock 작업의 코드에는 잠금 하나뿐이고 작업자끼리 데이터를 주고받지 않습니다. Holtman과 Gunther의 분류표는 잠금이나 순서 맞추기가 필요한 작업을 경합만 있는 경우(α > 0, β = 0)로 듭니다. 그런데 열 점 전체에 USL을 맞추자 α 0, β 0.0205가 나왔습니다. 측정값이 작업자 5개에서 꺾인 뒤 조금 내려갔기 때문이고, 이 기록은 그 하강의 원인을 따로 재지 않았습니다.",
          "계수는 곡선의 모양을 요약합니다. Gunther 등의 memcached 사례에서 고친 것은 캐시 전체를 막던 뮤텍스를 파티션별 뮤텍스로 나누고, 요청마다 갱신하던 통계를 스레드별로 둔 코드 변경이었습니다. 그들은 분석가의 몫은 측정과 검증이고, 무엇을 고칠지는 구현을 아는 엔지니어와의 논의에서 나온다고 씁니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Linear scaling",
        gloss:
          "Throughput that grows N times when the workers grow N times. It comes close when the workers share nothing.",
      },
      {
        term: "Contention",
        gloss:
          "Loss from waiting in line for something shared, such as a lock or one database. It is the USL's α; Gunther's hardware form calls it σ.",
      },
      {
        term: "Amdahl's law",
        gloss:
          "The USL with contention only (β = 0). Throughput levels off below 1/α and never falls.",
        slug: "amdahls-law",
      },
      {
        term: "Coherency",
        gloss:
          "Delay from keeping shared data consistent between workers. It is taken to arise for every pair of workers, so β multiplies N(N - 1); the hardware form calls it κ.",
      },
      {
        term: "Retrograde region",
        gloss: "Where adding workers lowers throughput. The USL draws it only when β is above 0.",
      },
      {
        term: "Extrapolation",
        gloss: "Estimating values outside the measured range from a fitted curve.",
      },
    ],
    chapters: [
      {
        keyword: "Linear scaling",
        title: "Add workers that share nothing",
        scene: "free",
        body: [
          "When workers share nothing, N times the workers give close to N times the throughput. This **linear scaling** is also what adding instances in [horizontal scaling](horizontal-scaling) hopes for.",
          "This scene is a local run recorded on one machine. On an Apple M4 Pro (10 performance cores), b.RunParallel under go test -bench ran 1 to 10 workers, five times each, and the medians are shown. Other jobs were using the same machine (load average 12.69), and at some points the five samples spread wider than the median itself. The __free__ workload, 8,000 rounds of xorshift per operation, reached 9.57 times at 10 workers.",
        ],
        note: {
          kind: "limit",
          text: "Real work goes through something shared, such as a lock, a connection pool or one database. What happens to throughput when every operation goes through one lock?",
        },
      },
      {
        keyword: "Contention",
        title: "Wait in line for one lock",
        scene: "lock",
        body: [
          "The __lock__ workload does the same work, then takes one sync.Mutex and runs 1,500 more rounds of xorshift. Throughput rose to 3.91 times at 5 workers and then stayed around 3.6 times. Gunther calls this loss from waiting in line for a shared resource **contention** (α).",
          "With contention alone the curve is **Amdahl's law**, C(N) = N / (1 + α(N - 1)). Throughput approaches 1/α and never passes it. Fitting α alone with this entry's usl.go gave α 0.17, a ceiling of 6.1 times and a mean error of 11.6%.",
        ],
        note: {
          kind: "limit",
          text: "Past 5 workers the measurements went down from 3.91 to 3.56 times, but Amdahl's curve cannot go down. What happens when workers have to keep data consistent with each other?",
        },
      },
      {
        keyword: "Coherency",
        title: "Throughput lost to keeping every worker in step",
        scene: "coherent",
        body: [
          "In the __coherent__ workload the lock holder reads 16 cache lines of every worker and writes an acknowledgement into them. Other cores have just written those lines, so the work inside the lock grows with the number of workers. Throughput peaked at 2.64 times with 4 workers and was 2.34 times at 10. This stretch where more workers do less is the **retrograde region**.",
          "Gunther's Universal Scalability Law (USL) adds a **coherency** (β) term to contention: C(N) = N / (1 + α(N - 1) + βN(N - 1)). The term takes the delay of making data consistent to arise for every pair of workers. With β above 0, throughput peaks at sqrt((1 - α)/β) workers and then falls. Fitted to this run it gave α 0.089, β 0.0281, a peak at 5.7 and a mean error of 3.9%; Amdahl alone on the same points had an error of 11.0%.",
          "From 4 to 6 workers the measurements were almost flat: 2.64, 2.63 and 2.57 times. The peak at 5.7 is an estimate inside that flat stretch; the highest measured point was at 4.",
        ],
        note: {
          kind: "cost",
          text: "Two coefficients take several measurements at different worker counts. What if only the first few points are measured to save effort?",
        },
      },
      {
        keyword: "Extrapolation",
        title: "Estimate the peak from the first points only",
        scene: "extrapolate",
        body: [
          "Fitting the USL to the lock workload's measurements at 1 to 4 workers only gave α 0.028 and β 0, with no peak. **Extrapolation** of that curve to 10 workers gives 7.98 times, but the measurement was 3.56 times, and from 5 workers on the error reached 124.5%. The first four points carried no information about the limit that shows from 5 on.",
          "Gunther et al. report the same with a J2EE application. The initial data put the peak at about 12,000 users; after measuring at higher load it was about 2,000. They explain that the first projection was not wrong: the initial data held no information about a later scaling limit in the JVM. Gunther asks for at least half a dozen data points.",
        ],
        note: {
          kind: "limit",
          text: "With enough points and a good fit, can the coefficients alone decide what to fix?",
        },
      },
      {
        keyword: "Reading the coefficients",
        title: "Don't read the coefficients as the cause",
        scene: "cause",
        body: [
          "The lock workload's code has one lock and no data passed between workers. Holtman and Gunther's table lists tasks requiring locking or sequencing as contention-limited (α > 0, β = 0). Yet the USL fitted to all ten points gave α 0 and β 0.0205. The measurements bent at 5 workers and then went down a little, and this record did not measure the cause of that fall.",
          "The coefficients summarize the shape of the curve. In Gunther et al.'s memcached case, the fix was a code change: the single mutex guarding the whole cache became one mutex per partition, and the stats updated on every request moved to a per-thread structure. They write that the analyst's role is to measure and validate, and what to change comes from discussion with the engineers who know the implementation.",
        ],
      },
    ],
  },
};
