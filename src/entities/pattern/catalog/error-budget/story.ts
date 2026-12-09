import type { SceneId } from "@/entities/pattern/catalog/error-budget/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/error-budget.tsv (guide.ts와 같은 주장만 씁니다)
// 2장부터 4장의 수치는 research/verify/error-budget에서 한 머신으로 기록한 로컬 실행입니다
// (14코어 호스트의 colima VM 4 vCPU, Prometheus 3.8.0, client_golang v1.25.0).
// 4장의 변경 요청 시각은 기록한 실패 누적에 정책을 적용한 모델입니다(simulation.ts RELEASES).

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
        gloss:
          "SLO가 허용하는 실패량입니다. 100%에서 SLO를 뺀 비율에 기간의 요청 수나 시간을 곱합니다.",
      },
      {
        term: "SLO",
        gloss: "SLI로 잰 서비스 수준의 목표 값입니다. 오류 예산은 이 목표에서 나옵니다.",
        slug: "sli-slo",
      },
      {
        term: "예산 소진",
        gloss:
          "장애마다 실패한 요청이 예산을 얼마나 썼는지입니다. 예산보다 많이 쓰면 SLO를 놓친 것입니다.",
      },
      {
        term: "창 기준 예산",
        gloss:
          "기간을 짧은 시간 창으로 나눠 나쁜 창의 수로 세는 예산입니다. 요청이 적은 창과 많은 창의 무게가 같습니다.",
      },
      {
        term: "오류 예산 정책",
        gloss:
          "예산이 바닥났을 때 할 일을 미리 정한 문서입니다. 변경을 멈추고, 큰 장애에는 포스트모템을 씁니다.",
      },
    ],
    chapters: [
      {
        keyword: "오류 예산",
        title: "100% 대신 허용할 실패량 정하기",
        scene: "budget",
        body: [
          "Google SRE 책은 100%가 거의 언제나 맞지 않는 신뢰성 목표라고 합니다. 달성할 수 없고, 대개 사용자가 원하거나 알아챌 수준을 넘습니다. SRE Workbook은 **SLO**를 목표 비율로 두고, 100%에서 SLO를 뺀 만큼을 **오류 예산**이라고 정의합니다. 99.9% SLO를 둔 서비스가 4주 동안 요청 300만 건을 받으면 실패 3,000건이 예산입니다.",
          "시간으로 세도 같은 계산입니다. Google SRE 책은 99.99% 목표라면 1년에 52.56분까지 내려가도 목표를 지킨다고 적습니다. 30일 창이면 99%는 432분, 99.9%는 43.2분, 99.99%는 4.32분입니다. 이 항목의 로컬 실행은 SLO 창을 300초 실행 하나로 줄이고 99% SLO를 뒀습니다. 요청 28,001건의 1%, 280건이 예산입니다.",
        ],
        note: {
          kind: "limit",
          text: "예산을 정했지만 아직 쓰는 쪽을 세지 않았습니다. 장애마다 실패한 요청이 예산에서 빠져나갑니다. 장애 하나가 예산을 얼마나 쓸까요? 이것을 세는 것이 **예산 소진**입니다.",
        },
      },
      {
        keyword: "예산 소진",
        title: "장애마다 쓴 예산 세기",
        scene: "spend",
        body: [
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. Go 서비스에 초당 40건을 보내다 100초부터 100초 동안 초당 200건으로 늘렸고, Prometheus 3.8.0이 1초마다 수집했습니다. 장애는 셋입니다. 40초에 1초 동안 모든 요청이 500으로 끝났고, 140초에 같은 1초 장애가 났고, 160초부터 20초 동안 50건에 1건이 500으로 끝났습니다.",
          "한산할 때의 1초 장애는 40건으로 예산의 14%를 썼습니다. 붐빌 때의 같은 1초는 201건으로 72%를 썼습니다. 20초 동안의 2% 실패는 80건으로 29%였습니다. 실패 누적은 170초에 예산 280건(실행 전체 요청의 1%)을 넘었고, 실행이 끝날 때 321건으로 예산의 115%였습니다. Google Cloud Monitoring 문서도 예산을 (1 - SLO 목표) × 준수 기간의 대상 이벤트 수로 정의하고, 이보다 많이 실패하면 그 기간의 SLO를 놓친 것이라고 적습니다.",
        ],
        note: {
          kind: "limit",
          text: "여기서는 예산을 요청 수로 셌습니다. 가용성을 시간으로 세는 방법도 있습니다. 같은 장애를 시간 창으로 세면 어떻게 될까요? 이것이 **창 기준 예산**입니다.",
        },
      },
      {
        keyword: "창 기준 예산",
        title: "요청으로 셀지 시간 창으로 셀지 고르기",
        scene: "count",
        body: [
          "Google SRE 책은 가용성을 전통적으로 가동 시간의 비율로 계산한다고 적습니다. 전 세계에 분산된 서비스는 늘 일부라도 동작하므로 Google은 요청 성공률로 가용성을 정의합니다. 하루 250만 건을 받는 서비스가 99.99%를 목표로 하면 하루 250건까지 실패해도 됩니다. Google Cloud Monitoring은 둘을 요청 기반 SLO와 창 기반 SLO로 나눕니다. 창 기반 SLO는 기준을 만족한 측정 구간의 비율로 판정합니다. 문서는 요청이 적은 구간도 많은 구간만큼 SLO에 영향을 주고, 모든 요청이 실패한 구간과 허용보다 하나 더 실패한 구간의 무게가 같다고 적습니다.",
          "같은 실행을 1초 창으로 다시 셌습니다. 창 안의 실패가 1%를 넘으면 나쁜 창이고, **창 기준 예산**은 창 300개의 1%인 3개입니다. 한산할 때와 붐빌 때의 1초 장애는 각각 나쁜 창 1개로, 둘 다 예산의 33%를 썼습니다. 20초 동안의 2% 실패는 나쁜 창 20개로 예산의 667%였습니다. 요청으로 세면 붐빌 때의 장애가 가장 컸고, 창으로 세면 부분 장애가 가장 컸습니다. 창 기준 예산은 162초에, 요청 기준 예산은 170초에 바닥났습니다.",
        ],
        note: {
          kind: "limit",
          text: "어느 쪽으로 세든, 예산이 바닥났다는 숫자만으로는 아무것도 바뀌지 않습니다. 바닥나면 무엇을 할지 미리 정해 둔 문서가 **오류 예산 정책**입니다.",
        },
      },
      {
        keyword: "오류 예산 정책",
        title: "예산이 바닥나면 배포 멈추기",
        scene: "policy",
        body: [
          "Google SRE 책은 측정한 가동률이 SLO 위에 있는 동안 새 릴리스를 내보내고, 예산을 다 쓰면 릴리스를 잠시 멈추고 신뢰성에 투자한다고 설명합니다. 예산은 제품 개발 팀과 SRE에게 혁신과 신뢰성 사이의 균형을 찾을 공통 인센티브를 줍니다. SRE Workbook의 예시 **오류 예산 정책**은 직전 4주 창에서 예산을 넘기면 P0 문제와 보안 수정 말고는 모든 변경과 릴리스를 서비스가 SLO 안으로 돌아올 때까지 멈춥니다. 한 장애가 4주 예산의 20%를 넘게 쓰면 [포스트모템](blameless-postmortem)을 쓰고, 근본 원인을 다룰 P0 action item을 하나 이상 넣습니다. 정책은 SLO를 놓친 팀을 처벌하려는 것이 아니라고 적습니다.",
          "장면은 이 정책을 기록한 실패 누적에 적용한 모델입니다. 실행 중 정한 시각마다 변경을 요청하고, 그 시각까지 쓴 예산으로 판정했습니다. 기능 배포는 150초까지 넷 모두 나갔고, 170초에 예산이 바닥난 뒤에는 세 건이 보류됐습니다. 255초의 P0 수정은 나갔습니다. 붐빌 때의 장애(72%)와 부분 장애(29%)는 20%를 넘어 포스트모템 대상이고, 한산할 때의 장애(14%)는 아닙니다. 예산이 남은 동안의 배포는 [지속적 전달](continuous-delivery)과 [카나리 배포](canary-release)로 내보내고, 예산을 빠르게 쓰는 변경은 [롤백](rollback)으로 되돌립니다. 예산이 바닥나기 전에 소진 속도로 사람을 부르는 방법은 [소진율 알림](burn-rate-alert)입니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Error budget",
        gloss:
          "The failures an SLO allows: 100% minus the SLO, times the period's requests or time.",
      },
      {
        term: "SLO",
        gloss:
          "A target value for a service level measured by an SLI. The error budget comes from it.",
        slug: "sli-slo",
      },
      {
        term: "Budget consumption",
        gloss:
          "How much of the budget each incident's failed requests used. Using more than the budget means the SLO was missed.",
      },
      {
        term: "Windows-based budget",
        gloss:
          "A budget counted in bad windows of time. A window with few requests weighs as much as a busy one.",
      },
      {
        term: "Error budget policy",
        gloss:
          "A written agreement on what to do when the budget runs out: halt changes, and write postmortems for large incidents.",
      },
    ],
    chapters: [
      {
        keyword: "Error budget",
        title: "Allow some failure instead of 100%",
        scene: "budget",
        body: [
          "The Google SRE book says 100% is probably never the right reliability target: it is impossible to achieve, and usually more than users want or notice. The SRE Workbook treats the **SLO** as a target percentage and defines the **error budget** as 100% minus the SLO. With a 99.9% SLO, a service that receives 3 million requests over four weeks has a budget of 3,000 errors.",
          "Counting time works the same way. The Google SRE book says that with a 99.99% target a system can be down for up to 52.56 minutes in a year and still meet it. Over a 30-day window, 99% allows 432 minutes, 99.9% allows 43.2 and 99.99% allows 4.32. This entry's local run shrinks the SLO window to one run of 300 s with a 99% SLO: 1% of its 28,001 requests, 280, is the budget.",
        ],
        note: {
          kind: "limit",
          text: "The budget is set, but nothing has been counted against it yet. Each incident's failed requests come out of it. How much does one incident use? Counting that is **budget consumption**.",
        },
      },
      {
        keyword: "Budget consumption",
        title: "Count what each incident spends",
        scene: "spend",
        body: [
          "This scene is a local run recorded on one machine. A Go service got 40 requests a second, 200 a second from 100 s for 100 s, and Prometheus 3.8.0 scraped it every second. There were three incidents: at 40 s every request failed with a 500 for 1 s, at 140 s the same 1 s outage happened again, and from 160 s for 20 s 1 request in 50 failed with a 500.",
          "The 1 s outage while traffic was quiet cost 40 requests, 14% of the budget. The same 1 s while traffic was busy cost 201, 72%. The 2% failure for 20 s cost 80, 29%. Bad requests so far passed the 280 budget (1% of the whole run's requests) at 170 s and ended at 321, 115% of the budget. The Google Cloud Monitoring docs likewise define the budget as (1 - SLO goal) × eligible events in the compliance period, and say that serving more errors than that means the service was out of SLO for the period.",
        ],
        note: {
          kind: "limit",
          text: "Here the budget was counted in requests. Availability can also be counted in time. What happens to the same incidents counted in windows of time? That is the **windows-based budget**.",
        },
      },
      {
        keyword: "Windows-based budget",
        title: "Count in requests or in windows of time",
        scene: "count",
        body: [
          "The Google SRE book says availability is traditionally calculated from the proportion of uptime. A globally distributed service is at least partially up at all times, so Google defines availability by the request success rate instead: a service serving 2.5 million requests a day with a 99.99% target can serve up to 250 errors a day. Google Cloud Monitoring splits the two into request-based and windows-based SLOs. A windows-based SLO is judged on the share of measurement intervals that meet a goodness criterion. The docs say intervals with few calls count against the SLO as much as busy ones, and an interval that failed every call counts as much as one with a single error over the limit.",
          "The same run was counted again in 1 s windows. A window is bad when more than 1% of its requests failed, and the **windows-based budget** is 1% of 300 windows: 3. The quiet and the busy 1 s outages were one bad window each, 33% of the budget either way. The 2% failure for 20 s was 20 bad windows, 667% of the budget. Counted in requests, the busy outage was the largest; counted in windows, the partial incident was. The windows-based budget ran out at 162 s, the request-based one at 170 s.",
        ],
        note: {
          kind: "limit",
          text: "Either way, a spent budget is only a number until someone acts on it. The document that says in advance what happens then is the **error budget policy**.",
        },
      },
      {
        keyword: "Error budget policy",
        title: "Halt releases when the budget is spent",
        scene: "policy",
        body: [
          "The Google SRE book describes pushing new releases as long as the measured uptime is above the SLO, and temporarily halting them to invest in reliability once the budget is spent. The budget gives product development and SRE a common incentive to balance innovation and reliability. The SRE Workbook's example **error budget policy** halts all changes and releases other than P0 issues or security fixes when the service has exceeded its error budget for the preceding four-week window, until it is back within its SLO. If a single incident consumes more than 20% of the budget over four weeks, the team must conduct a [postmortem](blameless-postmortem) with at least one P0 action item to address the root cause. The policy says it is not intended as a punishment for missing SLOs.",
          "The scene applies this policy to the recorded bad requests, as a model. Changes are requested at set seconds during the run and decided on the budget used by then. All four feature releases up to 150 s shipped; after the budget ran out at 170 s, three were held. The P0 fix at 255 s shipped. The busy outage (72%) and the partial incident (29%) took more than 20% and need postmortems; the quiet outage (14%) does not. While budget remains, changes ship through [continuous delivery](continuous-delivery) and [canary releases](canary-release); a change that burns budget fast is undone with a [rollback](rollback). Paging on how fast the budget is being spent, before it runs out, is the job of [burn rate alerts](burn-rate-alert).",
        ],
      },
    ],
  },
};
