import { experimentOf, type RunId } from "@/entities/pattern/catalog/game-day/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/game-day.tsv (guide.ts와 같은 주장만 씁니다)
// 기록한 실행: research/verify/game-day/ (site/evidence/verify/game-day/), 로컬 colima VM 한 대

/** One recorded experiment, or (plan) only what its hypothesis expects. */
export interface GameDayScene {
  readonly kind: "run" | "plan";
  readonly run: RunId;
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: GameDayScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

/** Animation time per recorded second. */
export const MS_PER_S = 35;

/** How long a scene plays before its last frame holds: the whole recorded run. */
export function sceneRunMs(scene: GameDayScene): number {
  return experimentOf(scene.run).seconds * MS_PER_S;
}

export const SCENES = {
  plan: { kind: "plan", run: "gd/burst" },
  kill: { kind: "run", run: "gd/kill" },
  burst: { kind: "run", run: "gd/burst" },
  overload: { kind: "run", run: "gd/overload" },
  rerun: { kind: "run", run: "gd/rerun" },
} as const satisfies Record<string, GameDayScene>;

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "장애 역할극",
        gloss:
          "지난 장애나 가상의 장애를 각본으로 삼아, 진행자가 상황을 말하고 당번이 할 일을 말로 답하는 훈련입니다. Wheel of Misfortune이라고도 부릅니다.",
      },
      {
        term: "게임 데이",
        gloss:
          "운영과 비슷한 환경에 장애를 일부러 만들고, 실제 대응 팀이 평소 절차대로 대응해 보는 훈련입니다.",
      },
      {
        term: "가설",
        gloss: "장애를 넣기 전에 적어 두는, 시스템과 사람이 어떻게 반응할지에 대한 예상입니다.",
      },
      {
        term: "잠재 결함",
        gloss: "일부러 일으킨 장애에서만 드러나는, 평소에는 보이지 않던 결함입니다.",
      },
      {
        term: "중단 조건",
        gloss: "실험을 멈추고 장애를 되돌릴 기준입니다. 실험 전에 정해 둡니다.",
      },
      {
        term: "DiRT",
        gloss:
          "Google이 해마다 여러 날 동안 전사가 함께 하는 재해 복구 훈련(Disaster Recovery Testing)입니다.",
      },
    ],
    chapters: [
      {
        keyword: "장애 역할극",
        title: "지난 장애를 말로 되짚기",
        scene: SCENES.plan,
        body: [
          "가장 가벼운 훈련은 말로 하는 것입니다. Google SRE 책의 **장애 역할극**(disaster role playing, Wheel of Misfortune)에서 진행자는 흔히 지난 장애를 바탕으로 각본을 준비하고 당번 두 사람에게 호출을 던집니다. 당번이 무엇을 보고 할지 말하면 진행자가 그 결과를 알려 줍니다.",
          "이 장면은 이번 훈련의 각본입니다. 20초에 잘못된 설정이 들어가 요청의 절반이 500으로 끝나고, 140초에 되돌립니다. 가설은 __ErrorRatioHigh__ 알림이 주입 뒤 90초 안에 울린다는 것입니다.",
          "AWS Well-Architected는 절차를 문서로 두고 연습하지 않는 것을 흔한 안티 패턴으로 꼽습니다.",
        ],
        note: {
          kind: "limit",
          text: "말로 하는 훈련에서는 알림이 울린다는 것도 진행자의 말입니다. 실제 알림 규칙은 한 번도 평가되지 않습니다. 그렇다면 실제 시스템에 장애를 넣어 보면 어떨까요? 이것이 **게임 데이**입니다.",
        },
      },
      {
        keyword: "게임 데이",
        title: "가설을 세우고 실제 장애 넣기",
        scene: SCENES.kill,
        body: [
          "**게임 데이**는 운영과 비슷한 환경에 장애를 일부러 만들고, 실제 장애를 맡을 팀이 평소 절차대로 대응해 보는 훈련입니다. Amazon은 2000년대 초에 GameDay를 만들어 중요한 시스템에 큰 장애를 반정기적으로 넣었습니다. 설계한 Jesse Robbins는 소방관 훈련 경험을 바탕으로 했습니다.",
          "실험마다 **가설**을 먼저 적습니다. 이 장면은 로컬 실험실에서 기록한 실행입니다. nginx 뒤에 Go 서비스 두 대를 두고 초당 100건을 보내며 20초에 한 대를 종료했습니다. 가설은 사용자 성공률 99% 이상, InstanceDown 알림 60초 안입니다.",
          "이 기록에서 실패한 요청은 0건이었습니다. nginx가 남은 인스턴스로 요청을 넘겼습니다. __InstanceDown__은 주입 30.4초 뒤에 울렸고(for: 30s), [런북](runbook)대로 인스턴스를 다시 시작하자 41.6초에 꺼졌습니다.",
        ],
        note: {
          kind: "limit",
          text: "가설대로 끝난 실험은 이미 아는 것을 확인할 뿐입니다. 훈련의 값은 예상과 다르게 흘러갈 때 나옵니다. 그렇다면 1장 각본의 설정 오류를 실제로 넣으면 어떻게 될까요?",
        },
      },
      {
        keyword: "잠재 결함",
        title: "울리지 않는 알림 찾기",
        scene: SCENES.burst,
        body: [
          "같은 실험실에서 20초부터 120초 동안 두 인스턴스 모두 요청의 절반을 500으로 답하게 했습니다. 이 기록에서 5,927건이 실패했습니다. ErrorRatioHigh는 주입 6.9초 뒤 대기(pending)에 들어갔지만, 실행이 끝날 때까지 울리지 않았습니다.",
          "원인은 이전 규칙의 for: 5m입니다. 이 빈틈은 실험 설계로 일부러 심어 둔 것입니다. Prometheus는 조건이 for 기간 동안 매 평가마다 이어져야 알림을 울리고, 그 전까지는 pending으로 둡니다. 2분짜리 장애는 그 전에 끝납니다. [증상 기반 알림](symptom-based-alerting)을 갖췄어도 이 설정 하나로 호출이 가지 않습니다.",
          "Jesse Robbins는 일부러 일으킨 장애에서만 드러나는 문제를 **잠재 결함**(latent defect)이라 부릅니다. Google의 훈련에서는 데이터센터 하나를 내렸더니 호출 인프라가 바로 그 시설에 있었다는 것이 드러났습니다.",
        ],
        note: {
          kind: "limit",
          text: "실제 장애를 넣으면 실제 사용자도 다칠 수 있습니다. 이 실험은 실패 비율을 정해 두었지만, 예상보다 크게 번지면 어떻게 멈출까요?",
        },
      },
      {
        keyword: "중단 조건",
        title: "중단 조건을 정하고 멈추기",
        scene: SCENES.overload,
        body: [
          "**중단 조건**은 실험을 멈추고 장애를 되돌릴 기준입니다. 이 장면은 초당 300건에서 인스턴스 하나를 종료한 기록입니다. 가설은 남은 한 대가 99% 이상 성공으로 버틴다는 것이었습니다. 최근 5초 동안의 5xx 비율이 5%를 넘는 확인이 세 번 이어지면 멈추기로 했습니다.",
          "이 기록에서 남은 한 대는 큐가 차서 503을 냈습니다. 주입 5초 뒤 5xx 비율이 16.2%에 이르러 중단 조건이 충족됐고, 실행기가 인스턴스를 다시 시작했습니다. 실패한 요청은 288건이었습니다. 한 대로는 초당 300건을 받지 못한다는 용량 빈틈이 드러났습니다.",
          "Google DiRT를 운영한 Kripa Krishnan은 모든 시험을 여러 분야 기술팀이 검토하고 되돌릴 계획을 붙이라고 합니다. 처음 하는 시험은 샌드박스에서 돌리면 영향을 가둘 수 있습니다. DiRT의 지휘 센터는 진행 중인 시험을 모두 지켜보다가, 예상하지 못한 일이 생기면 시험을 되돌립니다. AWS도 부정적인 영향이 보이면 시험을 되돌리라고 합니다.",
        ],
        note: {
          kind: "cost",
          text: "중단 조건이 있어도 훈련 자체가 장애를 냅니다. 이 기록에서도 288건이 실패했고, Krishnan은 DiRT가 실수로 장애와 매출 손실을 낸 적이 있다고 적습니다. 그렇다면 찾은 빈틈을 고친 뒤에는 무엇을 해야 할까요?",
        },
      },
      {
        keyword: "DiRT",
        title: "고친 뒤 같은 실험 다시 돌리기",
        scene: SCENES.rerun,
        body: [
          "3장의 빈틈은 규칙을 for: 1m으로 고쳐 닫습니다. 같은 설정 오류를 다시 넣은 이 기록에서 ErrorRatioHigh는 주입 72.6초 뒤에 울려 가설의 90초 안에 들어왔습니다. 같은 2분짜리 장애는 promtool 단위 테스트로도 남겨, 규칙이 다시 바뀌면 테스트가 잡습니다.",
          "Krishnan은 시험이 정말 성공했다고 하려면 나중에 다시 돌렸을 때 모든 것이 잘 동작해야 한다고 말합니다. Google의 **DiRT**는 해마다 여러 날 동안 전사가 함께 하는 재해 복구 훈련입니다. AWS도 게임 데이를 정해진 일정으로 꾸준히 하라고 합니다.",
          "훈련에서 찾은 문제는 장애처럼 기록하고 끝까지 추적합니다. AWS는 게임 데이 뒤에 회고로 배운 점을 정리하고, 필요한 변경을 완료될 때까지 추적하라고 합니다. 그 방법은 [비난 없는 회고](blameless-postmortem)에 있습니다.",
        ],
        note: {
          kind: "cost",
          text: "큰 훈련은 비쌉니다. DiRT에는 여러 날 동안 수백 명의 엔지니어와 운영 인력이 붙습니다. Krishnan은 큰 행사에서는 복잡한 시나리오와 덜 시험된 경계를 다루고, 서비스 하나의 장애 조치 같은 작은 시험은 평소에 계속 돌리라고 권합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Disaster role playing",
        gloss:
          "A past or hypothetical incident used as a script: a game master describes what happens and the on-call engineers answer with what they would do. Also called Wheel of Misfortune.",
      },
      {
        term: "Game day",
        gloss:
          "An exercise that creates a failure on purpose in a production-like environment so the team that would handle it responds with its usual procedures.",
      },
      {
        term: "Hypothesis",
        gloss:
          "What you expect the system and the people to do, written down before the fault goes in.",
      },
      {
        term: "Latent defect",
        gloss: "A problem that shows only because of the failure you triggered.",
      },
      {
        term: "Abort condition",
        gloss: "The point at which you stop the experiment and undo the fault, set beforehand.",
      },
      {
        term: "DiRT",
        gloss: "Google's annual, company-wide, multi-day Disaster Recovery Testing event.",
      },
    ],
    chapters: [
      {
        keyword: "Disaster role playing",
        title: "Walk through a past incident in words",
        scene: SCENES.plan,
        body: [
          "The lightest exercise is a spoken one. In the Google SRE book's **disaster role playing** (Wheel of Misfortune), a game master prepares a scenario, often based on a past outage, and pages two on-call engineers. The on-callers say what they would look at or do, and the game master tells them what happens.",
          "This scene is the script of this exercise. At 20 s a bad config makes half of the requests end in 500, and at 140 s it is reverted. The hypothesis is that the __ErrorRatioHigh__ alert fires within 90 s of the injection.",
          "AWS Well-Architected lists documenting procedures but never exercising them as a common anti-pattern.",
        ],
        note: {
          kind: "limit",
          text: "In a spoken exercise, the alert firing is also the game master's word. The real alert rule is never evaluated. So what if you put the fault into the real system? That is a **game day**.",
        },
      },
      {
        keyword: "Game day",
        title: "State a hypothesis and inject a real fault",
        scene: SCENES.kill,
        body: [
          "A **game day** creates a failure on purpose in a production-like environment, and the team that would handle the real one responds with its usual procedures. In the early 2000s Amazon created GameDay to inject major failures into critical systems semi-regularly. Its architect, Jesse Robbins, drew on his training as a firefighter.",
          "Each experiment starts with a written **hypothesis**. This scene is a run recorded in a local lab: two Go service instances behind nginx at 100 requests a second, one killed at 20 s. The hypothesis: users keep at least 99% success, and InstanceDown fires within 60 s.",
          "In this record no request failed: nginx sent the requests to the remaining instance. __InstanceDown__ fired 30.4 s after the injection (for: 30s), and once the instance was started again as the [runbook](runbook) says, it cleared at 41.6 s.",
        ],
        note: {
          kind: "limit",
          text: "An experiment that ends as expected only confirms what you knew. An exercise pays off when things go differently. So what happens when the bad config from chapter 1 really goes in?",
        },
      },
      {
        keyword: "Latent defect",
        title: "Find the alert that never fires",
        scene: SCENES.burst,
        body: [
          "In the same lab, both instances answered half of the requests with 500 for 120 s from 20 s on. In this record 5,927 requests failed. ErrorRatioHigh went pending 6.9 s after the injection but had not fired when the run ended.",
          "The cause is the old rule's for: 5m, a gap planted on purpose as part of the experiment design. Prometheus fires an alert only after the condition has held at each evaluation for the for duration, and keeps it pending until then. A two-minute incident is over before that. With [symptom-based alerting](symptom-based-alerting) in place, this one setting still keeps the page from going out.",
          "Jesse Robbins calls problems that appear only because of the failure you triggered **latent defects**. In one of Google's exercises, taking down a facility revealed that the paging infrastructure was located in that very facility.",
        ],
        note: {
          kind: "limit",
          text: "A real fault can hurt real users. This experiment capped the failing share, but how do you stop one that spreads further than expected?",
        },
      },
      {
        keyword: "Abort condition",
        title: "Set an abort condition and stop",
        scene: SCENES.overload,
        body: [
          "An **abort condition** is the point at which you stop the experiment and undo the fault. This scene records one instance killed at 300 requests a second. The hypothesis was that the remaining one holds with at least 99% success. The experiment would stop when the 5xx share over the last 5 s was above 5% for three checks in a row.",
          "In this record the remaining instance's queue filled and it answered 503. Five seconds after the injection the 5xx share reached 16.2%, the abort condition held, and the runner started the instance again. 288 requests failed. It revealed a capacity gap: one instance cannot take 300 requests a second.",
          "Kripa Krishnan, who ran Google's DiRT, says every test needs a review by a cross-functional technical team and a plan to revert. Running a test that has never been tried in a sandbox can contain its effects. DiRT's command center watches every test in progress and reverts a test when the unforeseen happens. AWS also says to roll the test back if the team observes a negative impact.",
        ],
        note: {
          kind: "cost",
          text: "Even with an abort condition, the exercise itself causes failures. In this record 288 requests failed, and Krishnan writes that DiRT has caused accidental outages and revenue loss. So what comes after fixing the gap you found?",
        },
      },
      {
        keyword: "DiRT",
        title: "Run the same experiment again after the fix",
        scene: SCENES.rerun,
        body: [
          "The gap from chapter 3 is closed by changing the rule to for: 1m. In this record of the same bad config, ErrorRatioHigh fired 72.6 s after the injection, inside the hypothesis's 90 s. The same two-minute incident also stays as a promtool unit test, which catches the rule if it changes again.",
          "Krishnan says a test is really successful only if, when you repeat it later, everything works fine. Google's **DiRT** is an annual, company-wide, multi-day Disaster Recovery Testing event. AWS also says to run game days on a consistent, scheduled basis.",
          "Problems found in an exercise are recorded and tracked like an incident's. AWS says to hold a retrospective after the game day and track the needed changes to completion. How to do that is in [Blameless Postmortem](blameless-postmortem).",
        ],
        note: {
          kind: "cost",
          text: "Large exercises are expensive: DiRT involves hundreds of engineering and operations people over several days. Krishnan advises using the big event for complex scenarios and less-tested interfaces, and running small tests such as single-service failovers continuously.",
        },
      },
    ],
  },
};
