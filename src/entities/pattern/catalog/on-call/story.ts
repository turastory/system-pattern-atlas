import type { RunName } from "@/entities/pattern/catalog/on-call/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/on-call.tsv
// 기록한 실행: research/verify/on-call/ (site/evidence/verify/on-call/)
// 장면의 숫자는 simulation.ts의 가정으로 돌린 모델 결과입니다.

/** One fixed month of the on-call model, drawn as a page grid or as shift bars. */
export interface OnCallSceneSpec {
  readonly run: RunName;
  readonly view: "grid" | "shifts";
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: OnCallSceneSpec;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

/** Animation time per model day: the month plays in 6 s. */
export const MS_PER_DAY = 200;

export const SCENES = {
  noisy: { run: "noisy", view: "grid" },
  budget: { run: "noisy", view: "shifts" },
  grouped: { run: "grouped", view: "grid" },
  tuned: { run: "tuned", view: "grid" },
  followTheSun: { run: "followTheSun", view: "grid" },
} as const satisfies Record<string, OnCallSceneSpec>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "온콜 로테이션",
        gloss:
          "정해진 순서로 당번을 넘기는 일정입니다. 당번은 알림을 받으면 정해진 시간 안에 대응을 시작합니다.",
      },
      {
        term: "호출 예산",
        gloss:
          "한 교대에 받아도 되는 호출의 상한입니다. Google SRE 책은 12시간 교대에 장애 2건을 둡니다.",
      },
      {
        term: "알림 묶기",
        gloss:
          "같은 문제에서 나온 여러 알림을 알림 하나로 보내는 일입니다. Alertmanager는 group_by 레이블로 묶습니다.",
      },
      {
        term: "for 절",
        gloss: "조건이 정해진 시간 동안 이어져야 알림을 보내게 하는 Prometheus 규칙 설정입니다.",
      },
      {
        term: "증상 기반 알림",
        gloss: "원인이 아니라 사용자가 겪는 증상에 사람을 부르는 알림입니다.",
        slug: "symptom-based-alerting",
      },
      {
        term: "팔로 더 선",
        gloss:
          "시간대가 다른 사이트가 각자 낮 동안 당번을 맡아, 누구도 밤에 호출받지 않게 하는 로테이션입니다.",
      },
      {
        term: "런북",
        gloss: "자주 나는 장애의 확인과 조치 순서를 미리 적어 둔 문서입니다.",
        slug: "runbook",
      },
    ],
    chapters: [
      {
        keyword: "온콜 로테이션",
        title: "한 사이트에서 한 주씩 당번 맡기",
        scene: SCENES.noisy,
        body: [
          "**온콜 로테이션**은 운영 환경을 몇 분 안에 다룰 수 있는 사람을 늘 한 명 정해 두는 일정입니다. Google SRE 책은 사용자 대면 서비스의 대응 시간으로 5분, 덜 급한 시스템에 30분을 흔한 값으로 듭니다. 1차와 2차 당번을 함께 두는 팀이 많고, PagerDuty는 1차 다음에 바로 이어지는 백업 일정을 늘 두라고 합니다.",
          "이 시뮬레이션은 서울 한 사이트의 8명이 한 주씩 24시간 당번을 맡는 한 달입니다. 서비스 세 개에서 문제 20건이 나고, 문제마다 규칙 두 개가 인스턴스 세 곳에서 울리며, 세 건 중 한 건은 ServiceDown도 울립니다. 저절로 풀리는 짧은 튐 25건은 기준선을 세 번씩 넘나듭니다. 이 수치는 모두 정해 둔 가정입니다.",
          "알림을 그대로 보내면 이 시뮬레이션에서 한 달 호출이 200번이고, 그중 89번이 당번의 밤(22시부터 7시)에 옵니다. 가장 많이 받은 사람은 밤에 35번 깼습니다.",
        ],
        note: {
          kind: "limit",
          text: "호출이 이만큼이면 당번은 대응만 하다 교대를 마칩니다. 그렇다면 한 교대에 몇 번까지가 감당할 만한 양일까요?",
        },
      },
      {
        keyword: "호출 예산",
        title: "교대마다 호출 수 세기",
        scene: SCENES.budget,
        body: [
          "Google SRE 책은 장애 하나에 원인 분석, 복구, [포스트모템](blameless-postmortem)과 버그 수정까지 평균 6시간이 든다고 보고, 12시간 교대에 장애 2건을 상한으로 둡니다. 이것이 **호출 예산**입니다. SRE 시간의 50% 이상은 엔지니어링에 쓰고, 당번은 25%를 넘지 않게 합니다.",
          "Google SRE 워크북도 교대당 장애 2건을 목표로 두고, 호출 부하가 너무 높으면 바로잡는 조치를 하라고 적습니다. 워크북은 알림이 아무리 많아도 문제 하나를 장애 하나로 셉니다.",
          "이 장면은 같은 한 달을 12시간 교대 60개로 나눈 막대입니다. 이 시뮬레이션에서 35개 교대가 예산 2를 넘고, 가장 많은 교대는 17번 호출받습니다. 문제는 20건뿐인데 호출은 200번입니다.",
        ],
        note: {
          kind: "limit",
          text: "Google SRE 책은 장애 하나에 알림을 여러 개 보내는 시끄러운 알림을 고치라고 합니다. 인스턴스마다, 규칙마다 따로 오는 호출을 문제 하나로 모으면 어떨까요?",
        },
      },
      {
        keyword: "알림 묶기",
        title: "같은 문제의 알림을 하나로 묶기",
        scene: SCENES.grouped,
        body: [
          "Alertmanager의 **알림 묶기**는 비슷한 알림 여러 개를 알림 하나로 보냅니다. __group_by__에 적은 레이블 값이 같은 알림이 한 그룹입니다. __inhibit_rules__는 다른 알림이 이미 울리는 동안 정해진 알림을 막습니다. 서비스 전체가 죽었다는 알림이 울리면 그 서비스의 인스턴스 알림은 보내지 않는 식입니다.",
          "Alertmanager v0.35.1에 한 서비스의 알림 11개(ServiceDown 하나, 두 규칙이 인스턴스 다섯 곳에서)를 한 번에 보낸 기록이 있습니다. 묶지 않으면(group_by: ['...']) 알림 11개가, alertname과 service로 묶으면 3개가, ServiceDown 억제를 더하면 1개가 나갔습니다.",
          "이 시뮬레이션에서 같은 설정을 쓰면 한 달 호출이 200번에서 104번으로 줄고, 예산을 넘는 교대는 35개에서 20개가 됩니다.",
        ],
        note: {
          kind: "limit",
          text: "남은 호출 대부분은 저절로 풀리는 짧은 튐입니다. 기준선을 넘나들 때마다 새 알림이 되어 다시 호출합니다. 그렇다면 조건이 잠깐 맞았을 때는 기다렸다가 보내면 어떨까요?",
        },
      },
      {
        keyword: "for 절",
        title: "잠깐 넘은 값은 기다렸다 보내기",
        scene: SCENES.tuned,
        body: [
          "Prometheus 규칙의 **for 절**은 조건이 처음 맞은 뒤 정해진 시간 동안 이어져야 알림을 보냅니다. promtool로 같은 조건을 돌린 기록에서, for가 없는 규칙은 1분짜리 튐(1, 4, 7분)마다 울렸습니다. for: 5m 규칙은 튐에는 조용했고, 12분에 시작한 진짜 문제에는 5분 늦은 17분에 울렸습니다.",
          "PagerDuty는 사람이 조치해야 하는 것만 알림으로 보고, 나머지는 사람을 깨우지 않는 통지로 둡니다. Google SRE 워크북은 모든 알림이 바로 조치할 수 있어야 한다고 적습니다. SLO와 **증상 기반 알림**을 쓰는 팀이라면 호출을 받았다고 기준을 느슨하게 하는 것은 대개 맞는 대응이 아니라고 적습니다.",
          "이 시뮬레이션에서 for: 5m까지 더하면 한 달 호출이 32번이 되고, 예산을 넘는 교대가 없습니다. 그래도 17번은 밤에 오고, 한 사람은 밤에 6번 깹니다.",
        ],
        note: {
          kind: "limit",
          text: "Google SRE 책은 밤 근무가 사람의 건강에 해롭다고 적습니다. 한 사이트가 24시간을 맡는 한 밤 호출은 남습니다. 그렇다면 밤을 다른 사이트의 낮에 맡기면 어떨까요?",
        },
      },
      {
        keyword: "팔로 더 선",
        title: "낮인 사이트로 당번 넘기기",
        scene: SCENES.followTheSun,
        body: [
          "**팔로 더 선** 로테이션은 시간대가 다른 사이트가 각자 낮 12시간을 맡아 밤 근무를 없앱니다. 이 장면에서 서울과 상파울루가 현지 9시부터 21시까지 맡습니다. 이 시뮬레이션에서 같은 호출 32번이 두 사이트로 나뉘고, 밤 호출은 0번입니다.",
          "Alertmanager에서는 각 사이트의 라우트에 __active_time_intervals__와 현지 시간대(location)를 줍니다. Alertmanager v0.35.1 기록에서 첫 라우트에 continue: true가 없으면 시간대 밖인 첫 라우트에서 멈춰, 낮인 사이트에 알림이 하나도 가지 않았습니다.",
          "당번이 알림을 받으면 무엇을 확인하고 무엇을 할지가 문제입니다. PagerDuty는 해결 단계나 **런북** 링크가 없는 알림은 쓸모없다고 적습니다.",
        ],
        note: {
          kind: "cost",
          text: "사람이 더 필요합니다. Google SRE 책은 1차와 2차를 두는 24시간 당번에 한 사이트면 최소 8명, 두 사이트면 사이트마다 6명을 둡니다. 교대가 하루 두 번 생기고, PagerDuty는 당번을 넘길 때마다 다음 당번에게 상황을 짧게 요약해 주라고 합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "On-call rotation",
        gloss:
          "The schedule that passes the pager from person to person. Whoever holds it starts responding to a page within an agreed time.",
      },
      {
        term: "Page budget",
        gloss:
          "The most pages one shift should take. The Google SRE book sets two incidents per 12-hour shift.",
      },
      {
        term: "Alert grouping",
        gloss:
          "Sending several alerts from the same problem as one notification. Alertmanager groups by the labels in group_by.",
      },
      {
        term: "for clause",
        gloss:
          "The Prometheus rule setting that sends an alert only after its condition has held for a set time.",
      },
      {
        term: "Symptom-based alerting",
        gloss: "Alerting that pages a person on what users experience rather than on causes.",
        slug: "symptom-based-alerting",
      },
      {
        term: "Follow the sun",
        gloss:
          "A rotation where sites in different time zones each cover their own daytime, so nobody is paged at night.",
      },
      {
        term: "Runbook",
        gloss:
          "A document that writes down the checks and actions for a common failure in advance.",
        slug: "runbook",
      },
    ],
    chapters: [
      {
        keyword: "On-call rotation",
        title: "One site, one person a week",
        scene: SCENES.noisy,
        body: [
          "An **on-call rotation** makes sure someone is always available to work on production within minutes. The Google SRE book gives 5 minutes for user-facing services and 30 minutes for less time-sensitive systems as typical response times. Many teams run a primary and a secondary rotation, and PagerDuty says to always have a backup schedule, generally right after the primary shift.",
          "This simulation runs a month at one site: eight people in Seoul, each on call 24 hours a day for a week. Three services have 20 problems; each problem fires two rules on three instances, and one in three also fires ServiceDown. 25 short blips heal on their own and cross the threshold three times each. All of these numbers are assumptions.",
          "Sending every alert as it comes, this simulation pages 200 times in the month, 89 of them in the night of the person on call (22:00 to 07:00). The person paged most was woken 35 times at night.",
        ],
        note: {
          kind: "limit",
          text: "With this many pages, a shift is nothing but response. So how many pages can one shift take?",
        },
      },
      {
        keyword: "Page budget",
        title: "Counting pages per shift",
        scene: SCENES.budget,
        body: [
          "The Google SRE book counts about 6 hours per incident, including root-cause analysis, remediation, the postmortem and the bug fixes, and so sets a maximum of 2 incidents per 12-hour shift. This is the **page budget**. At least 50% of SRE time goes to engineering, and no more than 25% to being on call.",
          "The Google SRE workbook also targets at most two incidents per on-call shift and says corrective action is warranted when the pager load gets too high. The workbook counts one problem as one incident, however many alerts it fires.",
          "This scene splits the same month into 60 shifts of 12 hours. In this simulation 35 shifts go over the budget of 2, and the busiest shift is paged 17 times. There are only 20 problems, but 200 pages.",
        ],
        note: {
          kind: "limit",
          text: "The Google SRE book says noisy alerts that send more than one alert per incident should be tweaked. So what if the pages for each instance and each rule came in as one?",
        },
      },
      {
        keyword: "Alert grouping",
        title: "Group the alerts of one problem",
        scene: SCENES.grouped,
        body: [
          "Alertmanager's **alert grouping** sends alerts of a similar nature as one notification. Alerts with the same values for the labels in __group_by__ form one group. __inhibit_rules__ mute some alerts while another alert is already firing: when an alert says the whole service is down, the instance alerts of that service are not sent.",
          "A recorded run posted 11 alerts for one service to Alertmanager v0.35.1 at once (one ServiceDown, two rules on five instances). Without grouping (group_by: ['...']) 11 notifications went out; grouped by alertname and service, 3; with the ServiceDown inhibition added, 1.",
          "With the same settings, this simulation drops from 200 to 104 pages in the month, and the shifts over budget from 35 to 20.",
        ],
        note: {
          kind: "limit",
          text: "Most of the remaining pages are short blips that heal on their own. Each time one crosses the threshold again it becomes a new alert and pages again. So what if an alert waited before paging when its condition has only just turned true?",
        },
      },
      {
        keyword: "for clause",
        title: "Wait before paging on a blip",
        scene: SCENES.tuned,
        body: [
          "The **for clause** of a Prometheus rule makes the rule wait a set time after its condition first turns true before the alert fires. In a recorded promtool run of the same condition, the rule without for fired on every one-minute blip (minutes 1, 4 and 7). The rule with for: 5m stayed silent through them and fired at minute 17 on a real problem that began at minute 12, 5 minutes later.",
          "PagerDuty counts as an alert only something that requires a human to act; anything else is a notification that should never wake someone up. The Google SRE workbook says all alerts should be immediately actionable, and that for a team using SLO-based and **symptom-based alerting**, relaxing thresholds is rarely the right response to being paged.",
          "Adding for: 5m, this simulation pages 32 times in the month and no shift goes over budget. Still, 17 pages come at night, and one person is woken 6 times.",
        ],
        note: {
          kind: "limit",
          text: "The Google SRE book says night shifts have detrimental effects on people's health. As long as one site covers all 24 hours, night pages remain. So what if the night went to another site's daytime?",
        },
      },
      {
        keyword: "Follow the sun",
        title: "Hand the pager to the site in daylight",
        scene: SCENES.followTheSun,
        body: [
          "A **follow the sun** rotation has sites in different time zones each cover 12 daytime hours, which avoids night shifts altogether. In this scene Seoul and Sao Paulo each cover 09:00 to 21:00 local time. In this simulation the same 32 pages split between the two sites, and none comes at night.",
          "In Alertmanager each site's route gets __active_time_intervals__ with its own time zone (location). In the Alertmanager v0.35.1 run, without continue: true on the first route the alert stopped at that route, outside its hours, and the site in daylight got no notification at all.",
          "What the person on call checks and does once paged is the next question. PagerDuty says an alert should give clear steps to resolve the problem or link to a **runbook**, and that alerts with neither are useless.",
        ],
        note: {
          kind: "cost",
          text: "It takes more people. For 24-hour on-call with a primary and a secondary, the Google SRE book puts the minimum at eight engineers for one site and six per site for two. The pager changes hands twice a day, and PagerDuty asks the outgoing on-call to give the next one a quick summary of open issues.",
        },
      },
    ],
  },
};
