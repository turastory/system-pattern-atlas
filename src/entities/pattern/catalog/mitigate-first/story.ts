import type { SceneId } from "@/entities/pattern/catalog/mitigate-first/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/mitigate-first.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/mitigate-first에서 한 머신으로 기록한 로컬 실행입니다
// (14코어 호스트의 colima VM 4 vCPU 안 nginx 1.30과 Go 1.26 인스턴스).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded runs the chapter's animation replays. */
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
        term: "완화 우선",
        gloss: "장애의 원인을 찾기 전에 사용자가 겪는 피해부터 멈추는 대응 순서입니다.",
      },
      {
        term: "롤백",
        gloss: "문제가 생긴 새 버전 대신 직전 버전으로 되돌리는 일입니다.",
        slug: "rollback",
      },
      {
        term: "범용 완화 수단",
        gloss: "장애를 다 이해하지 못해도 여러 종류의 장애에 쓸 수 있도록 미리 준비한 조치입니다.",
      },
      {
        term: "피처 플래그",
        gloss: "배포 없이 실행 중에 코드 경로를 켜고 끄는 스위치입니다.",
        slug: "feature-flag",
      },
      {
        term: "드레인",
        gloss: "문제가 있는 인스턴스나 위치로 가는 트래픽을 다른 곳으로 옮기는 일입니다.",
      },
      {
        term: "완화의 부작용",
        gloss: "피해를 멈추려는 조치가 시스템의 다른 부분에 새 장애를 일으키는 일입니다.",
      },
      {
        term: "근본 원인 분석",
        gloss: "피해가 멈춘 뒤 장애가 왜 났는지 찾아 다시 일어나지 않게 고치는 일입니다.",
      },
    ],
    chapters: [
      {
        keyword: "원인부터 찾기",
        title: "원인을 찾은 뒤에 고치기",
        scene: "debug",
        body: [
          "장애가 나면 먼저 떠오르는 대응은 원인을 찾아 고친 버전을 배포하는 것입니다. 이 장면은 한 머신에서 기록한 로컬 실행입니다. nginx 뒤의 v1에 초당 100건을 보내다가 5초에 v2를 배포했습니다. v2는 플래그 new-checkout이 켜져 있으면 요청 10건 중 3건에 500을 냅니다.",
          "15초에 조사를 시작했고 40초에 원인을 찾았습니다. 조사 시간 25초는 모든 실행에서 같게 정해 둔 가정입니다. 그 뒤 v2.1을 소스에서 빌드하는 데 2.8초가 걸렸고, 43.2초에 트래픽을 v2.1로 옮겼습니다. 배포 뒤 38.2초 동안 요청 1,142건이 실패했습니다.",
        ],
        note: {
          kind: "limit",
          text: "조사하고 고치는 시간이 모두 사용자가 실패를 겪는 시간입니다. 원인을 모르는 채로 피해부터 멈출 수는 없을까요? 이 순서가 **완화 우선**입니다.",
        },
      },
      {
        keyword: "완화 우선",
        title: "원인보다 롤백 먼저 하기",
        scene: "rollback",
        body: [
          "Google SRE 책은 큰 장애에서 원인부터 찾으려는 본능을 무시하라고 적습니다. 첫 번째 우선순위는 피해를 멈추는 일이고, 그다음이 서비스 복구, 원인 분석을 위한 증거 보존입니다. SRE 워크북도 Google은 장애의 영향부터 멈추고 그다음에 근본 원인을 찾는다고 적습니다.",
          "같은 v2를 배포하고 15초에 **롤백**을 했습니다. 멈춰 있던 v1 컨테이너를 다시 시작해 0.2초 만에 응답을 받았고, 15.3초에 트래픽을 v1으로 되돌렸습니다. 마지막 실패는 그 0.1초 뒤였습니다. 배포 뒤 실패는 308건, 실패가 이어진 시간은 10.4초였습니다. 원인부터 찾은 실행의 1,142건, 38.2초와 비교됩니다. 되돌리는 방법별 차이는 [롤백](rollback)에서 봅니다.",
        ],
        note: {
          kind: "cost",
          text: "롤백은 배포에 담긴 변경을 모두 되돌리고, 직전 버전이 지금의 데이터를 읽을 수 있어야 합니다. 문제가 기능 하나라면 그 기능만 끌 수도 있습니다. 원인을 몰라도 쓸 수 있는 이런 조치를 묶어 **범용 완화 수단**이라고 합니다.",
        },
      },
      {
        keyword: "범용 완화 수단",
        title: "원인을 몰라도 쓰는 수단 준비하기",
        scene: "generic",
        body: [
          "Jennifer Mace는 **범용 완화 수단**의 가장 중요한 성질을 장애를 다 이해하지 못해도 쓸 수 있다는 점으로 꼽습니다. 예로 롤백, 데이터 롤백, 기능 줄이기(degrade), 인스턴스 늘리기(upsize), 차단 목록, 드레인, 격리를 듭니다. SRE 워크북은 완화하려면 원인의 세부가 아니라 위치만 알면 된다고 적습니다.",
          "같은 v2에서 15초에 **피처 플래그** new-checkout을 껐습니다. 플래그를 끄는 요청이 돌아온 뒤 실패한 요청은 0건이었습니다. 장면은 같은 v2를 세 가지로 다룬 실행을 나란히 보여 줍니다. Mace는 많은 팀이 롤백이 안전하다고 믿다가 장애 중에 아니라는 것을 알게 된다며, 쓰지 않는 완화 수단은 동작하지 않는다고 적습니다.",
        ],
        note: {
          kind: "limit",
          text: "롤백과 플래그는 모든 인스턴스가 같은 버전일 때의 이야기입니다. 인스턴스 하나만 실패한다면 그 인스턴스만 빼면 됩니다.",
        },
      },
      {
        keyword: "드레인",
        title: "실패하는 인스턴스만 빼기",
        scene: "drain",
        body: [
          "nginx 뒤에 인스턴스 mf-a, mf-b, mf-c를 두고 초당 150건을 보냈습니다. 각 인스턴스는 워커 4개와 대기열 8칸으로 요청 하나에 25ms를 씁니다. 혼자 초당 240건을 받은 인스턴스 하나는 초당 155.5건을 처리했습니다. 5초부터 mf-c만 요청 10건 중 3건에 500을 내게 했고, 초당 15건이 실패했습니다.",
          "15초에 nginx 설정에서 mf-c를 down으로 표시하고 다시 읽게 하는 **드레인**을 했습니다. nginx는 새 워커 프로세스로 설정을 바꾸고, 옛 워커는 이미 받은 요청을 마친 뒤 끝납니다. 드레인 뒤 실패한 요청은 0건이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "mf-c가 받던 요청은 남은 두 인스턴스로 갑니다. 이 둘이 그 요청을 감당하지 못하면 어떻게 될까요?",
        },
      },
      {
        keyword: "완화의 부작용",
        title: "드레인이 나머지를 넘치게 하는 경우",
        scene: "overload",
        body: [
          "같은 구성에 초당 380건을 보냈습니다. 드레인하기 전 mf-c 때문에 초당 38건이 500으로 실패했습니다. drainCheck는 남은 두 인스턴스가 용량의 119%로 돌아야 한다고 판단했지만 그대로 드레인했습니다. 그 뒤로는 대기열이 찬 두 인스턴스가 초당 72.5건을 503으로 거절했고, 드레인 뒤 실패는 1,775건이었습니다. 넘치는 요청을 바로 거절하는 방식은 [부하 차단](load-shedding)에서 봅니다.",
          "같은 부하에서 15.3초에 mf-d를 먼저 더하고 16.4초에 드레인하자 드레인 뒤 실패는 3건이었습니다. SRE 워크북은 범용 완화 수단이 무딘 도구라서 서비스에 다른 문제를 일으킬 수 있다고 적습니다. Google Cloud의 2025년 6월 장애에서는 red-button으로 문제 코드 경로를 끈 뒤 us-central1의 Service Control 태스크가 다시 시작되면서 의존하던 Spanner 테이블에 몰림 현상(herd effect)이 생겼고, 이 리전은 완전히 복구되기까지 최대 약 2시간 40분이 걸렸습니다. Mace는 실제로 써 보기 전에는 **완화의 부작용**을 알 수 없다고 봅니다.",
        ],
        note: {
          kind: "limit",
          text: "완화는 피해를 멈출 뿐 원인은 그대로 남깁니다. 피해가 멈춘 뒤에는 무엇을 해야 할까요?",
        },
      },
      {
        keyword: "근본 원인 분석",
        title: "피해를 멈춘 뒤 원인 찾고 고치기",
        scene: "forward",
        body: [
          "플래그를 끈 실행에서도 조사는 15초부터 40초까지 이어졌고, v2.1을 1.1초 만에 빌드해 42.0초에 트래픽을 옮겼습니다. 그동안 사용자가 겪은 실패는 0건이었습니다. 원인을 찾는 시간은 같고, 그 시간이 사용자 영향에서 빠졌습니다.",
          "SRE 워크북의 Google Home 사례에서 완화는 세 번 영향을 멈췄지만, 재발을 막은 것은 **근본 원인 분석**이었습니다. 워크북은 영향을 평가하고, 완화하고, 원인을 분석하고, 장애가 끝난 뒤 원인을 고치고 [포스트모템](blameless-postmortem)을 쓰는 순서를 권합니다. Google SRE 책은 빠른 조치 중에도 로그 같은 증거를 남겨 두라고 적습니다. Mace는 고치는 데 걸린 시간보다 완화까지 걸린 시간을 성공의 척도로 삼자고 하지만, 장애 시간의 평균을 추세로 보는 데에는 한계가 있습니다. 이 한계는 [평균 복구 시간](mttr)에서 다룹니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Mitigate first",
        gloss:
          "An order of response that stops the user impact before the cause of the outage is found.",
      },
      {
        term: "Rollback",
        gloss: "Going back from a bad new version to the previous one.",
        slug: "rollback",
      },
      {
        term: "Generic mitigation",
        gloss:
          "An action prepared in advance that helps with many kinds of outage without fully understanding them.",
      },
      {
        term: "Feature flag",
        gloss: "A switch that turns a code path on or off at run time without a deploy.",
        slug: "feature-flag",
      },
      {
        term: "Drain",
        gloss: "Moving traffic away from a bad instance or location to another place.",
      },
      {
        term: "Knock-on effects",
        gloss:
          "New failures elsewhere in the system caused by the action meant to stop the impact.",
      },
      {
        term: "Root cause analysis",
        gloss:
          "Finding why the outage happened, after the impact has stopped, and fixing it so it does not recur.",
      },
    ],
    chapters: [
      {
        keyword: "Debugging first",
        title: "Fix it once the cause is found",
        scene: "debug",
        body: [
          "The first response that comes to mind in an outage is to find the cause and deploy a fixed version. This scene is a local run recorded on one machine. v1 behind nginx took 100 requests per second, and v2 was deployed at 5 s. While its flag new-checkout is on, v2 answers 3 of every 10 requests with 500.",
          "Investigating started at 15 s and found the cause at 40 s. That 25 s investigation is an assumption, the same in every run. Building v2.1 from source then took 2.8 s, and traffic moved to v2.1 at 43.2 s. After the deploy, 1,142 requests failed over 38.2 s.",
        ],
        note: {
          kind: "limit",
          text: "All the time spent investigating and fixing is time users see failures. Could the impact stop before the cause is known? That order is **mitigate first**.",
        },
      },
      {
        keyword: "Mitigate first",
        title: "Roll back before finding the cause",
        scene: "rollback",
        body: [
          "The Google SRE book says to ignore the instinct to find a root cause first in a major outage. Stopping the bleeding is the first priority, then restoring service and preserving the evidence for root-causing. The SRE workbook adds that Google always aims to first stop the impact of an incident and then find the root cause.",
          "The same v2 was deployed, and a **rollback** followed at 15 s. The stopped v1 container started again and answered within 0.2 s, and traffic moved back to v1 at 15.3 s. The last failure came 0.1 s later. After the deploy, 308 requests failed over 10.4 s, against 1,142 over 38.2 s when debugging first. How the ways of going back differ is covered in [Rollback](rollback).",
        ],
        note: {
          kind: "cost",
          text: "A rollback undoes every change in the release, and the previous version has to read the data as it is now. If one feature is the problem, only that feature could be turned off. Actions like these, usable without knowing the cause, are called **generic mitigations**.",
        },
      },
      {
        keyword: "Generic mitigation",
        title: "Prepare actions that work without the cause",
        scene: "generic",
        body: [
          "Jennifer Mace names the most important trait of a **generic mitigation**: you do not need to fully understand the outage to use it. Her examples are rollback, data rollback, degrade, upsize, block list, drain and quarantine. The SRE workbook notes that mitigating needs only the location of the root cause, not its details.",
          "With the same v2, the **feature flag** new-checkout was turned off at 15 s. After the request that turned it off returned, 0 requests failed. The scene shows the same v2 handled three ways side by side. Mace writes that far too many teams think they have safe rollbacks and learn otherwise during an outage, and that mitigations nobody uses will not work.",
        ],
        note: {
          kind: "limit",
          text: "Rollbacks and flags assume every instance runs the same version. If only one instance fails, taking that one out is enough.",
        },
      },
      {
        keyword: "Drain",
        title: "Take out only the failing instance",
        scene: "drain",
        body: [
          "Three instances, mf-a, mf-b and mf-c, ran behind nginx at 150 requests per second. Each has 4 workers and a queue of 8, and spends 25 ms per request. One instance alone at 240 requests per second served 155.5 a second. From 5 s, only mf-c answered 3 of every 10 requests with 500, and 15 requests failed per second.",
          "At 15 s, a **drain** marked mf-c down in the nginx config and reloaded it. nginx applies the change with new worker processes, while the old workers finish the requests they already have. After the drain, 0 requests failed.",
        ],
        note: {
          kind: "limit",
          text: "Requests that went to mf-c now go to the two left. What if those two cannot carry them?",
        },
      },
      {
        keyword: "Knock-on effects",
        title: "When a drain overloads the rest",
        scene: "overload",
        body: [
          "The same setup took 380 requests per second. Before the drain, mf-c failed 38 requests a second with 500. drainCheck found that the two left would run at 119% of their capacity, and the drain went ahead anyway. From then on the two, with full queues, refused 72.5 requests a second with 503, and 1,775 failed after the drain. Refusing extra requests at once is covered in [Load Shedding](load-shedding).",
          "Under the same load, adding mf-d at 15.3 s and draining at 16.4 s left 3 failures after the drain. The SRE workbook says generic mitigations are blunt instruments and may cause other disruptions to the service. In Google Cloud's June 2025 outage, once a red-button had turned the bad code path off, Service Control tasks restarting in us-central1 created a herd effect on the Spanner table they depend on, and that region took up to about 2 h 40 min to fully recover. Mace says you cannot know the **knock-on effects** of a generic mitigation until you have used it for real.",
        ],
        note: {
          kind: "limit",
          text: "A mitigation stops the impact but leaves the cause in place. What comes once the impact has stopped?",
        },
      },
      {
        keyword: "Root cause analysis",
        title: "Find and fix the cause once the impact stops",
        scene: "forward",
        body: [
          "In the flag-off run, too, investigating went on from 15 s to 40 s; v2.1 was built in 1.1 s and took the traffic at 42.0 s. Users saw 0 failures in the meantime. Finding the cause took as long as before, and that time left the user impact.",
          "In the SRE workbook's Google Home case, mitigation stopped the impact three times, but only **root cause analysis** stopped it recurring. The workbook recommends assessing the impact, mitigating it, analysing the root cause, and after the incident fixing the cause and writing a postmortem. The Google SRE book adds that rapid triage should still preserve evidence such as logs. Mace suggests time to mitigate rather than time to fix as the measure of success, but averaging incident durations as a trend has limits. Those limits are covered in [MTTR (Mean Time to Recovery)](mttr).",
        ],
      },
    ],
  },
};
