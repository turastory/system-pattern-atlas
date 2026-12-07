import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

import { INCIDENTS, ROW_MS } from "@/entities/pattern/catalog/incident-severity/simulation";

// 사실 주장의 출처: research/claims/incident-severity.tsv (guide.ts와 같은 주장만 씁니다)
// 기록한 실행: research/verify/incident-severity/ (site/evidence/verify/incident-severity/)
// 장면의 장애 여덟 건은 기준표의 설명을 고루 덮도록 지어낸 예입니다.

export type SeverityScene =
  | { readonly kind: "table"; readonly columns: "pagerduty" | "pagerduty-response" | "both" }
  | { readonly kind: "range" }
  | { readonly kind: "escalation" };

/** How long each kind of scene plays before its last frame holds. */
export const SCENE_RUN_MS: Record<SeverityScene["kind"], number> = {
  table: INCIDENTS.length * ROW_MS,
  range: 3_500,
  escalation: 5_000,
};

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: SeverityScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

export const SCENES = {
  levels: { kind: "table", columns: "pagerduty" },
  responses: { kind: "table", columns: "pagerduty-response" },
  schemes: { kind: "table", columns: "both" },
  range: { kind: "range" },
  escalation: { kind: "escalation" },
} as const satisfies Record<string, SeverityScene>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "심각도 등급",
        gloss: "장애가 주는 영향의 크기에 매기는 번호입니다. 번호가 작을수록 심각합니다.",
      },
      {
        term: "등급별 대응",
        gloss: "등급마다 누구를 얼마나 급하게 부를지 미리 정해 둔 것입니다.",
      },
      {
        term: "인시던트 지휘관",
        gloss: "주요 장애에서 일을 나누고 결정하는 한 사람입니다. 높은 등급에서 호출합니다.",
        slug: "incident-commander",
      },
      {
        term: "등급 기준표",
        gloss: "어떤 영향이 몇 등급인지 적은 표입니다. 조직마다 단계 수와 기준이 다릅니다.",
      },
      {
        term: "높은 쪽으로 판단",
        gloss: "두 등급 사이에서 확신이 없으면 높은 등급으로 대응하고, 회고에서 다시 봅니다.",
      },
      {
        term: "등급 조정",
        gloss: "장애가 진행되며 영향이 바뀌면 등급을 올리거나 내리는 일입니다.",
      },
    ],
    chapters: [
      {
        keyword: "심각도 등급",
        title: "영향의 크기로 등급 매기기",
        scene: SCENES.levels,
        body: [
          "PagerDuty는 장애에 SEV-1부터 SEV-5까지 **심각도 등급**을 매기고, 번호가 작을수록 급합니다. 높은 등급일수록 더 위험한 조치도 감수할 수 있고, SEV-3보다 높은 등급은 주요 장애로 봅니다. Atlassian은 등급이 없는 팀이 큰 장애의 첫 몇 분을 얼마나 중요한지, 누가 맡을지 정하는 데 쓰기 쉽다고 적습니다.",
          '이 장면은 기준표의 설명을 고루 덮도록 지어낸 장애 여덟 건을 PagerDuty의 설명대로 나눕니다. "과반의 고객"은 50% 초과로 읽었습니다. 이 분류에서 SEV-1이 2건, SEV-2가 1건, SEV-3이 3건, SEV-4와 SEV-5가 1건씩입니다.',
        ],
        note: {
          kind: "limit",
          text: "등급 이름만으로는 누가 언제 움직일지 알 수 없습니다. 그렇다면 등급마다 부를 사람과 속도를 미리 정해 두면 어떨까요?",
        },
      },
      {
        keyword: "등급별 대응",
        title: "등급마다 부를 사람 정하기",
        scene: SCENES.responses,
        body: [
          "PagerDuty의 **등급별 대응**에서 SEV-1과 SEV-2는 주요 장애 대응으로 **인시던트 지휘관**을 호출합니다. SEV-3은 서비스 팀에 긴급 호출, SEV-4는 일반 호출, SEV-5는 JIRA 티켓입니다. SEV-1은 내부 이해관계자와 외부에도 알립니다.",
          "PagerDuty의 Dynamic Notifications는 알림의 severity로 긴급도를 정합니다. critical과 error는 긴급 알림 규칙을 쓰고 응답이 없으면 에스컬레이션하며, warning과 info는 일반 알림 규칙을 쓰고 에스컬레이션하지 않습니다.",
          "이 항목의 __alertmanager.yml__은 등급 라벨로 받는 사람을 나눕니다. Alertmanager v0.35.1의 amtool로 기록한 실행에서 sev1과 sev2는 incident-commander와 service-oncall-high, sev3은 service-oncall-high, sev4는 service-oncall-low, sev5는 ticket으로 갔습니다.",
        ],
        note: {
          kind: "limit",
          text: "등급과 대응을 정하는 기준은 조직마다 다릅니다. 같은 장애를 다른 기준표로 매기면 어떻게 될까요?",
        },
      },
      {
        keyword: "등급 기준표",
        title: "같은 장애를 두 기준표로 매기기",
        scene: SCENES.schemes,
        body: [
          "Atlassian의 **등급 기준표**는 3단계입니다. SEV 1은 모든 고객이 쓰는 서비스가 멈추거나, 기밀이 새거나, 고객 데이터를 잃은 경우입니다. SEV 2는 일부 고객에게 서비스가 멈추거나 핵심 기능이 크게 망가진 경우이고, SEV 3은 우회 방법이 있는 작은 불편이나 쓸 수 있는 정도의 성능 저하입니다. SEV 1과 2는 시간에 상관없이 당번을 호출하고, SEV 3은 업무 시간에 담당 팀이 처리합니다. Atlassian 핸드북은 새 주요 장애가 열리면 당번 인시던트 매니저를 호출한다고 적으므로, 이 항목은 SEV 1과 2를 지휘관 호출로 셉니다.",
          "이 분류에서 같은 여덟 건을 두 기준표로 매기면 등급 번호가 같은 장애는 2건입니다. 바로 호출하는지가 다른 장애도 2건입니다. Atlassian 표에 없는 작은 영향은 가장 낮은 SEV 3으로 넣었고, PagerDuty SEV-4의 일반 호출도 호출로 셌습니다. 그래서 예비 노드가 없는 장애는 PagerDuty에서 SEV-3 긴급 호출이지만 Atlassian에서는 SEV 3으로 업무 시간을 기다립니다. 고객 데이터 유실은 Atlassian에서 SEV 1입니다. PagerDuty의 공개 표에는 데이터 유실 항목이 없어, 이 분류는 영향받은 고객 비율로 SEV-3을 매깁니다.",
        ],
        note: {
          kind: "limit",
          text: '"많은 고객" 같은 말은 사람마다 다르게 읽습니다. PagerDuty는 자기 기준표를 영향받은 사용자 비율처럼 지표로 구체하게 정하라고 권합니다. 그런데 장애 초반에는 그 비율을 정확히 모를 때가 많습니다. 그럴 때는 어느 등급을 골라야 할까요?',
        },
      },
      {
        keyword: "높은 쪽으로 판단",
        title: "모르면 높은 등급으로 정하기",
        scene: SCENES.range,
        body: [
          "PagerDuty는 SEV-2인지 SEV-1인지 확신이 없으면 높은 쪽으로 보라고 합니다. 장애 중에는 등급을 두고 다투지 말고 가장 높은 등급으로 대응한 뒤 회고에서 다시 보라고 적습니다. GitLab도 등급이 확실하지 않은데 고객 영향이 크다면 S1이나 S2를 고르라고 안내합니다. 이 항목에서는 이것을 **높은 쪽으로 판단**이라 부릅니다.",
          "이 장면에서 서비스를 쓰지 못하는 고객이 30%에서 60% 사이로 추정됩니다. 30%라면 SEV-3, 60%라면 SEV-2이므로 SEV-2로 대응하고 지휘관을 호출합니다.",
        ],
        note: {
          kind: "limit",
          text: "처음 정한 등급은 그때 아는 만큼으로 정한 것입니다. 장애가 진행되며 영향이 커지면 어떻게 할까요?",
        },
      },
      {
        keyword: "등급 조정",
        title: "영향이 커지면 등급 올리기",
        scene: SCENES.escalation,
        body: [
          "**등급 조정**은 새로 알게 된 영향에 맞춰 등급을 바꾸는 일입니다. PagerDuty는 SEV-3 대응에 상태를 지켜보다가 커지면 알아채라는 항목을 둡니다. Dynamic Notifications는 알림의 severity가 warning에서 critical로 바뀌면 장애의 긴급도도 일반에서 긴급으로 바꿉니다. GitLab은 등급을 정보가 늘어나는 대로 조정하라고 하고, S3에서 S1으로 올리면 incident.io가 당번, 인시던트 매니저, 커뮤니케이션 매니저를 자동으로 호출합니다.",
          "이 장면에서 처음에는 모든 고객이 느리지만 쓸 수 있어 SEV-4입니다. 12분에 15%가 쓰지 못하게 되어 SEV-3, 26분에 60%가 쓰지 못하게 되어 SEV-2가 되고, 받는 사람이 service-oncall-low에서 service-oncall-high, 다시 incident-commander까지 늘어납니다.",
        ],
        note: {
          kind: "cost",
          text: "높은 등급에는 그만큼의 일이 따라옵니다. PagerDuty의 SEV-1은 외부 공지까지 하고, GitLab은 S1과 S2 장애마다 사후 검토를 요구합니다. 등급을 높게 잡을수록 더 많은 사람이 깨고 더 많은 후속 작업이 생깁니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Severity level",
        gloss:
          "A number for the size of an incident's impact. The lower the number, the more severe.",
      },
      {
        term: "Response per level",
        gloss: "Who is called, and how urgently, for each level, decided in advance.",
      },
      {
        term: "Incident commander",
        gloss:
          "The one person who assigns the work and decides in a major incident. High levels page one.",
        slug: "incident-commander",
      },
      {
        term: "Severity scale",
        gloss:
          "The table that says which impact gets which level. The number of levels and the criteria differ by organization.",
      },
      {
        term: "Assume the higher level",
        gloss:
          "When unsure between two levels, respond at the higher one and review it in the postmortem.",
      },
      {
        term: "Changing the level",
        gloss: "Raising or lowering the level as the impact changes during the incident.",
      },
    ],
    chapters: [
      {
        keyword: "Severity level",
        title: "Grade incidents by the size of their impact",
        scene: SCENES.levels,
        body: [
          "PagerDuty gives incidents a **severity level** from SEV-1 to SEV-5, lower numbers being more urgent. The higher the severity, the riskier the moves you may take to resolve it, and anything above SEV-3 is a major incident. Atlassian writes that a team without severity levels is likely to spend the first minutes of a major incident figuring out how important it is and who should handle it.",
          "This scene sorts eight incidents, made up to cover the schemes' descriptions, by PagerDuty's descriptions. \"Majority of customers\" is read as more than 50%. In this classification two are SEV-1, one SEV-2, three SEV-3, and one each SEV-4 and SEV-5.",
        ],
        note: {
          kind: "limit",
          text: "A level's name alone doesn't say who moves, or when. So what if each level came with who to call, and how fast?",
        },
      },
      {
        keyword: "Response per level",
        title: "Decide who is called for each level",
        scene: SCENES.responses,
        body: [
          "In PagerDuty's **response per level**, SEV-1 and SEV-2 get a major incident response and page an **incident commander**. SEV-3 is a high-urgency page to the service team, SEV-4 a low-urgency page, SEV-5 a JIRA ticket. SEV-1 also notifies internal stakeholders and the public.",
          "PagerDuty's Dynamic Notifications set urgency from an alert's severity. Critical and error use high-urgency notification rules and escalate if not acknowledged; warning and info use low-urgency rules and cannot escalate.",
          "This entry's __alertmanager.yml__ picks receivers by the severity label. In a run recorded with amtool from Alertmanager v0.35.1, sev1 and sev2 went to incident-commander and service-oncall-high, sev3 to service-oncall-high, sev4 to service-oncall-low and sev5 to ticket.",
        ],
        note: {
          kind: "limit",
          text: "The criteria for levels and responses differ by organization. What happens when the same incidents are graded on another scale?",
        },
      },
      {
        keyword: "Severity scale",
        title: "Grade the same incidents on two scales",
        scene: SCENES.schemes,
        body: [
          "Atlassian's **severity scale** has three tiers. SEV 1 is a customer-facing service down for all customers, a confidentiality breach or customer data loss. SEV 2 is a customer-facing service down for a subset of customers or core functionality significantly impacted, and SEV 3 a minor inconvenience with a workaround or usable performance degradation. SEV 1 and 2 page on-call staff whatever the hour; SEV 3 goes to the delivery teams during business hours. Atlassian's handbook says a new major incident pages the on-call incident manager, so this entry counts SEV 1 and 2 as paging a commander.",
          "In this classification, graded on both scales, two of the same eight incidents get the same level number. Two are paged now on one scale and not on the other. Smaller impacts that Atlassian's table doesn't list go into its lowest tier, SEV 3, and PagerDuty's SEV-4 low-urgency page counts as a page. So a service with no redundancy left is a SEV-3 high-urgency page at PagerDuty but a SEV 3 that waits for business hours at Atlassian. Customer data loss is SEV 1 at Atlassian. PagerDuty's public table has no row for data loss, so this classification grades it SEV-3 by the share of customers affected.",
        ],
        note: {
          kind: "limit",
          text: 'Words such as "many customers" read differently to different people. PagerDuty advises making your own definitions specific and metric driven, such as a percentage of users affected. Early in an incident, though, that percentage is often unknown. Which level should you pick then?',
        },
      },
      {
        keyword: "Assume the higher level",
        title: "When unsure, take the higher level",
        scene: SCENES.range,
        body: [
          "PagerDuty says that if you are unsure whether an incident is SEV-2 or SEV-1, treat it as the higher one. During an incident is not the time to litigate severities; assume the highest and review during the postmortem. GitLab likewise asks for S1 or S2 when the severity is unclear but customer impact is large. This entry calls it **assume the higher level**.",
          "In this scene the share of customers who can't use the service is estimated at 30% to 60%. At 30% it would be SEV-3 and at 60% SEV-2, so the response is SEV-2 and the commander is paged.",
        ],
        note: {
          kind: "limit",
          text: "The first level reflects what was known at the time. What do you do as the impact grows during the incident?",
        },
      },
      {
        keyword: "Changing the level",
        title: "Raise the level as the impact grows",
        scene: SCENES.escalation,
        body: [
          "**Changing the level** follows the impact as it becomes known. PagerDuty's SEV-3 response includes monitoring status and noticing if and when it escalates. Dynamic Notifications change an incident's urgency from low to high when an alert's severity changes from warning to critical. GitLab says severities can and should be adjusted as more information becomes available, and when an incident is upgraded from S3 to S1, incident.io pages the engineer on call, the incident manager and the communications manager automatically.",
          "In this scene every customer is slow but can still work at first, so it is SEV-4. At minute 12, 15% can't use the service and it becomes SEV-3; at minute 26, 60% can't and it becomes SEV-2. The receivers grow from service-oncall-low to service-oncall-high and then incident-commander.",
        ],
        note: {
          kind: "cost",
          text: "A higher level brings its own work. PagerDuty's SEV-1 includes public notification, and GitLab requires a review for every S1 and S2 incident. The higher the level, the more people are woken and the more follow-up work there is.",
        },
      },
    ],
  },
};
