import type { SceneId } from "@/entities/pattern/catalog/feature-flag/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/feature-flag.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/feature-flag에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (이 페이지의 Go Client를 쓰는 서비스, Go 플래그 서비스, flagd v0.19.0).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded run the chapter's animation replays. */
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
        term: "토글 포인트",
        gloss: "코드에서 플래그를 확인해 옛 경로와 새 경로 중 하나를 고르는 지점입니다.",
      },
      {
        term: "킬 스위치",
        gloss: "운영자가 배포 없이 기능을 끄는 오래 사는 플래그입니다.",
      },
      {
        term: "퍼센트 롤아웃",
        gloss: "기능을 정한 비율의 사용자나 요청에만 켜는 방식입니다.",
      },
      {
        term: "스티키니스",
        gloss: "같은 사용자가 요청마다, 재시작 뒤에도 같은 결과를 받게 하는 성질입니다.",
      },
      {
        term: "원격 평가",
        gloss: "요청마다 플래그 서비스에 물어 플래그 값을 받는 방식입니다.",
      },
      {
        term: "로컬 평가",
        gloss: "플래그 규칙을 받아 두고 서비스 프로세스 안에서 값을 계산하는 방식입니다.",
      },
    ],
    chapters: [
      {
        keyword: "토글 포인트",
        title: "배포와 공개를 나누기",
        scene: "release",
        body: [
          "Pete Hodgson은 피처 토글을 코드를 바꾸지 않고 시스템 동작을 바꾸게 해 주는 기법으로 설명합니다. 코드는 **토글 포인트**에서 플래그를 확인하고, __토글 라우터__가 어느 경로를 살릴지 정합니다. 새 코드를 꺼 둔 채 배포해 두고 공개는 나중에 따로 할 수 있습니다. Hodgson은 이것을 배포와 릴리스를 나누는 [지속적 전달](continuous-delivery)의 원칙과 연결합니다.",
          "이 장면은 한 머신의 Docker에서 기록한 로컬 실행입니다. Go 서비스가 플래그 checkout-v2를 확인해 새 경로(new)나 옛 경로(old)로 답하고, 250ms마다 플래그 서비스에서 규칙을 받아 옵니다. 점 하나가 요청 하나이고, 높이는 응답 시간입니다.",
          "1.5초에 플래그 서비스에서 비율을 0에서 100으로 바꿨습니다. 약 0.04초 뒤부터 새 경로가 답했고, 그 뒤 요청 74개 중 73개가 새 경로였습니다. 서비스 프로세스는 처음부터 끝까지 하나였습니다.",
        ],
        note: {
          kind: "limit",
          text: "켜는 순간 모든 사용자가 새 경로로 갑니다. 새 경로가 고장 나 있으면 모두가 그 고장을 겪습니다. 그렇다면 고장 난 기능은 얼마나 빨리 끌 수 있을까요?",
        },
      },
      {
        keyword: "킬 스위치",
        title: "배포 없이 끄기",
        scene: "kill",
        body: [
          "Hodgson은 운영자가 부하가 클 때 비핵심 기능을 줄이게 하는 오래 사는 운영 토글을 **킬 스위치**라 부르고, 이것을 수동으로 다루는 [서킷 브레이커](circuit-breaker)로 볼 수 있다고 합니다. 부가 기능을 줄여 핵심을 지키는 [단계적 기능 축소](graceful-degradation)를 사람이 켜는 방법입니다.",
          "이 장면은 새 경로가 요청 10개 중 3개에 500으로 답하게 했습니다. 1.5초에 플래그를 껐습니다(enabled=0). 그 전까지 오류는 23번이었습니다. 끈 뒤에도 1.58초까지 보낸 요청 4개는 새 경로로 갔고, 그중 1번이 더 실패했습니다. 1.60초부터 옛 경로가 답했습니다.",
          "2025년 6월 Google Cloud Service Control 장애 보고서는 문제의 변경에 적절한 오류 처리도 기능 플래그 보호도 없었다고 적습니다. 그 경로를 끄는 red button도 배포를 거쳐야 했고, 배포는 사고 시작 40분 안에 끝났습니다. [잘못된 설정 배포](bad-config-push)에서 이 사고를 자세히 다룹니다.",
        ],
        note: {
          kind: "limit",
          text: "끄기 전까지는 새 경로를 받은 모두가 실패를 봤습니다. 처음부터 일부에게만 열면 피해도 그만큼 줄어듭니다. 가장 쉬운 방법은 요청마다 비율대로 동전을 던지는 것입니다.",
        },
      },
      {
        keyword: "퍼센트 롤아웃",
        title: "요청마다 비율로 나누기",
        scene: "random",
        body: [
          "**퍼센트 롤아웃**은 기능을 정한 비율에만 켭니다. 요청마다 난수를 뽑아 비율보다 작으면 켜는 것이 가장 단순합니다. 전체 비율은 맞지만, 한 사용자가 요청마다 다른 답을 받습니다.",
          "이 장면의 칸 하나는 사용자 한 명의 요청 하나입니다. 열이 사용자, 행이 다섯 번의 요청이고 파란 칸이 새 기능입니다. 비율 20%로 사용자 200명이 요청을 다섯 번씩 보내자 새 기능은 19.6%였지만 200명 중 125명이 옛 기능과 새 기능을 모두 봤습니다.",
          "Hodgson은 실험 토글의 라우터가 한 사용자를 늘 같은 경로로 보내야 한다고 씁니다. 그래야 두 집단을 비교할 수 있습니다.",
        ],
        note: {
          kind: "limit",
          text: "기능이 새로고침마다 나타났다 사라지고, 사용자별 지표도 섞입니다. 같은 사용자에게 늘 같은 답을 주려면 무엇으로 나눠야 할까요?",
        },
      },
      {
        keyword: "스티키니스",
        title: "사용자 ID 해시로 버킷 고정하기",
        scene: "sticky",
        body: [
          "Unleash는 같은 사용자가 늘 같은 기능을 받게 하는 성질을 **스티키니스**라 부릅니다. 고른 컨텍스트 필드와 전략의 groupId를 함께 해시해 0에서 100 사이의 수를 만듭니다. LaunchDarkly는 컨텍스트 키와 플래그 키, 솔트를 해시해 10만 개 버킷에 나누고, 비율을 50%에서 70%로 올리면 50,001번부터 70,000번 버킷을 더합니다.",
          "이 페이지의 Client는 플래그 키, 솔트, 사용자 ID를 SHA-256으로 해시해 1만 개 버킷 중 하나에 넣습니다. 같은 200명이 요청을 다섯 번씩 보냈고, 세 번째 요청 전에 서비스 프로세스를 재시작했습니다. 옛 기능과 새 기능을 모두 본 사용자는 0명이었고, 새 기능을 받은 사용자는 200명 중 33명이었습니다.",
          "사용자 1만 명에 비율을 5, 20, 50%로 올리자 502, 1,930, 4,972명이 켜졌고 앞 단계에서 켜졌던 사용자는 한 명도 빠지지 않았습니다. flagd v0.19.0에 이 페이지의 설정(fractional 20%)을 주자 키 1만 개 중 1,999개가 켜졌고, flagd를 재시작해도 바뀐 키는 0개였습니다.",
        ],
        note: {
          kind: "cost",
          text: "해시할 안정된 키가 있어야 합니다. Unleash는 userId와 sessionId가 없으면 무작위 수를 쓰고 스티키니스를 보장하지 않습니다. 이제 남은 질문은 이 계산을 어디서 하느냐입니다. 요청마다 플래그 서비스에 물으면 어떨까요?",
        },
      },
      {
        keyword: "원격 평가",
        title: "요청마다 플래그 서비스에 묻기",
        scene: "remote",
        body: [
          "**원격 평가**는 요청마다 플래그 서비스를 불러 값을 받습니다. 규칙이 한곳에 있어 바로 바뀌지만, 평가 한 번이 네트워크 호출 한 번이 됩니다. 이 실행의 플래그 서비스는 답하기 전에 15ms를 기다리게 했고, 평가 시간의 중앙값은 16.4ms였습니다.",
          "1.72초에 플래그 서비스 컨테이너를 죽였습니다. 서비스는 호출이 실패하면 기본값(꺼짐)을 씁니다. OpenFeature 명세도 평가가 비정상으로 끝나면 기본값을 돌려주라고 요구합니다. 그 전에는 사용자 13명이 새 기능을 받았지만, 그 뒤로는 0명이었습니다. 원격 호출에는 [타임아웃](timeout) 200ms를 두었습니다.",
        ],
        note: {
          kind: "limit",
          text: "모든 요청이 평가 지연을 더하고, 플래그 서비스가 죽으면 켜져 있던 기능이 조용히 꺼집니다. 규칙을 미리 받아 두고 프로세스 안에서 계산하면 어떨까요?",
        },
      },
      {
        keyword: "로컬 평가",
        title: "규칙을 받아 두고 프로세스 안에서 평가하기",
        scene: "local",
        body: [
          "**로컬 평가**는 규칙을 받아 두고 서비스 안에서 계산합니다. Unleash의 백엔드 SDK는 플래그를 로컬에서 평가하고 플래그 데이터를 메모리에 캐시하며, 기본 갱신 간격은 15초입니다. LaunchDarkly의 서버 SDK는 환경의 규칙 전체를 받아 프로세스 안에서 평가하고, 스트리밍 연결로 바뀐 규칙을 받습니다.",
          "같은 실행을 이 페이지의 Client로 했습니다. Client는 250ms마다 규칙을 받고, 받기에 실패하면 마지막 규칙을 그대로 씁니다. 한 머신에서 한 번 실행한 이 기록에서 평가 시간의 중앙값은 8µs였습니다. 1.72초에 플래그 서비스를 죽인 뒤에도 새 기능을 받던 13명이 그대로 받았습니다.",
        ],
        note: {
          kind: "cost",
          text: "이 Client에서 규칙 변경은 최대 갱신 간격만큼 늦게 닿을 수 있고, 첫 장의 0.04초와 둘째 장의 0.1초가 그 간격 안의 시간입니다. 플래그는 하나하나가 지워야 할 코드입니다. Hodgson은 토글을 유지 비용이 드는 재고로 보며, Knight Capital은 안 쓰던 코드를 켜던 플래그를 다시 썼다가 4억 6천만 달러 넘게 잃었습니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Toggle point",
        gloss: "The place in code that checks a flag and picks the old or the new path.",
      },
      {
        term: "Kill switch",
        gloss: "A long-lived flag that lets operators turn a feature off without a deployment.",
      },
      {
        term: "Percentage rollout",
        gloss: "Turning a feature on for a set share of users or requests only.",
      },
      {
        term: "Stickiness",
        gloss: "The same user getting the same result on every request, restarts included.",
      },
      {
        term: "Remote evaluation",
        gloss: "Asking the flag service for a flag's value on every request.",
      },
      {
        term: "Local evaluation",
        gloss: "Keeping the flag rules and computing values inside the service process.",
      },
    ],
    chapters: [
      {
        keyword: "Toggle point",
        title: "Separate deployment from release",
        scene: "release",
        body: [
          "Pete Hodgson describes feature toggles as a technique that allows teams to modify system behavior without changing code. Code checks the flag at a **toggle point**, and a __toggle router__ decides which codepath is live. New code can ship switched off and be released later on its own. Hodgson ties this to the [Continuous Delivery](continuous-delivery) principle of separating release from deployment.",
          "This scene is a local run recorded on one machine in Docker. A Go service checks the flag checkout-v2 and answers from the new path (new) or the old one (old); it fetches the rules from the flag service every 250 ms. Each dot is one request; its height is the response time.",
          "At 1.5 s the percentage on the flag service went from 0 to 100. About 0.04 s later the new path started answering, and 73 of the 74 requests after the change took it. One service process ran from start to end.",
        ],
        note: {
          kind: "limit",
          text: "The moment it is on, every user takes the new path. If the new path is broken, everyone hits the break. How fast can a broken feature be turned off?",
        },
      },
      {
        keyword: "Kill switch",
        title: "Turn it off without a deployment",
        scene: "kill",
        body: [
          "Hodgson calls a long-lived Ops toggle that lets operators degrade non-vital functionality under heavy load a **kill switch**, and says it can be seen as a manually managed [circuit breaker](circuit-breaker). It is the human-operated form of [graceful degradation](graceful-degradation), which sheds optional features to keep the core.",
          "In this scene the new path answers 500 to 3 of every 10 requests. At 1.5 s the flag went off (enabled=0). There had been 23 errors. The 4 requests sent after the switch up to 1.58 s still took the new path, and 1 more of them failed. The old path answered from 1.60 s.",
          "The Google Cloud Service Control incident report of June 2025 says the change at fault did not have appropriate error handling nor was it feature flag protected. Its red button for that path had to be rolled out, which finished within 40 minutes of the start. [Bad configuration push](bad-config-push) covers that incident.",
        ],
        note: {
          kind: "limit",
          text: "Until the switch, everyone on the new path saw the failure. Opening it to a few first shrinks the damage by as much. The easiest way is a coin flip per request.",
        },
      },
      {
        keyword: "Percentage rollout",
        title: "Split each request by a percentage",
        scene: "random",
        body: [
          "A **percentage rollout** turns a feature on for a set share only. The simplest form draws a random number per request and turns it on below the percentage. The overall share comes out right, but one user gets different answers from one request to the next.",
          "Each cell in this scene is one request from one user: columns are users, rows are five requests, blue is the new feature. With 20% and 200 users sending five requests each, 19.6% of answers were new, yet 125 of the 200 users saw both the old and the new feature.",
          "Hodgson writes that the toggle router of an experiment toggle will consistently send a given user down one codepath or the other. Only then can the two cohorts be compared.",
        ],
        note: {
          kind: "limit",
          text: "The feature appears and disappears on reload, and per-user metrics get mixed. What should the split be based on so a user always gets the same answer?",
        },
      },
      {
        keyword: "Stickiness",
        title: "Pin the bucket with a hash of the user ID",
        scene: "sticky",
        body: [
          "Unleash calls how it guarantees that the same user gets the same features every time **stickiness**. It hashes a context field together with the strategy's groupId into a number between 0 and 100. LaunchDarkly hashes the context key, the flag key and a salt into 100,000 buckets, and raising a variation from 50% to 70% adds buckets 50,001 to 70,000.",
          "This page's Client hashes the flag key, a salt and the user ID with SHA-256 into one of 10,000 buckets. The same 200 users sent five requests each, and the service process restarted before the third. No user saw both features, and 33 of the 200 got the new one.",
          "Raising the percentage to 5, 20 and 50% over 10,000 users turned on 502, 1,930 and 4,972 of them, and nobody on at one step was off at the next. flagd v0.19.0 with this page's config (fractional 20%) turned on 1,999 of 10,000 keys, and a flagd restart changed 0 of them.",
        ],
        note: {
          kind: "cost",
          text: "There must be a stable key to hash. Without userId or sessionId, Unleash returns a random number and stickiness is not guaranteed. What remains is where the computation runs. What if each request asked the flag service?",
        },
      },
      {
        keyword: "Remote evaluation",
        title: "Ask the flag service on every request",
        scene: "remote",
        body: [
          "**Remote evaluation** calls the flag service for a value on every request. The rules live in one place and change at once, but each evaluation becomes a network call. In this run the flag service waits 15 ms before answering, and the median evaluation took 16.4 ms.",
          "At 1.72 s the flag service container was killed. When the call fails the service uses the default (off); the OpenFeature specification likewise requires the default value in the event of abnormal execution. Thirteen users had the new feature before and none after. The remote call has a 200 ms [timeout](timeout).",
        ],
        note: {
          kind: "limit",
          text: "Every request pays the evaluation delay, and when the flag service dies, features that were on quietly go off. What if the rules were fetched ahead and evaluated in the process?",
        },
      },
      {
        keyword: "Local evaluation",
        title: "Fetch the rules and evaluate in process",
        scene: "local",
        body: [
          "**Local evaluation** keeps the rules and computes values inside the service. Unleash backend SDKs perform the flag evaluation locally and cache feature flag data in memory, with a default refresh interval of 15 s. LaunchDarkly server-side SDKs download the entire ruleset for the environment, evaluate in process and receive changes over a streaming connection.",
          "The same run used this page's Client, which fetches the rules every 250 ms and keeps the last ones when a fetch fails. In this one run on one machine the median evaluation took 8 µs. After the flag service was killed at 1.72 s, the 13 users with the new feature kept it.",
        ],
        note: {
          kind: "cost",
          text: "With this Client, rule changes can arrive up to one refresh interval late; the 0.04 s of the first chapter and the 0.1 s of the second fall within it. And every flag is code to delete later. Hodgson treats toggles as inventory with a carrying cost, and Knight Capital lost over $460 million after reusing a flag that once activated unused code.",
        },
      },
    ],
  },
};
