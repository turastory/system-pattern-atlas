import type { SceneId } from "@/entities/pattern/catalog/burn-rate-alert/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/burn-rate-alert.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/burn-rate-alert에서 한 머신으로 기록한 로컬 실행입니다
// (요청 수는 생성한 값, Prometheus 3.8.0이 15초마다 알림 식을 평가).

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
        term: "오류 예산",
        gloss: "SLO가 허용하는 실패의 양입니다. 99.9% SLO라면 기간 동안 요청의 0.1%입니다.",
        slug: "error-budget",
      },
      {
        term: "오류율 임계값",
        gloss: "최근 짧은 창의 오류율이 SLO가 허용하는 비율을 넘으면 바로 알리는 방식입니다.",
      },
      {
        term: "소진율",
        gloss:
          "서비스가 SLO에 비해 오류 예산을 얼마나 빨리 쓰는지입니다. 1이면 기간 끝에 예산이 꼭 0이 됩니다.",
      },
      {
        term: "다중 소진율",
        gloss:
          "빠른 소진에는 짧은 창과 큰 소진율을, 느린 소진에는 긴 창과 작은 소진율을 거는 방식입니다.",
      },
      {
        term: "다중 창",
        gloss:
          "긴 창과 그 1/12 길이의 짧은 창이 모두 소진율을 넘을 때만 알려, 오류가 멈추면 곧 알림도 멈추게 합니다.",
      },
      {
        term: "정밀도와 재현율",
        gloss:
          "정밀도는 울린 알림 가운데 중요한 사건의 비율, 재현율은 중요한 사건 가운데 알린 비율입니다.",
      },
    ],
    chapters: [
      {
        keyword: "오류율 임계값",
        title: "오류율이 SLO를 넘으면 알리기",
        scene: "threshold",
        body: [
          "SLO가 30일 동안 99.9%라면 요청의 0.1%까지는 실패해도 됩니다. 이 허용량이 **오류 예산**입니다. 가장 단순한 알림은 최근 오류율이 이 비율을 넘을 때 울리는 **오류율 임계값**입니다. Google SRE Workbook의 첫 방식은 최근 10분 오류율이 0.1% 이상이면 알리고, 전면 장애를 0.6초 만에 잡는다고 적습니다.",
          "이 장면은 한 머신에서 만든 로컬 실행입니다. 초당 100건 요청의 성공과 실패를 정한 확률로 생성해 Prometheus 3.8.0에 채워 넣고, 알림 식을 15초마다 평가했습니다. 요청 0.09%가 24시간 동안 실패하자 24시간 오류율은 0.0915%로 SLO 안이었습니다. 그런데 10분 임계값 알림은 켜졌다 꺼지기를 139번 했고, 켜져 있던 시간은 모두 5시간 33분 15초였습니다. 3분 동안 요청 5%가 실패한 스파이크에도 12분 30초 동안 울렸습니다. 그 스파이크가 쓴 예산은 30일 예산의 0.35%였습니다.",
        ],
        note: {
          kind: "limit",
          text: "Workbook은 이 방식의 정밀도가 낮다고 적습니다. 알림에 손대지 않고 하루 144번 받고도 SLO를 지킬 수 있습니다. 중요한 것은 오류가 있는지가 아니라 예산을 얼마나 빨리 쓰는지입니다. 그렇다면 예산이 줄어드는 속도로 알리면 어떨까요? 그 속도가 **소진율**입니다.",
        },
      },
      {
        keyword: "소진율",
        title: "예산이 줄어드는 속도로 알리기",
        scene: "single",
        body: [
          "**소진율**은 서비스가 SLO에 비해 오류 예산을 얼마나 빨리 쓰는지입니다. 오류율을 예산 비율로 나눈 값입니다. 99.9% SLO에서 오류율 0.1%가 이어지면 소진율 1이고, 30일 끝에 예산이 꼭 0이 됩니다. 오류율 100%는 소진율 1,000이고 43분 만에 예산을 다 씁니다. 1시간 창에 소진율 14.4를 걸면 30일 예산의 2%를 쓴 뒤에 울립니다. 14.4에 1시간을 곱해 30일인 720시간으로 나눈 값이 2%입니다.",
          "30분 동안 요청 20%가 실패하자 1시간 소진율 알림은 4분 15초 만에 울렸고, 그때까지 쓴 예산은 1.97%였습니다. Workbook의 탐지 시간 식으로 계산하면 4.32분입니다. 24시간 0.09%와 3분 5%에는 한 번도 울리지 않았습니다.",
        ],
        note: {
          kind: "limit",
          text: "장애가 끝난 뒤에도 55분 45초 동안 울렸습니다. 1시간 창이 장애 구간을 품는 동안은 꺼지지 않습니다. 느린 소진도 놓칩니다. 8시간 동안 요청 0.8%가 실패해 예산 9.03%를 썼지만, 소진율 8은 14.4에 못 미쳐 한 번도 울리지 않았습니다. Workbook도 소진율 35는 울리지 않지만 20.5시간 만에 30일 예산을 다 쓴다고 적습니다. 느린 소진은 어떻게 잡을까요? 창과 소진율을 여러 쌍 두는 것이 **다중 소진율**입니다.",
        },
      },
      {
        keyword: "다중 소진율",
        title: "긴 창으로 느린 누수 잡기",
        scene: "leak",
        body: [
          "**다중 소진율**은 빠른 소진과 느린 소진에 서로 다른 창과 소진율을 겁니다. Workbook은 1시간에 예산 2%(소진율 14.4)와 6시간에 5%(소진율 6)를 페이지로, 3일에 10%(소진율 1)를 티켓으로 시작하라고 권합니다. 여러 조건이 한꺼번에 참이면 알림이 겹치므로 억제가 필요하다고 덧붙입니다.",
          "8시간 동안 요청 0.8%가 실패한 누수에서 1시간 창은 끝내 울리지 않았습니다. 6시간 창은 누수가 시작되고 4시간 24분 45초 뒤에 울렸고, 그때까지 쓴 예산은 4.96%였습니다.",
        ],
        note: {
          kind: "cost",
          text: "긴 창은 늦게 꺼집니다. 이 실행에서 1시간 또는 6시간 규칙은 누수가 끝난 뒤 1시간 37분 45초, 30분 장애가 끝난 뒤에는 5시간 49분 30초 동안 더 울렸습니다. Workbook도 3일 창 때문에 재설정 시간이 더 길어진다고 적습니다. 오류가 멈춘 것을 어떻게 빨리 알아챌까요? 긴 창마다 짧은 창을 하나씩 붙이는 것이 **다중 창**입니다.",
        },
      },
      {
        keyword: "다중 창",
        title: "짧은 창을 더해 빨리 멈추기",
        scene: "multiwindow",
        body: [
          "**다중 창**은 긴 창과 짧은 창이 모두 소진율을 넘을 때만 알립니다. Workbook은 짧은 창을 긴 창의 1/12로 두라고 하고, 1시간 창에는 5분 창을 붙입니다. 이 쌍은 오류가 멈추고 5분 뒤 짧은 창의 평균이 임계값 아래로 내려가 알림이 멈춘다고 적습니다. 이 항목의 규칙 파일은 1시간과 5분, 6시간과 30분 두 쌍으로 페이지를 겁니다.",
          "30분 장애에서 1시간과 5분 쌍만 보면 알림은 장애가 끝나고 4분 30초 뒤에 멈췄습니다. 두 쌍을 모두 쓴 규칙은 29분 뒤에 멈췄습니다. 장애가 예산 13.86%를 써서 6시간 쌍도 넘었고, 30분 창이 장애 구간을 품는 동안 그 쌍이 울렸습니다. 누수에서는 끝나고 9분 뒤에 멈췄습니다. 울리기까지 걸린 시간은 짧은 창이 없을 때와 같았습니다.",
        ],
        note: {
          kind: "cost",
          text: "Workbook은 이 방식의 단점으로 정할 매개변수가 많아 규칙을 관리하기 어렵다는 점을 듭니다. 트래픽이 적으면 실패 한 건이 큰 소진율이 됩니다. 시간당 10건을 받는 시스템에서는 실패 한 건이 1시간 오류율 10%, 99.9% SLO에서 소진율 1,000이라 곧바로 페이지가 갑니다. Workbook은 인공 트래픽으로 신호를 보태는 방법을 듭니다. 네 방식은 결국 어디서 달랐을까요?",
        },
      },
      {
        keyword: "정밀도와 재현율",
        title: "네 방식을 네 기준으로 견주기",
        scene: "matrix",
        body: [
          "Workbook은 알림 방식을 네 기준으로 봅니다. 정밀도는 울린 알림 가운데 중요한 사건의 비율, 재현율은 중요한 사건 가운데 알린 비율입니다. 탐지 시간은 알리기까지 걸린 시간, 재설정 시간은 문제가 끝난 뒤에도 알림이 울리는 시간입니다. 앞의 둘이 **정밀도와 재현율**입니다.",
          "이 실행에서 오류율 임계값은 네 사례 모두에 울려 재현율은 높았지만, SLO를 지킨 24시간에 139번 켜져 정밀도가 낮았습니다. 1시간 소진율은 누수를 놓쳤습니다. 긴 창만 쓴 다중 소진율은 누수를 잡았지만 30분 장애 뒤 5시간 넘게 꺼지지 않았습니다. 다중 창 규칙은 예산을 크게 쓴 두 사례에만 울렸고, 끝나고 29분과 9분 뒤에 멈췄습니다. Workbook은 다중 창, 다중 소진율 알림이 SLO를 지키는 데 가장 알맞다고 결론짓습니다. SLO를 무엇으로 잴지는 [SLI와 SLO](sli-slo)에, 사용자가 겪는 오류에 알리는 원칙은 [증상 기반 알림](symptom-based-alerting)에 있습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Error budget",
        gloss:
          "The amount of failure an SLO allows: with a 99.9% SLO, 0.1% of requests over the period.",
        slug: "error-budget",
      },
      {
        term: "Error rate threshold",
        gloss:
          "Alert as soon as the error rate over a short recent window reaches the rate the SLO allows.",
      },
      {
        term: "Burn rate",
        gloss:
          "How fast, relative to the SLO, the service consumes the error budget. At 1 the budget is exactly 0 at the end of the period.",
      },
      {
        term: "Multiple burn rates",
        gloss:
          "A short window with a high burn rate for fast burns, a long window with a lower one for slow burns.",
      },
      {
        term: "Multiwindow",
        gloss:
          "Alert only when a long window and a short window 1/12 its length both exceed the burn rate, so the alert stops soon after the errors do.",
      },
      {
        term: "Precision and recall",
        gloss:
          "Precision is the share of detected events that were significant; recall is the share of significant events detected.",
      },
    ],
    chapters: [
      {
        keyword: "Error rate threshold",
        title: "Alert when the error rate exceeds the SLO",
        scene: "threshold",
        body: [
          "With an SLO of 99.9% over 30 days, up to 0.1% of requests may fail. That allowance is the **error budget**. The simplest alert fires when the recent error rate reaches that rate: an **error rate threshold**. The first approach in the Google SRE Workbook alerts if the error rate over the previous 10 minutes is at least 0.1%, and notes it detects a total outage in 0.6 seconds.",
          "This scene is a local run made on one machine. Successes and failures of 100 requests a second were generated with set probabilities, backfilled into Prometheus 3.8.0, and every alert expression was evaluated every 15 s. With 0.09% of requests failing for 24 hours, the 24-hour error ratio was 0.0915%, within the SLO. Yet the 10-minute threshold alert turned on and off 139 times and fired for 5 h 33 min 15 s in all. A spike of 5% errors for 3 minutes kept it firing for 12 min 30 s. That spike spent 0.35% of the 30-day budget.",
        ],
        note: {
          kind: "limit",
          text: "The Workbook says this approach has low precision: you could receive up to 144 alerts a day, not act on any, and still meet the SLO. What matters is not whether there are errors but how fast the budget goes. What if the alert watched that speed? That speed is the **burn rate**.",
        },
      },
      {
        keyword: "Burn rate",
        title: "Alert on how fast the budget goes",
        scene: "single",
        body: [
          "**Burn rate** is how fast, relative to the SLO, the service consumes the error budget: the error ratio divided by the budget ratio. With a 99.9% SLO, a constant 0.1% error rate is a burn rate of 1 and leaves exactly 0 budget at the end of 30 days. A 100% error rate is a burn rate of 1,000 and spends the budget in 43 minutes. A burn rate of 14.4 over a 1-hour window fires after 2% of the 30-day budget is spent: 14.4 times 1 hour over the 720 hours of 30 days is 2%.",
          "With 20% of requests failing for 30 minutes, the 1-hour burn rate alert fired after 4 min 15 s, with 1.97% of the budget spent. The Workbook's detection time formula gives 4.32 minutes. It never fired for the 24 hours at 0.09% or the 3 minutes at 5%.",
        ],
        note: {
          kind: "limit",
          text: "It kept firing for 55 min 45 s after the outage ended: while the 1-hour window holds the outage, the alert stays on. It also misses slow burns. With 0.8% of requests failing for 8 hours, 9.03% of the budget went, but a burn rate of 8 never reached 14.4 and the alert never fired. The Workbook likewise notes that a 35x burn rate never alerts but consumes the whole 30-day budget in 20.5 hours. How do you catch the slow burns? Pairing several windows with several burn rates gives **multiple burn rates**.",
        },
      },
      {
        keyword: "Multiple burn rates",
        title: "Catch the slow leak with a long window",
        scene: "leak",
        body: [
          "**Multiple burn rates** put different windows and burn rates on fast and slow burns. The Workbook recommends 2% of the budget in one hour (burn rate 14.4) and 5% in six hours (burn rate 6) as starting numbers for paging, and 10% in three days (burn rate 1) for tickets. It adds that when several conditions are true at once you need alert suppression.",
          "In the leak of 0.8% for 8 hours, the 1-hour window never fired. The 6-hour window fired 4 h 24 min 45 s after the leak began, with 4.96% of the budget spent.",
        ],
        note: {
          kind: "cost",
          text: "Long windows stop late. In this run, the 1-hour-or-6-hour rule kept firing for 1 h 37 min 45 s after the leak ended, and for 5 h 49 min 30 s after the 30-minute outage. The Workbook notes the even longer reset time that the three-day window brings. How can the alert notice quickly that the errors stopped? Adding a short window to every long one is the **multiwindow** approach.",
        },
      },
      {
        keyword: "Multiwindow",
        title: "Stop quickly with short windows",
        scene: "multiwindow",
        body: [
          "A **multiwindow** alert fires only when both the long window and a short window exceed the burn rate. The Workbook suggests making the short window 1/12 of the long one, 5 minutes for a 1-hour window. For that pair, it notes, the short window's average drops below the threshold 5 minutes after the errors stop, and the alert stops with it. This entry's rule file pages on two pairs: 1 hour with 5 minutes, and 6 hours with 30 minutes.",
          "In the 30-minute outage, the 1-hour and 5-minute pair alone stopped 4 min 30 s after the outage ended. The rule with both pairs stopped after 29 min: the outage spent 13.86% of the budget, so the 6-hour pair was over too, and it fired while the 30-minute window held the outage. After the leak it stopped in 9 min. Detection took as long as without the short windows.",
        ],
        note: {
          kind: "cost",
          text: "The Workbook names the cost: lots of parameters to specify, which can make alerting rules hard to manage. With little traffic one failure is a large burn rate: if a system gets 10 requests an hour, a single failed request is an hourly error rate of 10%, a 1,000x burn rate for a 99.9% SLO, and pages at once. The Workbook suggests generating artificial traffic to add signal. Where, in the end, did the four approaches differ?",
        },
      },
      {
        keyword: "Precision and recall",
        title: "Compare the approaches on four attributes",
        scene: "matrix",
        body: [
          "The Workbook judges alerting approaches on four attributes. Precision is the proportion of events detected that were significant; recall is the proportion of significant events detected. Detection time is how long it takes to notify, and reset time is how long alerts fire after an issue is resolved. The first two are **precision and recall**.",
          "In this run the error rate threshold fired for all four cases, so its recall was high, but it fired 139 times in 24 hours that met the SLO, so its precision was low. The 1-hour burn rate missed the leak. Multiple burn rates without short windows caught the leak but stayed on for over five hours after the 30-minute outage. The multiwindow rule fired only for the two cases that spent much of the budget, and stopped 29 min and 9 min after they ended. The Workbook concludes that multiwindow, multi-burn-rate alerting is the most appropriate approach to defending an SLO. What to measure for the SLO is in [SLI and SLO](sli-slo); the principle of alerting on errors users see is in [symptom-based alerting](symptom-based-alerting).",
        ],
      },
    ],
  },
};
