import type { SceneId } from "@/entities/pattern/catalog/mttr/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/mttr.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/mttr의 모델 결과입니다. 장애 기록은 시드를 고정한 모델로
// 만든 2년치 129건이고 실제 서비스의 데이터가 아닙니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The model results the chapter's animation shows. */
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
        term: "MTTx",
        gloss:
          "감지, 확인, 완화, 복구까지 걸린 시간을 장애마다 재서 평균 낸 지표들을 묶어 부르는 이름입니다.",
      },
      {
        term: "MTTR",
        gloss:
          "장애의 첫 영향부터 정상 동작으로 돌아올 때까지 걸린 시간을 여러 장애에서 평균 낸 값입니다.",
      },
      {
        term: "중앙값",
        gloss:
          "값을 크기 순으로 늘어놓았을 때 가운데 오는 값으로, 아주 긴 값 하나에 덜 흔들립니다.",
        slug: "percentiles",
      },
      {
        term: "실패한 배포 복구 시간",
        gloss:
          "DORA가 2023년부터 쓰는 지표로, 배포가 일으킨 장애에서 복구하는 데 걸린 시간만 셉니다.",
      },
      {
        term: "표본 크기",
        gloss: "통계를 낼 때 쓴 장애의 수입니다. 적을수록 같은 분포에서도 값이 크게 흔들립니다.",
      },
      {
        term: "SLI와 SLO",
        gloss: "사용자가 겪는 품질을 직접 재는 지표와 그 지표의 목표입니다.",
        slug: "sli-slo",
      },
    ],
    chapters: [
      {
        keyword: "MTTx",
        title: "장애 하나를 단계로 나누기",
        scene: "timeline",
        body: [
          "Štěpán Davidovič는 장애를 네 시점으로 나눕니다. 제품에 심각한 영향이 처음 생긴 때, 운영자가 알게 된 감지, 심각한 영향은 없어졌지만 저하가 남을 수 있는 완화, 정상 동작으로 돌아온 복구입니다. Atlassian은 알림부터 작업이 시작될 때까지를 확인(acknowledge) 시간으로 셉니다. 이 시간들을 장애마다 재서 평균 낸 지표를 묶어 **MTTx**라고 부릅니다.",
          "이 페이지의 장애 기록은 실제 서비스의 것이 아니라, 시드를 고정한 모델로 만든 2년치 129건입니다. 모든 수치는 모델 결과입니다. 장면은 그중 배포가 일으킨 장애 하나입니다. 4.3분에 감지하고 13.9분에 확인했으며, 44.5분에 완화하고 65.5분에 복구했습니다.",
        ],
        note: {
          kind: "limit",
          text: "장애 하나로는 대응이 나아지는지 알 수 없습니다. 그래서 여러 장애의 시간을 평균 냅니다. 가장 흔히 쓰는 것이 **MTTR**입니다.",
        },
      },
      {
        keyword: "MTTR",
        title: "여러 장애의 평균 내기",
        scene: "mean",
        body: [
          "Davidovič는 **MTTR**을 대상 장애 전체에서 복구 시점에서 첫 영향 시점을 뺀 시간의 평균으로 정의합니다. Atlassian의 식도 전체 중단 시간을 장애 수로 나눈 값입니다. 장면은 모델 기록의 2026년 3분기 장애 25건입니다. 평균은 88.8분, 중앙값은 69.5분이었습니다.",
          "Davidovič가 모은 세 인터넷 회사의 공개 장애 기록에서 장애 시간은 오른쪽으로 긴 꼬리를 가진 분포였습니다. 대부분은 빨리 끝나고, 일부는 오래 끌고, 드물게 아주 긴 장애가 있습니다. 이 모델도 단계별 시간을 로그 정규 분포로 뽑았습니다.",
        ],
        note: {
          kind: "limit",
          text: "평균은 모든 장애를 같은 무게로 더합니다. 아주 긴 장애 하나가 들어오면 어떻게 될까요?",
        },
      },
      {
        keyword: "중앙값",
        title: "긴 장애 하나가 끌어올린 평균",
        scene: "tail",
        body: [
          "모델 기록의 2025년 3분기에는 일부러 60시간짜리 장애 하나를 넣었습니다. 그 한 건 때문에 분기 평균 복구 시간은 96.2분에서 304.7분이 됐습니다. **중앙값**은 87.6분에서 88.0분이 됐습니다.",
          "Davidovič도 평균이 극단값에 민감하다는 비판을 인정하고, 공개 데이터에서 3분보다 짧거나 3일보다 긴 장애(각 데이터의 1~2%)를 뺐습니다. 이렇게 오른쪽 꼬리가 긴 분포는 [백분위수와 평균](percentiles)처럼 중앙값과 상위 백분위수로 봅니다.",
        ],
        note: {
          kind: "limit",
          text: "중앙값으로 바꿔도 남는 문제가 있습니다. MTTR의 R이 무엇인지부터 팀마다 다를 수 있습니다.",
        },
      },
      {
        keyword: "R의 정의",
        title: "같은 기록을 네 가지 MTTR로 재기",
        scene: "definitions",
        body: [
          "Atlassian은 MTTR의 R이 repair, recovery, respond, resolve 중 하나일 수 있다고 적습니다. repair는 수리와 테스트에 쓴 시간이고 이 모델은 확인 시점부터 잽니다. respond는 알림부터, recovery는 실패부터 완전히 동작할 때까지 잽니다. resolve는 재발을 막는 작업까지 넣습니다. 모델 기록의 같은 129건에서 평균은 repair 113.7분, respond 117.7분, recovery 126.3분, resolve 5,980.7분이었습니다.",
          "DORA는 2014년과 2015년 조사에서 mean time to recover를 썼습니다. 2023년 보고서부터는 이를 **실패한 배포 복구 시간**으로 바꾸고 배포가 일으킨 장애만 셉니다. 이전 정의는 데이터센터 장애 같은 외부 요인과 변경이 일으킨 실패를 구분하지 않았습니다. 모델 기록에서 배포가 일으킨 62건만 세면 평균은 82.2분입니다.",
        ],
        note: {
          kind: "limit",
          text: "정의와 통계를 정해도 장애가 드물다는 사실은 그대로입니다. 장애가 적으면 같은 분포에서도 숫자가 얼마나 움직일까요?",
        },
      },
      {
        keyword: "표본 크기",
        title: "아무것도 바뀌지 않아도 움직이는 분기 값",
        scene: "quarters",
        body: [
          "모델 기록의 8개 분기는 모두 같은 분포에서 나왔고 대응 방식도 바뀌지 않았습니다. 그래도 분기 평균 복구 시간은 64.2분에서 304.7분까지 움직였습니다. 긴 장애를 넣은 분기를 빼도 64.2분에서 194.1분이고, 중앙값도 46.6분에서 136.5분까지 움직였습니다. 분기마다 장애가 12건에서 25건뿐이라 **표본 크기**가 작기 때문입니다.",
          "Davidovič는 각 회사의 2019년 장애 수만큼을 반으로 나누고 한쪽만 10% 줄이는 시뮬레이션을 했습니다. 개선이 실제로 있었는데도 MTTR이 나빠 보인 경우가 회사 A 38%, B 40%, C 20%였습니다. 아무것도 바꾸지 않아도 회사 A에서는 19%의 경우에 MTTR이 30분 이상 좋아 보였습니다.",
        ],
        note: {
          kind: "limit",
          text: "장애가 더 많으면 나아지기는 합니다. 하지만 얼마나 많아야 할까요?",
        },
      },
      {
        keyword: "질문에 맞는 지표",
        title: "질문에 맞는 지표 고르기",
        scene: "resample",
        body: [
          "모델의 복구 시간에서 두 묶음을 반씩 뽑아 평균을 비교하는 일을 크기마다 10,000번 했습니다. 아무것도 바뀌지 않았을 때 차이의 90% 구간은 장애 30건에서 평균의 ±70% 정도였고, 1,000건에서도 ±12% 정도였습니다. 한쪽을 실제로 10% 줄여도 30건에서는 39.8%, 1,000건에서도 8.4%의 경우에 나빠 보였습니다. Davidovič의 회사 A에서도 1,000건의 90% 구간은 ±33분, Google의 가장 심각한 장애 1년치에서는 MTTR의 ±18%였습니다.",
          "Davidovič는 MTTx를 추세나 개선을 판단하는 데 쓰지 말라고 결론 내립니다. 대신 감지까지 걸린 시간처럼 바꾸려는 단계만 따로 재거나, 신뢰성이 나아지는지를 묻는다면 사용자가 겪는 품질을 직접 재는 **SLI와 SLO**를 보라고 권합니다. 목표 대비 얼마나 실패했는지는 [오류 예산](error-budget)으로 봅니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "MTTx",
        gloss:
          "A name for the metrics that average, over incidents, the time to detect, acknowledge, mitigate or recover.",
      },
      {
        term: "MTTR",
        gloss: "The mean, over incidents, of the time from first impact to normal operation again.",
      },
      {
        term: "Median",
        gloss:
          "The middle value once the values are sorted; one very long value moves it far less than the mean.",
        slug: "percentiles",
      },
      {
        term: "Failed deployment recovery time",
        gloss:
          "The DORA metric since 2023 that counts only the time to recover from failures a deployment caused.",
      },
      {
        term: "Sample size",
        gloss:
          "How many incidents a statistic is computed from. The fewer, the more it moves even when nothing changed.",
      },
      {
        term: "SLI and SLO",
        gloss: "A metric of the quality users get, measured directly, and the target for it.",
        slug: "sli-slo",
      },
    ],
    chapters: [
      {
        keyword: "MTTx",
        title: "Split one incident into stages",
        scene: "timeline",
        body: [
          "Štěpán Davidovič splits an incident into four points: the first severe product impact, detection when the operator becomes aware, mitigation when there is no longer severe impact though the system may still be degraded, and recovery to normal operation. Atlassian counts the time from alert to work starting as time to acknowledge. Metrics that average these times over incidents are called **MTTx** together.",
          "The incident log on this page is not from a real service: it is 129 incidents over two years, generated by a seeded model, and every number is a model result. The scene shows one of them, caused by a deployment. It was detected at 4.3 min and acknowledged at 13.9 min, mitigated at 44.5 min and recovered at 65.5 min.",
        ],
        note: {
          kind: "limit",
          text: "One incident cannot tell whether response is getting better, so the times of many incidents are averaged. The most common average is **MTTR**.",
        },
      },
      {
        keyword: "MTTR",
        title: "Average over many incidents",
        scene: "mean",
        body: [
          "Davidovič defines **MTTR** as the mean, over all eligible incidents, of the time of recovery minus the time of first product impact. Atlassian's formula is likewise total downtime divided by the number of incidents. The scene shows the 25 incidents of 2026-Q3 in the model log: the mean was 88.8 min and the median 69.5 min.",
          "In the public incident data Davidovič collected from three internet companies, durations followed a positively skewed distribution. Most incidents end quickly, some linger, and a few are very long. The model also draws each stage from a lognormal distribution.",
        ],
        note: {
          kind: "limit",
          text: "The mean adds every incident with the same weight. What happens when one very long incident comes in?",
        },
      },
      {
        keyword: "Median",
        title: "One long incident pulls the mean up",
        scene: "tail",
        body: [
          "One 60-hour incident was planted in 2025-Q3 of the model log. That single incident raised the quarter's mean time to recovery from 96.2 min to 304.7 min. The **median** went from 87.6 min to 88.0 min.",
          "Davidovič also accepts that the mean is sensitive to outliers, and excluded incidents shorter than three minutes or longer than three days, 1 to 2% of each public data set. A distribution with such a long right tail is read with the median and higher percentiles, as in [Percentiles vs Averages](percentiles).",
        ],
        note: {
          kind: "limit",
          text: "Switching to the median leaves another problem: teams may not even agree on what the R in MTTR stands for.",
        },
      },
      {
        keyword: "What R stands for",
        title: "Measure the same log as four MTTRs",
        scene: "definitions",
        body: [
          "Atlassian writes that the R in MTTR can stand for repair, recovery, respond or resolve. Repair is the time spent repairing and testing, which this model counts from acknowledgement. Respond counts from the alert, and recovery from the failure until the system is fully operational. Resolve also includes the work that keeps the failure from happening again. Over the same 129 incidents of the model log, the means were 113.7 min for repair, 117.7 min for respond, 126.3 min for recovery and 5,980.7 min for resolve.",
          "DORA used mean time to recover in its 2014 and 2015 studies. Since the 2023 report it is **failed deployment recovery time**, counting only failures a deployment caused, because the earlier definition did not separate those from external factors such as a data center outage. Counting only the 62 deployment-caused incidents of the model log, the mean is 82.2 min.",
        ],
        note: {
          kind: "limit",
          text: "Fixing the definition and the statistic does not make incidents more frequent. With few incidents, how much does the number move under the same distribution?",
        },
      },
      {
        keyword: "Sample size",
        title: "Quarterly values that move with nothing changed",
        scene: "quarters",
        body: [
          "All 8 quarters of the model log come from the same distribution, and the response never changed. Still, the quarterly mean time to recovery ranged from 64.2 min to 304.7 min. Without the planted quarter it ranged from 64.2 min to 194.1 min, and the median from 46.6 min to 136.5 min. Each quarter has only 12 to 25 incidents: the **sample size** is small.",
          "Davidovič split each company's 2019 incident count in two and shortened one half by 10% in a simulation. Although the improvement was real, MTTR looked worse in 38% of the runs for Company A, 40% for B and 20% for C. With nothing changed at all, Company A's MTTR looked at least half an hour better 19% of the time.",
        ],
        note: {
          kind: "limit",
          text: "More incidents do help. But how many would it take?",
        },
      },
      {
        keyword: "A metric for the question",
        title: "Pick a metric for the question",
        scene: "resample",
        body: [
          "Two halves were drawn from the model's recovery times and their means compared, 10,000 times for each size. With nothing changed, the 90% interval of the difference was about ±70% of the mean at 30 incidents, and still about ±12% at 1,000. With one half really 10% shorter, it looked worse in 39.8% of the trials at 30 incidents and in 8.4% even at 1,000. For Davidovič's Company A, the 90% interval at 1,000 incidents was ±33 min, and for a year of Google's most severe incidents ±18% of MTTR.",
          "Davidovič concludes that MTTx should not be used to judge trends or improvements. He suggests measuring only the stage you are changing, such as the time to detection, or, if the question is whether reliability is improving, looking at **SLI and SLO**, which measure the quality users get directly. How much of the target has been missed is read from the [Error Budget](error-budget).",
        ],
      },
    ],
  },
};
