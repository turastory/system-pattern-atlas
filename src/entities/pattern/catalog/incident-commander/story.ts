import {
  AXIS_MIN,
  runOf,
  type RunName,
} from "@/entities/pattern/catalog/incident-commander/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/incident-commander.tsv (guide.ts와 같은 주장만 씁니다)
// 기록한 실행: research/verify/incident-commander/ (site/evidence/verify/incident-commander/)
// 장면의 숫자는 simulation.ts의 가정으로 돌린 모델 결과입니다.

/** One fixed run of the incident model. */
export interface IncidentScene {
  readonly run: RunName;
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: IncidentScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

/** Animation time per model minute. */
export const MS_PER_MIN = 250;

/** How long a scene plays before its last frame holds: until the rollback lands. */
export function sceneRunMs(scene: IncidentScene): number {
  return (runOf(scene.run).mitigatedAt ?? AXIS_MIN) * MS_PER_MIN;
}

export const SCENES = {
  solo: { run: "solo" },
  freelance: { run: "freelance" },
  commander: { run: "commander" },
  roles: { run: "roles" },
  handoff: { run: "handoff" },
} as const satisfies Record<string, IncidentScene>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "인시던트 선언",
        gloss:
          "어떤 문제를 장애 대응 절차로 다루겠다고 알리는 일입니다. 선언하면 역할을 나누고 대응 채널을 엽니다.",
      },
      {
        term: "프리랜싱",
        gloss: "장애 중에 다른 사람과 맞추지 않고 각자 판단으로 시스템을 조사하고 바꾸는 일입니다.",
      },
      {
        term: "인시던트 지휘관",
        gloss:
          "장애의 전체 상황을 쥐고 일을 사람에게 나눠 주고 결정하는 한 사람입니다. 직접 고치지 않습니다.",
      },
      {
        term: "커뮤니케이션 리드",
        gloss: "이해관계자의 질문을 받고 정해진 간격으로 상황을 알리는 역할입니다.",
      },
      {
        term: "지휘권 인계",
        gloss:
          "지휘관이 바뀔 때 상황을 넘기고, 새 지휘관이 맡았다고 확인한 뒤에 떠나는 절차입니다.",
      },
      {
        term: "장애 등급",
        gloss: "영향의 크기로 장애에 매기는 등급입니다. 높은 등급에서 지휘관을 부릅니다.",
        slug: "incident-severity",
      },
    ],
    chapters: [
      {
        keyword: "인시던트 선언",
        title: "당번 혼자 대응하기",
        scene: SCENES.solo,
        body: [
          "알림을 받은 당번 한 사람이 그래프, 최근 배포, 로그를 차례로 봅니다. 그 사이 이해관계자가 상황을 묻고, 당번은 손을 멈추고 답합니다.",
          "이 시뮬레이션은 잘못된 배포가 원인인 장애 하나를 분 단위로 돌립니다. 작업 시간(그래프 4분, 배포 3분, 로그 5분, 롤백 5분)과 3분마다 오는 2분짜리 질문은 정해 둔 가정입니다. 혼자 대응하면 22분에 롤백으로 완화되고, 그중 10분을 질문에 답하는 데 씁니다.",
          "Google SRE 책은 두 번째 팀이 필요하거나, 고객이 장애를 보거나, 한 시간 동안 집중해 분석해도 풀리지 않으면 **인시던트 선언**을 하라고 합니다. 늦게 선언하는 것보다 일찍 선언했다가 거두는 편이 낫다고 적습니다.",
        ],
        note: {
          kind: "limit",
          text: "혼자서는 조사와 답변을 한 번에 하나만 합니다. 그렇다면 사람을 더 부르면 빨라질까요?",
        },
      },
      {
        keyword: "프리랜싱",
        title: "여럿이 각자 알아서 고치기",
        scene: SCENES.freelance,
        body: [
          "네 사람이 1분 간격으로 들어와 각자 판단으로 움직입니다. 모두 그래프부터 보므로 같은 일을 되풀이하고, 원인을 찾은 사람마다 자기 방식으로 시스템을 바꿉니다. Google SRE 책은 이것을 **프리랜싱(freelancing)**이라 부릅니다.",
          "이 시뮬레이션에서 변경이 세 번 겹치고, 중복 작업이 31분 쌓이며, 23분에야 완화됩니다. 혼자일 때의 22분보다 늦습니다. 둘째 사람이 롤백 대신 재시작을 고른다는 것도 가정입니다. 같은 모델로 무작위 장애 1,000건을 돌린 기록에서 각자 대응하는 사람이 2명에서 6명으로 늘면 완화 시간 중앙값이 22분에서 28분으로 늘었습니다.",
          "Google SRE 책의 예에서 한 엔지니어는 좋은 뜻으로, 아무와도 맞추지 않고 운영 환경에 변경 하나를 배포했습니다. 서버가 그 변경을 받아 재시작했다가 죽었고, 나쁜 상황이 훨씬 더 나빠졌습니다. Google SRE 워크북의 GKE 사례에서도 첫 대응자 여럿이 서로 맞추지 않고 각자 조사했고, 정식 대응 체계는 첫 호출 두 시간 뒤에 섰습니다.",
        ],
        note: {
          kind: "limit",
          text: "사람이 늘수록 같은 일을 되풀이하고 서로의 변경을 덮어씁니다. 그렇다면 누가 무엇을 할지 한 사람이 정하면 어떨까요? 이 사람이 **인시던트 지휘관**입니다.",
        },
      },
      {
        keyword: "인시던트 지휘관",
        title: "한 사람이 일을 나누고 결정하기",
        scene: SCENES.commander,
        body: [
          '**인시던트 지휘관**은 장애의 전체 상황을 쥐고, 일을 사람에게 나눠 주고, 맡기지 않은 역할은 스스로 맡습니다. PagerDuty의 지휘관 교육 문서는 지휘관이 직접 조치하거나 그래프와 로그를 보지 말고 그 일을 맡기라고 합니다. 일은 "누가 해 줄래요?"가 아니라 한 사람을 지목해 시간을 정해 맡깁니다.',
          "Google SRE 책은 장애 중에 시스템을 바꾸는 쪽은 운영 팀 하나여야 한다고 적습니다. 미국 NIMS 문서의 지휘 일원화 원칙도 모든 사람이 한 사람에게만 보고해 서로 다른 지시가 부딪히지 않게 합니다.",
          "이 장면에서 지휘관은 들어오는 사람마다 1분씩 들여 조사 하나씩을 맡기고, 원인이 보고되면 롤백을 정해 한 사람에게 맡깁니다. 이 시뮬레이션에서 중복 작업과 충돌이 없고 12분에 완화됩니다. 넷째 사람에게는 남은 일이 없어 맡기지 않습니다.",
        ],
        note: {
          kind: "limit",
          text: "이해관계자의 질문도 모두 지휘관에게 옵니다. 이 시뮬레이션에서 원인이 보고된 뒤 롤백을 정하기까지 2분이 걸렸고, 그중 1분은 질문에 답하느라 기다린 시간입니다. 그렇다면 질문을 받을 사람을 따로 두면 어떨까요?",
        },
      },
      {
        keyword: "커뮤니케이션 리드",
        title: "질문은 소통 담당이 받기",
        scene: SCENES.roles,
        body: [
          "**커뮤니케이션 리드**는 대응팀의 얼굴로, 이해관계자에게 정해진 간격으로 상황을 알리고 질문을 받습니다. Google SRE 워크북은 지휘관(IC), 커뮤니케이션 리드(CL), 운영 리드(OL)를 주요 역할로 꼽습니다. PagerDuty는 내부 이해관계자의 질문에 답해 주 통화를 방해받지 않게 하는 Internal Liaison을 따로 둡니다.",
          "이 장면에서 질문은 모두 소통 담당에게 가고, 지휘관은 원인이 보고되자마자 롤백을 정합니다. 이 시뮬레이션에서 11분에 완화됩니다. 같은 모델로 무작위 장애 1,000건을 돌린 기록(대응자 4명)에서 완화 시간 중앙값은 두 방식 모두 13분이었고, 소통 담당을 둔 쪽이 29%의 장애에서 더 빨랐으며 더 늦은 장애는 없었습니다.",
          "Google SRE 책은 버그 등록, 교대 준비, 바뀐 시스템 상태 기록처럼 긴 호흡의 일을 맡는 계획 역할도 둡니다. PagerDuty는 타임라인을 기록하는 Scribe와 지휘관을 대신할 준비가 된 Deputy를 둡니다.",
        ],
        note: {
          kind: "limit",
          text: "장애가 길어지면 지휘관도 쉬어야 합니다. PagerDuty의 10시간 넘는 NTP 장애에서는 당번과 지휘관을 4시간마다 바꿨습니다. 그렇다면 지휘관이 바뀌는 순간에는 무엇이 필요할까요?",
        },
      },
      {
        keyword: "지휘권 인계",
        title: "확인받고 지휘 넘기기",
        scene: SCENES.handoff,
        body: [
          '**지휘권 인계**에서 나가는 지휘관은 들어오는 지휘관에게 상황을 설명하고, "이제 당신이 인시던트 지휘관입니다. 괜찮죠?"처럼 분명히 넘깁니다. Google SRE 책은 확실한 확인을 받기 전에 통화를 떠나지 말고, 누가 지휘하는지 모두에게 알리라고 합니다.',
          "이 장면에서 4분에 지휘관이 바뀌고 1분 동안 상황을 넘깁니다. 이 시뮬레이션에서 완화는 그대로 11분입니다. 같은 모델에서 인계가 분명하지 않아 4분 동안 아무도 지휘하지 않으면 롤백 결정이 3분 늦어져 14분에 완화됩니다.",
          "Google SRE 워크북의 GKE 사례에서는 기본 지휘관이 IMAG 경험이 더 많은 동료에게 지휘를 넘겼습니다. 새 지휘관은 정식 대응 체계를 세우고 운영 리드와 커뮤니케이션 리드를 지정했습니다.",
        ],
        note: {
          kind: "cost",
          text: "지휘관과 대리를 맡을 만큼 훈련된 사람이 당번표에 있어야 합니다. PagerDuty는 대리도 지휘관 교육을 받게 합니다. 작은 장애까지 모든 역할을 채울 필요는 없습니다. PagerDuty와 GitLab은 작은 장애에서 한 사람이 여러 역할을 맡고, **장애 등급**이 높아질수록 역할을 사람마다 나눕니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Declaring an incident",
        gloss:
          "Announcing that a problem will be handled through the incident process. Roles are assigned and a response channel opens.",
      },
      {
        term: "Freelancing",
        gloss:
          "Investigating and changing the system on your own judgment during an incident, without coordinating with others.",
      },
      {
        term: "Incident commander",
        gloss:
          "The one person who holds the overall state of the incident, assigns the work and decides. The commander does not fix things directly.",
      },
      {
        term: "Communications lead",
        gloss:
          "The role that takes stakeholders' questions and sends status updates at set intervals.",
      },
      {
        term: "Handoff of command",
        gloss:
          "When the commander changes, the outgoing one briefs the incoming one and leaves only after the new commander acknowledges.",
      },
      {
        term: "Severity level",
        gloss:
          "Levels given to incidents by the size of their impact. High levels call in a commander.",
        slug: "incident-severity",
      },
    ],
    chapters: [
      {
        keyword: "Declaring an incident",
        title: "The on-call engineer responds alone",
        scene: SCENES.solo,
        body: [
          "One on-call engineer gets the page and checks the graphs, the recent deploys and the logs in turn. Meanwhile stakeholders ask for status, and the engineer stops to answer.",
          "This simulation runs one incident caused by a bad deploy, minute by minute. The task times (graphs 4 min, deploys 3 min, logs 5 min, rollback 5 min) and a 2-minute question every 3 minutes are assumptions. Alone, the engineer mitigates with a rollback at minute 22 and spends 10 of those minutes answering questions.",
          "The Google SRE book says to treat an event as an incident, **declaring an incident**, if a second team is needed, if the outage is visible to customers, or if it is unsolved after an hour of concentrated analysis. It says it is better to declare an incident early and call it off later than to spin one up late.",
        ],
        note: {
          kind: "limit",
          text: "Alone, you either investigate or answer, one at a time. So would calling in more people make it faster?",
        },
      },
      {
        keyword: "Freelancing",
        title: "Everyone fixes it their own way",
        scene: SCENES.freelance,
        body: [
          "Four people join a minute apart and act on their own judgment. They all start with the graphs, so they repeat the same work, and each one who finds the cause changes the system in their own way. The Google SRE book calls this **freelancing**.",
          "In this simulation three changes collide, duplicate work adds up to 31 minutes, and mitigation comes only at minute 23, later than the 22 minutes alone. That the second person reaches for a restart rather than a rollback is also an assumption. In a recorded sweep of 1,000 random incidents through the same model, going from 2 to 6 freelancing responders raised the median time to mitigation from 22 to 28 minutes.",
          "In the Google SRE book's example, an engineer with the best of intentions deployed one change to production without coordinating with anyone. The servers restarted with the change and died, making a bad situation far worse. In the GKE case study of the Google SRE workbook, a handful of first responders also pursued their own investigations without coordination, and a formal response structure was put in place two hours after the first page.",
        ],
        note: {
          kind: "limit",
          text: "The more people, the more repeated work and the more they overwrite each other's changes. So what if one person decided who does what? That person is the **incident commander**.",
        },
      },
      {
        keyword: "Incident commander",
        title: "One person assigns the work and decides",
        scene: SCENES.commander,
        body: [
          'The **incident commander** holds the high-level state of the incident, assigns the work to people, and holds every role not delegated. PagerDuty\'s commander training says the commander should not perform actions or remediations, check graphs or investigate logs, but delegate those tasks. A task goes to a named person with a time box, never as "Can someone...".',
          "The Google SRE book says the operations team should be the only group modifying the system during an incident. The unity of command principle in the US NIMS doctrine likewise has each person report to only one person, so conflicting directives don't collide.",
          "In this scene the commander spends one minute on each person who joins and gives them one investigation each. When the cause is reported, the commander chooses a rollback and gives it to one person. In this simulation nothing is duplicated, nothing collides, and the incident is mitigated at minute 12. The fourth person gets no task, because none is left.",
        ],
        note: {
          kind: "limit",
          text: "Every stakeholder question also goes to the commander. In this simulation it took 2 minutes from the cause being reported to choosing the rollback, 1 of them waiting behind a question. So what if someone else took the questions?",
        },
      },
      {
        keyword: "Communications lead",
        title: "A communications lead takes the questions",
        scene: SCENES.roles,
        body: [
          "The **communications lead** is the public face of the response team, sending updates to stakeholders at set intervals and taking their questions. The Google SRE workbook names the Incident Commander (IC), Communications Lead (CL) and Operations Lead (OL) as the main roles. PagerDuty has a separate Internal Liaison who answers internal stakeholders' questions to keep the primary call distraction free.",
          "In this scene every question goes to the communications lead, and the commander chooses the rollback as soon as the cause is reported. In this simulation the incident is mitigated at minute 11. In the recorded sweep of 1,000 random incidents through the same model (4 responders), the median time to mitigation was 13 minutes either way; with a communications lead it was faster in 29% of the incidents and slower in none.",
          "The Google SRE book also has a planning role for longer-term work such as filing bugs, arranging handoffs and recording how the system has drifted from normal. PagerDuty has a Scribe who records the timeline and a Deputy ready to take over from the commander.",
        ],
        note: {
          kind: "limit",
          text: "When an incident runs long, the commander needs rest too. In PagerDuty's NTP incident, which lasted more than 10 hours, the on-call engineers and the commander were rotated every four hours. So what does the moment the commander changes need?",
        },
      },
      {
        keyword: "Handoff of command",
        title: "Hand over command with an acknowledgement",
        scene: SCENES.handoff,
        body: [
          'In a **handoff of command** the outgoing commander briefs the incoming one and hands over explicitly: "You\'re now the incident commander, okay?" The Google SRE book says not to leave the call until receiving firm acknowledgement of the handoff, and to tell everyone who is now in charge.',
          "In this scene the commander changes at minute 4 with a one-minute briefing. In this simulation mitigation stays at minute 11. In the same model, if the handoff is unclear and nobody holds command for 4 minutes, the rollback decision comes 3 minutes later and mitigation comes at minute 14.",
          "In the GKE case study of the Google SRE workbook, the default commander handed command to a colleague with more IMAG experience. The new commander set up a formal response structure and designated an Ops Lead and a Communications Lead.",
        ],
        note: {
          kind: "cost",
          text: "The on-call schedule needs people trained enough to command and to stand in as deputy; PagerDuty trains deputies as incident commanders too. Small incidents don't need every role filled. At PagerDuty and GitLab one person takes several roles in a small incident, and roles go to separate people as the **severity level** rises.",
        },
      },
    ],
  },
};
