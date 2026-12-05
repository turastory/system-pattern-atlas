import {
  GLOBAL,
  STAGED,
  stateAt,
  type FleetState,
  type SimulationParams,
} from "@/entities/pattern/catalog/bad-config-push/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/bad-config-push.tsv (guide.ts와 같은 주장만 씁니다)
// 기록한 실행: research/verify/bad-config-push/ (site/evidence/verify/bad-config-push/)

/** One fixed run of the push model. */
export interface PushScene {
  readonly params: SimulationParams;
  /** How long the run plays before its last frame holds. */
  readonly runMs: number;
}

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  readonly scene: PushScene;
  readonly body: readonly string[];
  readonly note?: { readonly kind: StoryNoteKind; readonly text: string };
}

const SHORT_MS = 3500;
const LONG_MS = 6000;

export const SCENES = {
  good: { params: { ...GLOBAL, change: "good" }, runMs: SHORT_MS },
  global: { params: GLOBAL, runMs: SHORT_MS },
  validated: { params: { ...GLOBAL, change: "invalid", validate: true }, runMs: SHORT_MS },
  waves: { params: { ...STAGED, autoHalt: false }, runMs: LONG_MS },
  halted: { params: STAGED, runMs: 4000 },
} as const satisfies Record<string, PushScene>;

/** The fleet `ms` into the scene, holding the last frame after `runMs`. */
export function replayScene({ params, runMs }: PushScene, ms: number): FleetState {
  return stateAt(params, Math.min(ms, runMs));
}

export const STORY: Record<
  Locale,
  { readonly keywords: readonly StoryKeyword[]; readonly chapters: readonly StoryChapter[] }
> = {
  ko: {
    keywords: [
      {
        term: "설정 배포 경로",
        gloss:
          "설정 값을 서버에 보내는 경로입니다. 코드 배포와 따로 돌고, 코드보다 빠른 경우가 있습니다.",
      },
      {
        term: "전역 동시 적용",
        gloss: "새 설정을 모든 서버에 한 번에 적용합니다.",
      },
      {
        term: "마지막 정상 설정",
        gloss:
          "검사를 통과해 지금 쓰고 있는 설정입니다. 새 설정을 거부한 서버는 이 설정으로 계속 돕니다.",
      },
      {
        term: "단계적 적용",
        gloss:
          "설정을 일부 서버부터 보내고, 지켜보는 시간(베이크 타임)을 둔 뒤 다음 단계로 넓힙니다.",
      },
      {
        term: "자동 중단",
        gloss: "헬스 지표가 나빠지면 배포를 멈추고, 이미 받은 서버를 이전 설정으로 되돌립니다.",
      },
    ],
    chapters: [
      {
        keyword: "설정 배포 경로",
        title: "코드보다 빠른 설정 경로로 보내기",
        scene: SCENES.good,
        body: [
          "서비스의 동작은 코드뿐 아니라 설정, 정책, 규칙 같은 데이터로도 바뀝니다. 이런 값이 코드 배포와 따로 나가는 길을 이 글에서는 **설정 배포 경로**라 부릅니다. Google SRE 워크북은 Google에서 장애 대부분이 바이너리나 설정 배포로 시작된다고 말합니다.",
          "Cloudflare의 WAF 규칙은 분산 키-값 저장소 __Quicksilver__로 몇 초 안에 전 세계에 퍼지고, 변경이 모든 서버에 닿는 p99는 2.29초였습니다. Cloudflare의 소프트웨어는 내부 PoP, 일부 고객, 전체 네트워크 순으로 나가지만, WAF 규칙은 위협에 빨리 대응하려고 이 절차를 거치지 않았습니다.",
          "이 장면에서 설정 저장소가 서버 12대에 새 설정 v2를 한 번에 보냅니다. 이 시뮬레이션에서 0.5초 안에 12대 모두 v2로 바뀝니다.",
        ],
        note: {
          kind: "limit",
          text: "빠른 경로는 잘못된 값도 같은 속도로 퍼뜨립니다. 그렇다면 이 경로로 서버를 망가뜨리는 설정이 나가면 어떻게 될까요?",
        },
      },
      {
        keyword: "전역 동시 적용",
        title: "한 번에 전체로 퍼진 잘못된 설정",
        scene: SCENES.global,
        body: [
          "같은 경로로, 형식은 맞지만 서버를 망가뜨리는 설정을 보냅니다. **전역 동시 적용**에서는 모든 서버가 같은 값을 거의 같은 순간에 받으므로 실패도 함께 옵니다. 이 시뮬레이션에서 0.5초 안에 12대가 모두 실패합니다.",
          "Cloudflare는 2019년 7월 2일 역추적이 심한 정규식이 든 WAF 규칙을 전역에 배포했습니다. HTTP 처리용 CPU가 네트워크 전체에서 100% 가까이 올라 27분 동안 502 오류를 냈습니다. Google Cloud는 2025년 6월 12일 빈 필드가 든 정책 데이터를 __Service Control__의 Spanner 테이블에 넣었고, 이 데이터가 몇 초 만에 전역으로 복제되어 null 포인터로 바이너리가 멈췄습니다.",
        ],
        note: {
          kind: "limit",
          text: "모든 서버가 같은 값을 같은 순간에 받아 함께 멈췄습니다. 그렇다면 서버가 받은 설정을 먼저 검사하고, 틀리면 쓰던 설정으로 계속 돌면 어떨까요?",
        },
      },
      {
        keyword: "마지막 정상 설정",
        title: "잘못된 설정을 거부하고 쓰던 설정 유지하기",
        scene: SCENES.validated,
        body: [
          "서버가 새 설정을 스키마로 검사하고, 통과하지 못하면 거부한 채 **마지막 정상 설정**으로 계속 돕니다. Envoy는 xDS 업데이트에서 잘못된 리소스를 찾으면 error_detail을 채운 NACK를 보내고, version_info에는 유효하다고 본 가장 최근 버전, 곧 이전 버전을 담습니다. NACK가 업데이트의 리소스를 모두 거부했다는 뜻은 아닙니다. 파일 시스템에서 설정을 받을 때는 업데이트를 거부해도 마지막 유효 설정이 계속 적용됩니다.",
          "이 장면은 빈 값이 든 설정을 12대에 한 번에 보내고 서버마다 검사합니다. 이 시뮬레이션에서 12대 모두 거부하고 v1로 계속 돕니다. Python 3.13.18 컨테이너 6개로 기록한 실행에서도 timeout_ms가 빈 값인 설정을 6대에 함께 보내자 6대 모두 422로 거부했고, 마지막 정상 버전을 그대로 썼으며 헬스 체크 실패는 0대였습니다.",
        ],
        note: {
          kind: "limit",
          text: "검사기는 아는 규칙만 잡습니다. Cloudflare 2019년의 정규식은 형식이 맞았고, 2025년 11월 18일 Bot Management 기능 파일은 중복 행으로 크기가 두 배가 되어 프록시의 런타임 한도인 기능 200개를 넘었습니다. 실행해 봐야 드러나는 문제라면, 일부 서버에 먼저 보내 보면 어떨까요?",
        },
      },
      {
        keyword: "단계적 적용",
        title: "일부 서버부터 차례로 넓히기",
        scene: SCENES.waves,
        body: [
          "**단계적 적용**은 설정을 일부 서버에 먼저 보내고, 지켜보는 시간(베이크 타임)을 둔 뒤 다음 단계로 넓힙니다. AWS AppConfig의 배포 전략은 단계마다 보낼 대상의 비율(__GrowthFactor__), 늘리는 방식(LINEAR, EXPONENTIAL), 전체 배포 시간을 정합니다. AWS가 권하는 AppConfig.Linear20PercentEvery6Minutes는 6분마다 대상의 20%씩 30분에 걸쳐 배포합니다.",
          "이 장면은 1대, 3대, 나머지 8대 순으로 1.4초 간격을 두고 보냅니다. 첫 서버가 실패해도 배포를 멈추는 장치가 없어, 이 시뮬레이션에서 약 3초 뒤 12대가 모두 실패합니다. 기록한 실행에서도 1대, 2대, 3대 순으로 2초 간격을 두고 헬스 체크 없이 보내자 6대 모두 실패했습니다.",
          "Google Compute Engine은 2016년 4월 11일 쓰지 않는 IP 블록을 네트워크 설정에서 지웠습니다. 카나리 단계는 새 설정이 안전하지 않다고 판단했지만, 관리 소프트웨어의 두 번째 버그로 그 결론이 배포 과정에 전달되지 않아 점진 배포가 시작되었습니다. 모든 리전의 GCE 인스턴스가 18분 동안 외부 연결을 잃었습니다.",
        ],
        note: {
          kind: "limit",
          text: "단계를 나눠도 피해가 늦게 올 뿐 범위는 같습니다. 카나리가 실패를 보여도 그 신호로 배포를 멈추지 않으면 소용이 없습니다. 그렇다면 헬스 지표가 나빠지는 순간 배포를 자동으로 멈추고 되돌리면 어떨까요?",
        },
      },
      {
        keyword: "자동 중단",
        title: "헬스 체크로 멈추고 되돌리기",
        scene: SCENES.halted,
        body: [
          "**자동 중단**은 이미 받은 서버의 헬스 지표를 보다가 나빠지면 다음 단계를 보내지 않고, 받은 서버를 이전 설정으로 되돌립니다. AWS AppConfig는 환경에 CloudWatch 경보를 연결해 두면 배포 중에 경보가 ALARM이나 INSUFFICIENT_DATA 상태가 될 때 설정을 이전 버전으로 자동으로 되돌립니다. 모든 대상에 배포한 뒤에도 FinalBakeTimeInMinutes 동안 경보를 지켜봅니다. Google SRE 책은 점진 배포, 빠르고 정확한 문제 감지, 안전한 롤백을 자동화하면 나쁜 변경을 겪는 사용자와 작업이 줄어든다고 말합니다.",
          "이 장면은 4장과 같은 단계에 헬스 체크를 더합니다. 이 시뮬레이션에서 첫 서버가 실패하고 0.4초 뒤 배포가 멈추며, 0.6초 뒤 그 서버가 v1로 돌아갑니다. 실패한 서버는 최대 1대입니다.",
          "기록한 실행에서 같은 설정을 1대에 먼저 보내고 0.1초마다 헬스를 확인하자, 첫 확인에서 실패를 보고 배포를 멈춘 뒤 그 1대를 이전 설정으로 되돌렸습니다. 나머지 5대는 새 설정을 받지 않았고, 끝났을 때 실패한 서버는 0대였습니다. 이 실행의 서버는 새 설정을 받자마자 헬스 체크가 실패해, 배포 시작부터 감지까지 2ms였습니다. 지표를 모아 경보를 울리는 실제 시스템에서는 감지가 그만큼 늦고, 그동안 받은 서버는 실패한 채로 남습니다.",
        ],
        note: {
          kind: "cost",
          text: "모든 배포가 단계와 베이크 타임만큼 느려집니다. AppConfig.Linear20PercentEvery6Minutes는 배포 30분 뒤에 경보 감시 30분을 더 둡니다. Cloudflare는 2019년 장애 뒤 WAF 규칙도 다른 소프트웨어처럼 단계적으로 배포하기로 하면서, 진행 중인 공격에 대응할 전역 긴급 배포는 남겨 두었습니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Config delivery path",
        gloss:
          "The path that sends config values to servers. It runs apart from code deploys and can be faster than them.",
      },
      {
        term: "Global push",
        gloss: "Applies a new config to every server at once.",
      },
      {
        term: "Last known good config",
        gloss:
          "The config a server runs after it passed checks. A server that rejects a new config keeps running this one.",
      },
      {
        term: "Staged rollout",
        gloss:
          "Sends a config to some servers first, waits a bake time, then widens to the next stage.",
      },
      {
        term: "Automatic halt",
        gloss:
          "Stops the push when health metrics turn bad and returns the servers already reached to the previous config.",
      },
    ],
    chapters: [
      {
        keyword: "Config delivery path",
        title: "Send config down a path faster than code",
        scene: SCENES.good,
        body: [
          "A service's behaviour changes with data such as configs, policies and rules, not only with code. This page calls the way those values ship apart from code deploys the **config delivery path**. The Google SRE workbook says that in Google's experience, a majority of incidents are triggered by binary or configuration pushes.",
          "Cloudflare's WAF rules spread worldwide in seconds through its distributed key-value store __Quicksilver__, with a p99 of 2.29 s for a change to reach every machine. Cloudflare's software goes to an internal PoP, then some customers, then the whole network, but WAF rules skipped that process by design to respond to threats quickly.",
          "In this scene the config store sends a new config v2 to 12 servers at once. In this simulation all 12 run v2 within 0.5 s.",
        ],
        note: {
          kind: "limit",
          text: "A fast path spreads a wrong value just as fast. So what happens when a config that breaks the servers goes down this path?",
        },
      },
      {
        keyword: "Global push",
        title: "A bad config reaches everything at once",
        scene: SCENES.global,
        body: [
          "The same path now carries a config that is well-formed but breaks the servers. In a **global push** every server gets the same value at almost the same moment, so they fail together. In this simulation all 12 fail within 0.5 s.",
          "On 2 July 2019 Cloudflare deployed a WAF rule with a regular expression that backtracked enormously, globally. CPUs serving HTTP traffic spiked to nearly 100% across its network, and visitors got 502 errors for 27 minutes. On 12 June 2025 Google Cloud inserted policy data with blank fields into the Spanner tables of __Service Control__; it replicated globally within seconds, and a null pointer crashed the binary.",
        ],
        note: {
          kind: "limit",
          text: "Every server got the same value at the same moment and stopped together. So what if each server checked a config first, and kept running its current one when the new one is wrong?",
        },
      },
      {
        keyword: "Last known good config",
        title: "Reject the bad config and keep the current one",
        scene: SCENES.validated,
        body: [
          "Each server checks a new config against its schema; if it fails, the server rejects it and keeps running its **last known good config**. When Envoy finds invalid resources in an xDS update it sends a NACK with error_detail populated, and its version_info names the most recent valid version it has seen, the previous one. A NACK does not necessarily mean that none of the resources were accepted. For configs read from the filesystem, the last valid configuration continues to apply after a rejected update.",
          "In this scene a config with a blank value goes to all 12 at once, and every server checks it. In this simulation all 12 reject it and keep running v1. In a run recorded with six Python 3.13.18 containers, a config with a blank timeout_ms sent to all six was rejected by all six with 422; they kept their last known good version and no health check failed.",
        ],
        note: {
          kind: "limit",
          text: "A checker catches only the rules it knows. Cloudflare's 2019 regular expression was well-formed, and on 18 November 2025 its Bot Management feature file doubled in size from duplicate rows and went over the proxy's run-time limit of 200 features. If a problem shows only when the config runs, what if it went to a few servers first?",
        },
      },
      {
        keyword: "Staged rollout",
        title: "Widen from a few servers in steps",
        scene: SCENES.waves,
        body: [
          "A **staged rollout** sends a config to some servers first, waits a bake time, then widens to the next stage. An AWS AppConfig deployment strategy sets the share of targets per step (__GrowthFactor__), how it grows (LINEAR or EXPONENTIAL) and the total deployment time. The AWS-recommended AppConfig.Linear20PercentEvery6Minutes deploys to 20% of targets every six minutes over 30 minutes.",
          "In this scene the config goes to 1 server, then 3, then the other 8, 1.4 s apart. Nothing stops the push when the first server fails, so in this simulation all 12 fail about 3 s later. In the recorded run, sending it to 1, 2 and 3 servers 2 s apart with no health check also failed all six.",
          "On 11 April 2016 Google Compute Engine removed an unused IP block from its network configuration. The canary step correctly identified the new configuration as unsafe, but a second bug in the management software did not pass that conclusion back to the push process, so the progressive rollout began. GCE instances in all regions lost external connectivity for 18 minutes.",
        ],
        note: {
          kind: "limit",
          text: "Stages only delay the damage; its scope stays the same. A canary that shows the failure is no use if that signal doesn't stop the push. So what if the push stopped and rolled back on its own as soon as health metrics turned bad?",
        },
      },
      {
        keyword: "Automatic halt",
        title: "Stop and roll back on a health check",
        scene: SCENES.halted,
        body: [
          "An **automatic halt** watches the health of the servers already reached; when it turns bad, it sends no further stage and returns those servers to the previous config. With CloudWatch alarms attached to an environment, AWS AppConfig rolls the configuration back to the previous version automatically if an alarm goes into the ALARM or INSUFFICIENT_DATA state during a deployment. After reaching all targets it keeps watching the alarms for FinalBakeTimeInMinutes. The Google SRE book says automating progressive rollouts, quick and accurate problem detection and safe rollback minimizes the users and operations exposed to bad changes.",
          "This scene adds a health check to the stages of chapter 4. In this simulation the push stops 0.4 s after the first server fails, and that server is back on v1 0.6 s later. At most 1 server fails.",
          "In the recorded run the same config went to 1 server first with a health check every 0.1 s. The first check saw the failure, the push stopped, and that server got the previous config back. The other 5 never received the new config, and no server was failing at the end. Its servers failed the health check as soon as they took the new config, so detection came 2 ms after the push started. A real system that aggregates metrics before an alarm fires detects later, and the servers already reached stay failed until then.",
        ],
        note: {
          kind: "cost",
          text: "Every push gets slower by its stages and bake times. AppConfig.Linear20PercentEvery6Minutes adds 30 minutes of alarm watch after a 30-minute deployment. After its 2019 outage Cloudflare decided to roll out WAF rules in stages like its other software, while keeping the ability to deploy globally in an emergency during active attacks.",
        },
      },
    ],
  },
};
