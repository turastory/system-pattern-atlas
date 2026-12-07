import {
  INCIDENT,
  WEEKS,
  type VariantId,
} from "@/entities/pattern/catalog/blameless-postmortem/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/blameless-postmortem.tsv (guide.ts와 같은 주장만 씁니다)
// 기록한 실행: research/verify/blameless-postmortem/ (site/evidence/verify/blameless-postmortem/)
// 주 단위 후속 조치의 숫자는 simulation.ts의 가정으로 돌린 모델 결과입니다.

/** The recorded incident, or the follow-up model of one write-up. */
export type PostmortemScene =
  { readonly kind: "incident" } | { readonly kind: "followup"; readonly variant: VariantId };

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: PostmortemScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

/** Animation time per recorded second, and per model week. */
export const MS_PER_S = 35;
export const MS_PER_WEEK = 700;

/** How long a scene plays before its last frame holds. */
export function sceneRunMs(scene: PostmortemScene): number {
  return scene.kind === "incident" ? INCIDENT.seconds * MS_PER_S : WEEKS * MS_PER_WEEK;
}

export const SCENES = {
  none: { kind: "followup", variant: "none" },
  incident: { kind: "incident" },
  blame: { kind: "followup", variant: "blame" },
  untracked: { kind: "followup", variant: "untracked" },
  tracked: { kind: "followup", variant: "tracked" },
} as const satisfies Record<string, PostmortemScene>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "회고",
        gloss:
          "장애와 그 영향, 완화하려고 한 일, 원인, 재발을 막을 후속 조치를 적은 기록입니다. 영어로 postmortem이라고 합니다.",
      },
      {
        term: "첫 번째 이야기",
        gloss: "사람의 실수를 장애의 원인으로 보고, 그 사람이 했어야 할 일을 말하는 설명입니다.",
      },
      {
        term: "기여 요인",
        gloss: "장애가 일어나고 커지는 데 함께 작용한 시스템과 과정의 조건입니다.",
      },
      {
        term: "두 번째 이야기",
        gloss:
          "사람의 실수를 조직 깊은 곳에 있는 취약점의 결과로 보고, 그 행동이 그때 왜 말이 됐는지 묻는 설명입니다.",
      },
      {
        term: "액션 아이템",
        gloss:
          "회고에서 나온 후속 작업입니다. 담당자, 우선순위, 추적 버그, 확인할 수 있는 끝 상태를 둡니다.",
      },
    ],
    chapters: [
      {
        keyword: "회고",
        title: "고치고 넘어가기",
        scene: SCENES.none,
        body: [
          "장애가 나면 고치고, 서비스가 돌아오면 일상으로 돌아갑니다. Google SRE 책은 장애에서 배우는 정해진 절차가 없으면 같은 장애가 끝없이 되풀이될 수 있다고 적습니다.",
          "이 장면의 0주차 장애는 다음 장에서 기록한 실제 실행입니다. 설정 배포 하나로 주문 요청 5,516건이 실패했습니다. 이 시뮬레이션은 6주차에 다른 사람이 같은 설정을 배포한다고 가정합니다. 바뀐 것이 없으니 같은 장애가 같은 크기로 다시 납니다.",
          "Google SRE 책에서 **회고**(postmortem)는 장애와 그 영향, 완화하거나 해결하려고 한 일, 원인, 재발을 막을 후속 조치를 적은 기록입니다. 사용자에게 보인 장애, 데이터 손실, 롤백 같은 당번 개입, 모니터링 실패를 흔한 작성 기준으로 꼽고, 기준은 장애 전에 정해 두라고 합니다.",
        ],
        note: {
          kind: "limit",
          text: "기록이 없으면 무엇이 얼마나 나빴는지도 남지 않습니다. 그렇다면 먼저 장애를 숫자와 시간으로 적어 보면 어떨까요?",
        },
      },
      {
        keyword: "회고",
        title: "로그로 타임라인과 영향 적기",
        scene: SCENES.incident,
        body: [
          "이 장면은 로컬 실험실에서 기록한 장애입니다. nginx 뒤 Go 서비스 두 대에 초당 100건을 보내고, 30초에 운영자가 pricing_v2를 켜는 설정을 두 대에 같은 초에 push했습니다. 그 코드 경로는 주문 요청의 60%를 500으로 끝냅니다. 당번은 알림이 울리고 30초 뒤에 설정을 되돌렸습니다. 이 30초는 사람을 대신한 가정입니다.",
          "타임라인과 영향은 운영자 기록, 알림 상태 변화, nginx 접근 로그에서 스크립트로 뽑았습니다. 이 기록에서 17,000건 중 5,516건이 실패했고, 실패는 93초 이어졌습니다. ErrorRatioHigh(for: 1m)는 첫 실패 63초 뒤에 울렸습니다.",
          "Google SRE 워크북은 영향을 숫자로 적고 원본 데이터에 연결한 회고를 좋은 예로 듭니다. 그 회고는 장애가 끝나고 일주일이 안 돼 공유됐고, 워크북은 빨리 쓴 회고일수록 정확하다고 적습니다. 장애 중에는 [원인보다 완화 먼저](mitigate-first)이고, 원인 분석은 완화한 뒤에 합니다. 이 장애도 [롤백](rollback)으로 먼저 멈췄습니다.",
        ],
        note: {
          kind: "limit",
          text: "숫자는 무엇이 일어났는지 말하지만 왜 그랬는지는 말하지 않습니다. 원인 칸에 가장 쉽게 적히는 것은 마지막에 손댄 사람입니다. 그렇게 적으면 무엇이 남을까요?",
        },
      },
      {
        keyword: "첫 번째 이야기",
        title: "설정을 넣은 사람을 원인으로 적기",
        scene: SCENES.blame,
        body: [
          '같은 장애를 "운영자 실수: 확인 없이 pricing_v2를 push함"으로 적은 회고입니다. 액션 아이템은 운영자 재교육과 알림 개선 두 개이고, 둘 다 P2이며 담당자와 추적 버그가 없습니다. 이 기록에서 회고 점검 함수(lintPostmortem)는 11가지 문제를 찾았습니다.',
          "Etsy의 John Allspaw는 Behind Human Error를 인용해 이런 설명을 **첫 번째 이야기**라고 부릅니다. 사람의 실수를 원인으로 보고, 그 사람이 했어야 할 일을 말합니다. 혼날 것이라 생각하는 엔지니어는 장애를 이해하는 데 필요한 자세한 내용을 말하지 않게 되고, 그러면 장애는 거의 반드시 되풀이된다고 적습니다.",
          'Google SRE 워크북의 나쁜 회고 예도 한 사람을 원인으로 적고 "사람이 위험한 명령을 실행하지 않게 교육"을 액션 아이템으로 둡니다. 워크북은 사람의 행동을 바꾸려는 것이 자동화된 시스템과 절차를 바꾸는 것보다 믿기 어렵다고 적습니다. 이 시뮬레이션에서 두 항목은 2주차와 6주차에 닫히지만, 6주차에 다른 사람이 같은 설정을 넣자 같은 장애가 납니다.',
        ],
        note: {
          kind: "limit",
          text: "사람을 바꾸는 항목은 다음 사람을 막지 못합니다. 그렇다면 그 행동이 그때 왜 말이 됐는지, 시스템의 어떤 조건이 함께 작용했는지 적으면 어떨까요?",
        },
      },
      {
        keyword: "기여 요인",
        title: "시스템의 기여 요인 찾기",
        scene: SCENES.untracked,
        body: [
          "Google SRE 책은 비난 없는 회고가 어떤 사람이나 팀도 탓하지 않고 장애의 **기여 요인**을 찾는 데 집중해야 한다고 적습니다. 관련된 모두가 좋은 뜻으로, 가진 정보로 옳은 일을 했다고 가정합니다. Allspaw는 실수를 조직 깊은 곳의 취약점이 낳은 결과로 보는 설명을 **두 번째 이야기**라고 부릅니다.",
          "같은 장애에서 찾은 기여 요인은 넷입니다. 설정이 두 대에 한꺼번에 들어갔고, pricing_v2 경로를 시험한 테스트가 없었고, 알림은 첫 실패 63초 뒤에 울렸고, 되돌리기는 인스턴스마다 손으로 보낸 요청이었습니다. 요인마다 액션 아이템을 하나씩 둡니다. 통합 테스트(prevent), 한 대 먼저 배포하는 [카나리 배포](canary-release)(mitigate), 빠른 호출 알림(detect), 롤백 명령 한 줄(mitigate)입니다. 이 회고에서 점검 함수가 찾은 문제는 0개입니다.",
          "이 장면은 같은 네 항목을 담당자와 우선순위 없이 남는 시간에 처리한 경우입니다. 이 시뮬레이션에서는 일주일에 0.25인주를 쓰고 작은 일부터 집어 듭니다. 롤백 명령은 2주차, 빠른 알림은 6주차에 닫히고, 통합 테스트는 8주차까지 열려 있습니다. 6주차 장애는 작아지지만(약 1,190건 실패) 다시 납니다.",
        ],
        note: {
          kind: "limit",
          text: "옳은 항목을 적어도 닫히지 않으면 장애는 다시 납니다. 그렇다면 항목마다 담당자와 우선순위를 두고 끝까지 추적하면 어떨까요?",
        },
      },
      {
        keyword: "액션 아이템",
        title: "액션 아이템을 끝까지 추적하기",
        scene: SCENES.tracked,
        body: [
          "Google SRE 워크북은 좋은 **액션 아이템**에 담당자와 추적 번호, 우선순위, 확인할 수 있는 끝 상태가 있다고 적습니다. Ben Treynor Sloss는 후속 조치가 없는 회고는 사용자에게 회고가 없는 것과 같다며, 사용자에게 영향을 준 장애의 회고에는 P0나 P1 버그가 적어도 하나 있어야 한다고 말합니다.",
          "이 장면은 같은 네 항목을 우선순위대로 일주일에 1인주씩 처리한 경우입니다. 이 시뮬레이션에서 P0 통합 테스트가 2주차에 닫히고, 6주차의 같은 배포는 그 테스트에서 멈춥니다. Go 예제의 추적기는 담당자, 우선순위, 버그가 없는 항목을 받지 않고, 기한이 지난 항목을 우선순위 순으로 보여 줍니다.",
          "Google은 회고를 저장소에 모으고 액션 아이템을 중앙 버그 시스템에 버그로 올려 닫힘을 지켜봅니다. 한 해 두 번 FixIt 주간을 열어 회고 액션 아이템을 가장 많이 닫은 사람에게 작은 상을 줍니다. 회고는 검토 없이 끝내지 않습니다. 지난 회고는 Wheel of Misfortune 훈련의 각본으로도 씁니다. 훈련으로 빈틈을 찾는 방법은 [게임 데이](game-day)에 있습니다.",
        ],
        note: {
          kind: "cost",
          text: "회고에는 시간과 노력이 듭니다. Google SRE 책은 그래서 회고를 쓸 장애를 기준으로 고르고, 워크북은 바쁜 팀일수록 회고의 질이 떨어진다며 회고 작업에 우선순위와 시간을 주라고 합니다. 쓰는 것만 칭찬하고 닫는 것을 칭찬하지 않으면 닫히지 않는 회고가 쌓입니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Postmortem",
        gloss:
          "A written record of an incident, its impact, the actions taken to mitigate or resolve it, the root causes, and the follow-up actions to prevent it from recurring.",
      },
      {
        term: "First story",
        gloss:
          "An account that sees human error as the cause of the failure and says what people should have done.",
      },
      {
        term: "Contributing causes",
        gloss:
          "The conditions in the system and the process that together let the incident happen and grow.",
      },
      {
        term: "Second story",
        gloss:
          "An account that sees human error as the effect of systemic vulnerabilities deeper in the organization and asks why the action made sense at the time.",
      },
      {
        term: "Action item",
        gloss:
          "Follow-up work from a postmortem, with an owner, a priority, a tracking bug and a verifiable end state.",
      },
    ],
    chapters: [
      {
        keyword: "Postmortem",
        title: "Fix it and move on",
        scene: SCENES.none,
        body: [
          "When an incident happens you fix it, and when the service is back you return to normal work. The Google SRE book says that without a formalized process of learning from incidents, they may recur ad infinitum.",
          "The week-0 incident in this scene is the recorded run of the next chapter: one config push made 5,516 order requests fail. This simulation assumes that in week 6 someone else pushes the same config. Nothing has changed, so the same incident happens again at the same size.",
          "In the Google SRE book a **postmortem** is a written record of an incident, its impact, the actions taken to mitigate or resolve it, the root causes, and the follow-up actions to prevent it from recurring. Common triggers include user-visible downtime, data loss of any kind, on-call intervention such as a rollback, and a monitoring failure, and the book says to define them before an incident occurs.",
        ],
        note: {
          kind: "limit",
          text: "Without a record, not even what went wrong and how badly remains. So what if you first wrote the incident down in numbers and times?",
        },
      },
      {
        keyword: "Postmortem",
        title: "Write the timeline and the impact from the logs",
        scene: SCENES.incident,
        body: [
          "This scene is an incident recorded in a local lab: 100 requests a second to two Go service instances behind nginx, and at 30 s an operator pushes a config that turns on pricing_v2 to both instances in the same second. That code path ends 60% of order requests in 500. The on-call engineer rolls the config back 30 s after the alert fires; those 30 s are an assumption standing in for a person.",
          "A script pulled the timeline and the impact from the operator's log, the alert state changes and the nginx access log. In this record 5,516 of 17,000 requests failed, and failures lasted 93 s. ErrorRatioHigh (for: 1m) fired 63 s after the first failed request.",
          "The Google SRE workbook holds up quantified impact linked back to the original data as good practice. Its good example was written and circulated less than a week after the incident was closed, and the workbook says a prompt postmortem tends to be more accurate. During the incident you [mitigate before root cause](mitigate-first) and analyse the cause afterwards. This incident was also stopped first, by a [rollback](rollback).",
        ],
        note: {
          kind: "limit",
          text: "Numbers say what happened, not why. The easiest thing to write under root cause is the last person who touched the system. What does that leave you with?",
        },
      },
      {
        keyword: "First story",
        title: "Name the person who pushed the config as the cause",
        scene: SCENES.blame,
        body: [
          'This postmortem writes the same incident up as "Operator error: the operator pushed pricing_v2 without checking it first." Its two action items, retraining the operator and improving alerting, are both P2 with no owner and no tracking bug. In this record the checking function (lintPostmortem) found 11 problems in it.',
          "Etsy's John Allspaw, quoting Behind Human Error, calls this kind of account the **first story**: human error is seen as the cause of the failure, and it says what people should have done. An engineer who thinks they will be reprimanded is disincentivized to give the details needed to understand the failure, and that lack of understanding all but guarantees it will repeat.",
          'The bad postmortem in the Google SRE workbook also holds one person solely responsible and lists "Train humans not to run unsafe commands" as an action item. The workbook says that trying to change human behavior is less reliable than changing automated systems and processes. In this simulation the two items close in weeks 2 and 6, but in week 6 someone else pushes the same config and the same incident happens.',
        ],
        note: {
          kind: "limit",
          text: "An item that changes a person does not stop the next person. So what if you wrote down why the action made sense at the time, and which conditions in the system contributed?",
        },
      },
      {
        keyword: "Contributing causes",
        title: "Find the contributing causes in the system",
        scene: SCENES.untracked,
        body: [
          "The Google SRE book says a blameless postmortem must focus on identifying the **contributing causes** of the incident without indicting any individual or team. It assumes that everyone involved had good intentions and did the right thing with the information they had. Allspaw calls the account that sees human error as the effect of systemic vulnerabilities deeper inside the organization the **second story**.",
          "The same incident has four contributing causes: the config reached both instances at once, no test exercised the pricing_v2 path, the alert fired 63 s after the first failure, and the rollback was a manual request to each instance. Each gets one action item: an integration test (prevent), pushing to one instance first like a [canary release](canary-release) (mitigate), a fast page (detect), and a one-command rollback (mitigate). The checking function finds 0 problems in this postmortem.",
          "This scene works the same four items in spare time, with no owner and no priority. In this simulation that is 0.25 person-weeks a week, smallest item first. The rollback command closes in week 2 and the fast page in week 6, and the integration test is still open at week 8. The week-6 incident is smaller (about 1,190 failed requests) but it happens again.",
        ],
        note: {
          kind: "limit",
          text: "The right items, left open, let the incident happen again. So what if every item had an owner and a priority and was tracked to the end?",
        },
      },
      {
        keyword: "Action item",
        title: "Track the action items to completion",
        scene: SCENES.tracked,
        body: [
          "The Google SRE workbook says good **action items** have an owner and a tracking number, a priority, and a verifiable end state. Ben Treynor Sloss says that to users a postmortem without subsequent action is indistinguishable from no postmortem, so every postmortem that follows a user-affecting outage must have at least one P0 or P1 bug.",
          "This scene works the same four items by priority at one person-week a week. In this simulation the P0 integration test closes in week 2, and the same push in week 6 stops at that test. The Go example's tracker refuses an item without an owner, a priority and a bug, and lists the overdue ones by priority.",
          "Google stores its postmortems in a repository and files the action items as bugs in a central tracker, so it can monitor their closure. It holds FixIt weeks twice a year, where the people who close the most postmortem action items get small tokens of appreciation. No postmortem is left unreviewed. Past postmortems also become the scripts of Wheel of Misfortune exercises; finding gaps through exercises is the subject of [Game Day](game-day).",
        ],
        note: {
          kind: "cost",
          text: "A postmortem costs time and effort. The Google SRE book chooses which incidents get one by criteria, and the workbook says postmortem quality suffers when a team is overloaded, so give the work priority and time. Reward only writing postmortems and not closing their action items, and unclosed postmortems pile up.",
        },
      },
    ],
  },
};
