import type { SceneId } from "@/entities/pattern/catalog/rolling-update/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/rolling-update.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/rolling-update에서 한 머신으로 기록한 로컬 실행입니다
// (14코어 호스트의 colima VM 4 vCPU 안 k3s v1.34.2, Go 1.26 앱 파드 4개).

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
        term: "Recreate 전략",
        gloss: "Deployment가 새 파드를 만들기 전에 옛 파드를 모두 지우는 배포 전략입니다.",
      },
      {
        term: "maxUnavailable",
        gloss: "롤링 업데이트 중 원하는 파드 수보다 모자라도 되는 파드 수입니다.",
      },
      {
        term: "maxSurge",
        gloss: "롤링 업데이트 중 원하는 파드 수보다 더 띄워도 되는 파드 수입니다.",
      },
      {
        term: "레디니스 프로브",
        gloss:
          "파드가 요청을 받을 준비가 됐는지 kubelet이 묻는 검사입니다. 실패하는 동안 파드는 Service의 엔드포인트에서 빠집니다.",
        slug: "liveness-readiness",
      },
      {
        term: "preStop 훅",
        gloss:
          "kubelet이 컨테이너에 TERM 신호를 보내기 전에 실행하는 훅입니다. 끝나야 신호를 보냅니다.",
      },
      {
        term: "버전 혼재",
        gloss:
          "롤링 업데이트 동안 옛 버전과 새 버전 파드가 같은 Service 뒤에서 함께 요청을 받는 상태입니다.",
      },
    ],
    chapters: [
      {
        keyword: "Recreate 전략",
        title: "옛 파드를 모두 지우고 새 파드 띄우기",
        scene: "recreate",
        body: [
          "Kubernetes Deployment의 전략에는 Recreate와 RollingUpdate가 있습니다. **Recreate 전략**은 새 파드를 만들기 전에 옛 파드를 모두 지웁니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. k3s 안에서 파드 4개짜리 Deployment에 초당 325건을 보내고, 3초에 v2를 배포했습니다. 준비된 파드는 3초부터 7초까지 0개였고, 그동안 요청 1,232건이 연결 거부나 503으로 실패했습니다.",
          "장면의 노란 막대는 시간 초과이고, 이 실행에서는 285건이었습니다. 배포하지 않고 Service 밖의 다른 Deployment만 늘리고 줄인 대조 실행에서도 시간 초과가 30건 나왔고, 그중 6건은 첫 조정 전에 났습니다. 이 머신에서 배포 없이도 시간 초과가 났고 원인은 확인하지 못했으므로, 이 페이지는 시간 초과를 실패 수와 따로 세어 함께 적습니다.",
        ],
        note: {
          kind: "limit",
          text: "옛 파드가 모두 내려간 뒤 새 파드가 뜰 때까지 요청을 받을 파드가 없습니다. 한 번에 일부만 빼고 바꾸면 어떨까요? 몇 개까지 빼도 되는지 정하는 값이 **maxUnavailable**입니다.",
        },
      },
      {
        keyword: "maxUnavailable",
        title: "옛 파드를 하나씩 빼면서 바꾸기",
        scene: "unavailable",
        body: [
          "Deployment의 기본 전략은 **롤링 업데이트**입니다. 파드를 조금씩 새 파드로 바꿔 중단 없이 업데이트합니다. **maxUnavailable**은 바꾸는 동안 원하는 수보다 모자라도 되는 파드 수이고, maxSurge는 더 띄워도 되는 파드 수입니다. 둘 다 기본값은 25%이고, 퍼센트는 maxUnavailable은 내림, maxSurge는 올림으로 파드 수가 됩니다. 둘 다 0일 수는 없습니다.",
          "maxSurge 0, maxUnavailable 1로 같은 부하를 보냈습니다. 준비된 파드는 3개 아래로 내려가지 않았고 연결 거부도 없었습니다. 다만 파드 하나가 초당 약 100건을 처리하는데 3개가 325건을 받자 대기가 생겼습니다. 바꾸는 동안 p99는 537ms로 바꾸기 전 82ms보다 크게 늘었고, 75건은 빈 슬롯을 500ms 안에 얻지 못해 503을 받았습니다.",
        ],
        note: {
          kind: "cost",
          text: "빠진 파드의 몫을 남은 파드가 나눠 받습니다. 용량에 여유가 없으면 대기와 거절이 생깁니다. 옛 파드를 빼기 전에 새 파드를 먼저 띄우면 어떨까요? 그 수가 **maxSurge**입니다.",
        },
      },
      {
        keyword: "maxSurge",
        title: "새 파드를 먼저 더 띄우고 바꾸기",
        scene: "surge",
        body: [
          "**maxSurge**는 원하는 파드 수보다 더 띄워도 되는 수입니다. Kubernetes 문서는 기본값이면 파드 수가 원하는 수의 75%에서 125% 사이에 있고, replicas 4개 Deployment라면 3개에서 5개 사이라고 설명합니다.",
          "maxUnavailable 0에 maxSurge를 1, 2, 100%로 바꿔 보았습니다. 세 경우 모두 준비된 파드는 4개 아래로 내려가지 않았고, 시간 초과 말고 다른 실패는 없었습니다. 시간 초과는 각각 2건, 141건, 0건이었습니다. 실행마다 한 번씩만 쟀으므로 이 차이로 maxSurge의 영향을 판단할 수는 없습니다. 대신 maxSurge가 클수록 파드가 더 많이 떠 있었고 빨리 끝났습니다. maxSurge 1은 파드가 최대 5개에 12.2초, 2는 6개에 6.2초, 100%는 8개에 3.3초가 걸렸습니다.",
        ],
        note: {
          kind: "limit",
          text: "Deployment는 새 파드가 준비되기 전에는 옛 파드를 지우지 않습니다. 그런데 준비됐는지는 무엇으로 알까요? 새 파드가 뜨자마자 요청을 받으면 어떻게 될까요?",
        },
      },
      {
        keyword: "레디니스 프로브",
        title: "준비된 파드에만 요청 보내기",
        scene: "readiness",
        body: [
          "이 앱의 v2는 뜬 뒤 2초 동안 warm-up을 하고, 그동안 요청에 503을 냅니다. **레디니스 프로브**가 실패하는 동안 EndpointSlice 컨트롤러는 그 파드의 IP를 Service에서 뺍니다. Kubernetes 튜토리얼도 Service는 요청을 처리할 수 있는 파드에만 트래픽을 보낸다고 설명합니다.",
          "같은 maxSurge 1, maxUnavailable 0에서 레디니스 프로브를 빼자 Deployment는 컨테이너가 뜨자마자 파드를 준비됐다고 보고 다음 옛 파드를 지웠습니다. 교체는 4.2초 만에 끝났지만 warm-up 중인 v2 파드가 요청 423건에 503을 냈습니다. 프로브가 있는 실행은 503이 0건, 시간 초과가 2건이었습니다. 준비된 뒤 얼마나 더 지켜볼지는 minReadySeconds로 정하며, 기본값 0은 준비되는 즉시 사용 가능으로 칩니다.",
        ],
        note: {
          kind: "limit",
          text: "새 파드는 준비된 뒤에 요청을 받습니다. 그럼 옛 파드는 언제 요청을 그만 받을까요? 지워지는 순간에 처리 중인 요청은 어떻게 될까요?",
        },
      },
      {
        keyword: "preStop 훅",
        title: "엔드포인트에서 빠진 뒤에 종료하기",
        scene: "shutdown",
        body: [
          "파드를 지우면 kubelet은 preStop 훅을 실행한 뒤 컨테이너에 TERM 신호를 보냅니다. 같은 때에 컨트롤 플레인은 파드를 EndpointSlice에서 빼기 시작합니다. 두 일이 함께 일어나므로, 신호를 받은 뒤에도 잠시 새 요청이 올 수 있습니다.",
          "300ms 걸리는 POST를 초당 200건 보내며 세 가지 앱을 바꿔 보았습니다. TERM 신호에 바로 종료하는 앱은 신호를 받을 때 파드마다 8개에서 19개의 요청을 처리 중이었고, 연결 끊김 50건과 연결 거부 11건이 났습니다. http.Server.Shutdown으로 [정상 종료](graceful-shutdown)하는 앱은 처리 중인 요청을 끝냈지만 리스너를 먼저 닫아, 아직 엔드포인트에 남은 동안 온 연결 85건을 거부했습니다. **preStop 훅**으로 5초를 기다린 뒤 정상 종료하자 신호를 받을 때 처리 중인 요청이 0개였고, 시간 초과 30건 말고 다른 실패는 없었습니다. 시간 초과는 세 앱에서 각각 143건, 135건, 30건이었습니다. terminationGracePeriodSeconds 기본값 30초 안에 preStop과 종료가 모두 끝나야 합니다.",
        ],
        note: {
          kind: "limit",
          text: "교체하는 동안에는 v1과 v2 파드가 같은 Service 뒤에서 함께 요청을 받습니다. 한 사용자의 요청이 두 버전을 오가면 어떻게 될까요?",
        },
      },
      {
        keyword: "버전 혼재",
        title: "두 버전이 함께 도는 동안 서로 읽게 하기",
        scene: "mixed",
        body: [
          "v2는 새 형식의 토큰을 발급하고, v1은 그 토큰을 읽지 못해 400으로 거절합니다. 초당 100번 토큰을 받고 바로 그 토큰으로 다른 요청을 보냈습니다. 요청마다 새 연결이라 두 요청이 다른 파드로 갈 수 있습니다.",
          "**버전 혼재** 구간은 9.1초였고, 2,000쌍 중 196쌍이 v2의 토큰을 v1이 받아 400으로 실패했습니다. AWS는 분산 시스템에서 쓰는 쪽과 읽는 쪽이 다른 버전일 수 있어 데이터를 읽지 못할 수 있다고 적습니다. 그래서 새 형식을 읽는 준비 단계를 모든 서버에 먼저 배포하고, 그 뒤에 새 형식으로 쓰는 2단계 배포를 씁니다. 스키마라면 먼저 넓히고 옛 버전이 사라진 뒤 줄이는 [확장 후 축소](expand-contract)가 같은 방법입니다. 한 번에 모두 바꿔 버전이 섞이지 않게 하려면 [블루-그린 배포](blue-green)를 씁니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Recreate strategy",
        gloss: "A Deployment strategy that deletes every old Pod before it creates new ones.",
      },
      {
        term: "maxUnavailable",
        gloss: "How many Pods a rolling update may run below the desired number.",
      },
      {
        term: "maxSurge",
        gloss: "How many Pods a rolling update may run above the desired number.",
      },
      {
        term: "Readiness probe",
        gloss:
          "The check the kubelet runs to ask whether a Pod can take requests. While it fails, the Pod is left out of the Service's endpoints.",
        slug: "liveness-readiness",
      },
      {
        term: "preStop hook",
        gloss:
          "A hook the kubelet runs before it sends TERM to the container. The signal waits until it finishes.",
      },
      {
        term: "Version mix",
        gloss:
          "The state during a rolling update when old and new Pods take requests behind the same Service.",
      },
    ],
    chapters: [
      {
        keyword: "Recreate strategy",
        title: "Delete every old Pod, then start the new ones",
        scene: "recreate",
        body: [
          "A Kubernetes Deployment has two strategies, Recreate and RollingUpdate. The **Recreate strategy** deletes every old Pod before it creates new ones.",
          "This scene is a local run recorded on one machine. Inside k3s, a Deployment of 4 Pods took 325 requests per second, and v2 was applied at 3 s. No Pod was ready from 3 s to 7 s, and 1,232 requests failed with a refused connection or a 503.",
          "The amber bars are timeouts, 285 in this run. A control run that applied nothing and only scaled another Deployment outside the Service also had 30 timeouts, 6 of them before the first scaling step. Timeouts happened on this machine without a deployment, and their cause was not found, so this page counts them apart from the failures and gives both.",
        ],
        note: {
          kind: "limit",
          text: "Between the last old Pod going and the first new one being ready, nothing takes requests. What if only some Pods were taken out at a time? The number allowed out is **maxUnavailable**.",
        },
      },
      {
        keyword: "maxUnavailable",
        title: "Take old Pods out one at a time",
        scene: "unavailable",
        body: [
          "A Deployment's default strategy is the **rolling update**: it replaces Pods with new ones a few at a time, with no downtime. **maxUnavailable** is how many Pods may be missing from the desired number during the update, and maxSurge how many may be added. Both default to 25%; maxUnavailable rounds down and maxSurge rounds up. They cannot both be 0.",
          "With maxSurge 0 and maxUnavailable 1 under the same load, ready Pods never fell below 3 and no connection was refused. But each Pod handles about 100 requests per second, and 3 Pods taking 325 queued. p99 rose to 537 ms during the rollout from 82 ms before, and 75 requests got a 503 because no slot freed within 500 ms.",
        ],
        note: {
          kind: "cost",
          text: "The Pods left take the missing Pod's share. Without spare capacity, requests wait and get turned away. What if new Pods started before old ones left? That number is **maxSurge**.",
        },
      },
      {
        keyword: "maxSurge",
        title: "Start extra new Pods first",
        scene: "surge",
        body: [
          "**maxSurge** is how many Pods may run above the desired number. The Kubernetes docs say that with the defaults the Pods stay between 75% and 125% of the desired number, so between 3 and 5 for a Deployment of 4 replicas.",
          "With maxUnavailable 0, maxSurge was set to 1, 2 and 100%. In all three, ready Pods never fell below 4, and nothing failed but timeouts: 2, 141 and 0. Each setting ran once, so the difference says nothing about maxSurge. A larger maxSurge ran more Pods and finished sooner: maxSurge 1 peaked at 5 Pods and took 12.2 s, 2 at 6 Pods and 6.2 s, 100% at 8 Pods and 3.3 s.",
        ],
        note: {
          kind: "limit",
          text: "The Deployment does not delete an old Pod until a new one is ready. But how does it know a Pod is ready? What happens if a new Pod takes requests as soon as it starts?",
        },
      },
      {
        keyword: "Readiness probe",
        title: "Send requests only to ready Pods",
        scene: "readiness",
        body: [
          "This app's v2 warms up for 2 s after it starts and answers 503 meanwhile. While a **readiness probe** fails, the EndpointSlice controller removes the Pod's IP from the Service. The Kubernetes tutorial also says the Service sends traffic only to Pods that can handle requests.",
          "With the same maxSurge 1 and maxUnavailable 0 but no readiness probe, the Deployment counted each Pod ready as soon as its container started and deleted the next old Pod. The rollout finished in 4.2 s, but v2 Pods still warming up answered 423 requests with 503. The run with the probe had 0 503s and 2 timeouts. minReadySeconds sets how long to watch a ready Pod; the default 0 counts it available as soon as it is ready.",
        ],
        note: {
          kind: "limit",
          text: "New Pods take requests once they are ready. When do old Pods stop taking them? What happens to requests in progress when a Pod is deleted?",
        },
      },
      {
        keyword: "preStop hook",
        title: "Shut down after leaving the endpoints",
        scene: "shutdown",
        body: [
          "When a Pod is deleted, the kubelet runs the preStop hook and then sends TERM to the container. At the same time the control plane starts removing the Pod from EndpointSlices. Because both happen together, new requests can still arrive for a moment after the signal.",
          "Three apps took 200 POST requests per second of 300 ms each. The app that exits at TERM had 8 to 19 requests in progress per Pod when the signal came, and 50 connections were reset and 11 refused. The app that shuts down gracefully with http.Server.Shutdown finished its requests but closed its listener first, and refused 85 connections that came while it was still in the endpoints. Waiting 5 s in a **preStop hook** before the [graceful shutdown](graceful-shutdown) left 0 requests in progress at the signal, and nothing failed but 30 timeouts. The three apps had 143, 135 and 30 timeouts. preStop and shutdown together must finish within terminationGracePeriodSeconds, 30 s by default.",
        ],
        note: {
          kind: "limit",
          text: "During the rollout, v1 and v2 Pods take requests behind the same Service. What if one user's requests go back and forth between the two versions?",
        },
      },
      {
        keyword: "Version mix",
        title: "Let both versions read each other while they run together",
        scene: "mixed",
        body: [
          "v2 issues tokens in a new format, and v1 cannot read them and answers 400. 100 times a second, a client got a token and used it in another request at once. Each request opened a new connection, so the two could reach different Pods.",
          "The **version mix** lasted 9.1 s, and 196 of 2,000 pairs failed with a 400 because v1 got a v2 token. AWS writes that in a distributed system the writer and the reader can run different versions and fail to read the data. So they deploy a prepare phase that reads the new format to every server first, and only then start writing it: a two-phase deployment. For a schema, [expand and contract](expand-contract) does the same: widen first, narrow after the old version is gone. To switch everything at once so versions never mix, use [Blue-Green Deployment](blue-green).",
        ],
      },
    ],
  },
};
