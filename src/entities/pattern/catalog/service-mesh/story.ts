import type { SceneId } from "@/entities/pattern/catalog/service-mesh/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/service-mesh.tsv
// 기록한 실행: research/verify/service-mesh/run.sh (results.tsv, recordedRuns.ts)

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** A model run, or "run" for the recorded cost. */
  readonly scene: SceneId | "run";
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
        term: "사이드카 프록시",
        gloss:
          "서비스 인스턴스마다 옆에 붙어 그 서비스가 주고받는 요청을 대신 처리하는 별도 프로세스입니다. Istio와 Envoy가 이 방식을 씁니다.",
      },
      {
        term: "컨트롤 플레인",
        gloss:
          "사이드카들(데이터 플레인)에 라우팅 설정과 인증서를 나눠 주는 관리 부분입니다. Istio의 istiod가 그 예입니다.",
      },
      {
        term: "상호 TLS",
        gloss: "양쪽이 모두 인증서를 내밀어 서로를 확인하는 TLS입니다. mTLS라고 줄여 씁니다.",
      },
      {
        term: "재시도 증폭",
        gloss:
          "여러 층이 각자 재시도해, 실패하는 서버가 받는 시도 수가 층마다 곱해지는 현상입니다.",
      },
      {
        term: "앰비언트 모드",
        gloss:
          "파드마다 사이드카를 두지 않고 노드마다 L4 프록시를, 필요하면 네임스페이스마다 L7용 Envoy를 두는 Istio의 배치 방식입니다.",
      },
    ],
    chapters: [
      {
        keyword: "공통 라이브러리",
        title: "서비스마다 재시도 코드 넣기",
        scene: "library",
        body: [
          "서비스 사이 호출의 재시도, [타임아웃](timeout), 암호화는 처음에 각 서비스의 코드나 라이브러리가 맡습니다. 언어가 하나면 라이브러리 하나로 충분합니다. Lyft는 PHP, Python, Node, Go를 함께 쓰면서 관측이 서비스마다 달랐고, 재시도, 서킷 브레이크, [레이트 리밋](rate-limiting), 타임아웃이 다 구현되어 있지 않았다고 설명합니다.",
          "이 장면은 front의 코드가 [재시도](retry)를 두 번까지 합니다. back은 시도 다섯 번에 한 번꼴로 503을 냅니다. 이 시뮬레이션에서 호출 8건이 back에 11번 갔고 그중 3번이 503이었지만, 앱이 본 실패는 0건이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "같은 정책을 언어마다 다시 구현해야 하고, 정책을 바꾸려면 모든 서비스를 다시 배포해야 합니다. 그렇다면 이 일을 서비스 밖의 프로세스에 맡기면 어떨까요?",
        },
      },
      {
        keyword: "사이드카 프록시",
        title: "재시도와 타임아웃을 사이드카로 옮기기",
        scene: "sidecar",
        body: [
          "**사이드카 프록시**는 서비스 인스턴스마다 붙어 그 서비스의 네트워크 일을 대신합니다. Envoy는 모든 애플리케이션 서버 옆에서 도는 별도 프로세스로 설계됐고, 앱은 localhost의 Envoy만 알면 됩니다. Microsoft의 사이드카 패턴 설명도 사이드카가 앱의 언어와 무관하게 같은 기능을 준다고 정리합니다. Istio는 이 사이드카들을 데이터 플레인이라 부르고, 이들에 설정을 나눠 주는 부분을 **컨트롤 플레인**이라 부릅니다.",
          "이 장면은 같은 back 앞에서 front의 코드에서 재시도를 빼고, front의 사이드카가 num_retries 2로 다시 보냅니다. 이 시뮬레이션에서 back은 같은 3번의 503을 냈지만 앱이 본 실패는 0건이었습니다. 컨트롤 플레인 없이 손으로 쓴 Envoy 1.36.4 설정으로 한 머신의 Docker에서 기록했습니다. back이 요청의 약 20%에 503을 낼 때 앱이 직접 부르면 1,000건 중 195건이 실패했고, 사이드카가 재시도하자 5건으로 줄었습니다. 그동안 back은 1,232번 불렸습니다.",
        ],
        note: {
          kind: "limit",
          text: "사이드카끼리의 트래픽도 평문이면 같은 네트워크의 누구든 back을 부를 수 있습니다. 그렇다면 사이드카가 서로를 확인하게 하면 어떨까요?",
        },
      },
      {
        keyword: "상호 TLS",
        title: "사이드카끼리 인증서로 서로 확인하기",
        scene: "mtls",
        body: [
          "**상호 TLS**는 서버뿐 아니라 클라이언트도 인증서를 내밀어 서로를 확인합니다. 메시에서는 사이드카끼리 이 일을 하므로 앱은 평문 HTTP로 localhost만 부릅니다. Istio는 상호 TLS로 서비스 사이 통신을 암호화하고, istiod가 인증 기관 역할을 합니다. Linkerd는 메시 안 파드 사이 TCP에 상호 TLS를 기본으로 켜고, 인증서는 24시간 뒤 만료되며 자동으로 갱신되고, 파드의 ServiceAccount에 묶입니다. 핸드셰이크 과정은 [TLS 핸드셰이크](tls-handshake)에서 다룹니다.",
          '기록한 실행에서 인증서 없이 back 사이드카의 15443 포트에 붙자 "remote error: tls: certificate required"로 끊겼고, 평문 HTTP도 실패했습니다. front의 사이드카를 거친 호출은 200이었고, back 앱은 X-Forwarded-Client-Cert 헤더로 호출자가 URI=spiffe://mesh.local/front임을 받았습니다. 이 실험은 트래픽을 사이드카로 강제로 돌리지 않았으므로 back:8080을 직접 부르면 사이드카를 건너뜁니다.',
        ],
        note: {
          kind: "limit",
          text: "사이드카가 모든 요청을 거치게 되었습니다. 그렇다면 앱을 고치지 않고 요청마다 무슨 일이 있었는지도 셀 수 있지 않을까요?",
        },
      },
      {
        keyword: "사이드카 프록시",
        title: "사이드카가 요청마다 지표 남기기",
        scene: "stats",
        body: [
          "사이드카는 지나가는 요청을 모두 보므로 앱 코드 없이 지표를 남깁니다. Istio는 서비스 코드를 거의 바꾸지 않고 클러스터 안 모든 트래픽의 지표, 로그, 트레이스를 자동으로 얻는다고 설명합니다. Lyft는 Envoy로 서비스 사이 빈틈 없이 트레이스를 100% 모았다고 밝혔습니다. 요청 하나를 여러 서비스에 걸쳐 따라가는 방법은 [분산 트레이싱](distributed-tracing)에서 다룹니다.",
          "Envoy는 클러스터마다 upstream_rq_retry(재시도 수)와 upstream_rq_retry_success(재시도 성공 수) 같은 카운터를 둡니다. 이 시뮬레이션에서 호출 8건에 시도 11번, 재시도 3번이 세어졌습니다. 기록한 실행에서 front 사이드카의 카운터는 upstream_rq_total 1,232, upstream_rq_retry 232, upstream_rq_retry_success 192였습니다.",
        ],
        note: {
          kind: "limit",
          text: "재시도 설정이 앱 밖으로 나오자, 앱의 재시도와 사이드카의 재시도가 서로를 모른 채 함께 돌 수 있습니다. 그렇다면 back이 완전히 멈추면 어떻게 될까요?",
        },
      },
      {
        keyword: "재시도 증폭",
        title: "앱과 사이드카의 재시도가 곱해지는 문제",
        scene: "amplify",
        body: [
          "Istio는 HTTP 요청을 기본으로 두 번 재시도하고, 앱의 재시도와 메시의 재시도가 서로 독립적으로 돌아 충돌할 수 있다고 경고합니다. 층마다 재시도하면 실패하는 서버가 받는 시도 수는 (1 + 앱 재시도) × (1 + 사이드카 재시도)로 곱해집니다. 이것이 **재시도 증폭**이고, 장애 중의 서버에 부하를 더하는 [재시도 폭주](retry-storm)로 이어집니다.",
          "이 장면은 앱과 사이드카가 각각 두 번 재시도하고 back이 늘 503을 냅니다. 이 시뮬레이션에서 호출 1건이 back에 9번 갔습니다. 기록한 실행에서 back이 늘 503일 때 호출 100건은 앱만 재시도하면 300번, 사이드카만 재시도하면 300번, 둘 다 재시도하면 900번 back에 닿았습니다. Envoy의 route timeout은 모든 재시도를 포함해 재시도와 타임아웃이 함께 불어나는 것을 막습니다. 기록한 실행에서 back이 2초 걸릴 때 사이드카는 시도마다 0.3초에 끊고 세 번 보낸 뒤 958ms에 504를 돌려줬습니다. 재시도는 한 층에만 두는 편이 안전합니다.",
        ],
        note: {
          kind: "cost",
          text: "정책이 사이드카 설정에 있으면 앱 개발자는 재시도가 몇 번 일어나는지 코드에서 볼 수 없습니다. 그리고 모든 요청이 사이드카 두 개를 더 지납니다. 그 비용은 얼마일까요?",
        },
      },
      {
        keyword: "앰비언트 모드",
        title: "사이드카 두 개의 지연과 메모리 재기",
        scene: "run",
        body: [
          "모든 호출은 호출하는 쪽과 받는 쪽의 사이드카를 한 번씩 더 지납니다. 기록한 실행에서 같은 GET을 2,000번 보내자 p50이 직접 호출 0.096ms, 사이드카 두 개와 mTLS를 거치면 0.342ms였고, 다시 돌렸을 때는 0.089ms와 0.303ms였습니다. 사이드카 하나는 메모리를 15.66MiB 썼고, 옆의 Go 앱은 7.434MiB였습니다. 한 머신에서 잰 로컬 값이라 운영 환경의 값으로 읽으면 안 됩니다.",
          "Microsoft는 사이드카가 지연을 더하고, 앱이 작으면 인스턴스마다 둔 사이드카의 자원이 격리의 이득보다 클 수 있다고 설명합니다. Istio는 사이드카 대신 노드마다 L4 프록시를 두고, L7 기능이 필요할 때만 네임스페이스마다 Envoy를 두는 **앰비언트 모드**도 제공합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Sidecar proxy",
        gloss:
          "A separate process attached to each service instance that handles the requests the service sends and receives; Istio and Envoy work this way.",
      },
      {
        term: "Control plane",
        gloss:
          "The part that manages and configures the sidecars (the data plane), handing out routing configuration and certificates; Istio's istiod is one.",
      },
      {
        term: "Mutual TLS",
        gloss: "TLS in which both sides present certificates and check each other; mTLS for short.",
      },
      {
        term: "Retry amplification",
        gloss:
          "Several layers each retrying, so the attempts a failing server receives multiply layer by layer.",
      },
      {
        term: "Ambient mode",
        gloss:
          "Istio's deployment that uses a per-node Layer 4 proxy, and optionally a per-namespace Envoy for Layer 7, instead of a sidecar per pod.",
      },
    ],
    chapters: [
      {
        keyword: "Shared library",
        title: "Put retry code in every service",
        scene: "library",
        body: [
          "Retries, [timeouts](timeout) and encryption between services start out in each service's code or libraries. With one language, one library is enough. Lyft describes running PHP, Python, Node and Go, with observability that differed between services and retries, circuit breaking, [rate limiting](rate-limiting) and timeouts not fully implemented.",
          "In this scene front's code does up to two [retries](retry). back answers about one attempt in five with a 503. In this simulation eight calls reached back 11 times, 3 of them 503, and the app saw no failures.",
        ],
        note: {
          kind: "limit",
          text: "The same policy has to be written again in every language, and changing it means redeploying every service. So what if a process outside the service did this work?",
        },
      },
      {
        keyword: "Sidecar proxy",
        title: "Move retries and timeouts into a sidecar",
        scene: "sidecar",
        body: [
          "A **sidecar proxy** is attached to each service instance and does its network work. Envoy is designed as a self-contained process that runs alongside every application server, and the app only needs to know about the local Envoy. Microsoft's description of the sidecar pattern also notes that one sidecar gives the same features to applications in different languages. Istio calls these sidecars the data plane, and the part that manages and configures them the **control plane**.",
          "In this scene, with the same back, front's code no longer retries; front's sidecar sends again with num_retries 2. In this simulation back gave the same three 503s, and the app saw no failures. The recorded runs used a hand-written Envoy 1.36.4 config with no control plane, in Docker on one machine. With back failing about 20% of requests, the app calling directly saw 195 of 1,000 calls fail; with the sidecar retrying, 5. back was called 1,232 times.",
        ],
        note: {
          kind: "limit",
          text: "If traffic between sidecars is plain text, anyone on the network can call back. So what if the sidecars checked each other?",
        },
      },
      {
        keyword: "Mutual TLS",
        title: "Sidecars check each other with certificates",
        scene: "mtls",
        body: [
          "With **mutual TLS** the client presents a certificate as well as the server, and each checks the other. In a mesh the sidecars do this, so the app calls localhost over plain HTTP. Istio provides secure service-to-service communication with mutual TLS encryption, and istiod acts as the certificate authority. Linkerd enables mutual TLS by default for TCP traffic between meshed pods; its certificates expire after 24 hours, are rotated automatically and are bound to the pod's ServiceAccount. The handshake itself is covered in [TLS handshake](tls-handshake).",
          "In the recorded run, connecting to back's sidecar on port 15443 without a certificate ended with \"remote error: tls: certificate required\", and plain HTTP failed too. A call through front's sidecar got a 200, and the back app learned from the X-Forwarded-Client-Cert header that the caller was URI=spiffe://mesh.local/front. This lab did not force traffic into the sidecars, so calling back:8080 directly skips them.",
        ],
        note: {
          kind: "limit",
          text: "Every request now passes a sidecar. So could the sidecar also count what happened to each request, without changing the app?",
        },
      },
      {
        keyword: "Sidecar proxy",
        title: "The sidecar keeps metrics per request",
        scene: "stats",
        body: [
          "A sidecar sees every request passing through, so it can keep metrics without app code. Istio describes automatic metrics, logs and traces for all traffic within a cluster, with few or no service code changes. Lyft reported 100% trace coverage without any gaps between services with Envoy. Following one request across many services is covered in [distributed tracing](distributed-tracing).",
          "Envoy keeps counters per cluster such as upstream_rq_retry (total request retries) and upstream_rq_retry_success (total request retry successes). In this simulation eight calls counted 11 attempts and 3 retries. In the recorded run front's sidecar counted upstream_rq_total 1,232, upstream_rq_retry 232 and upstream_rq_retry_success 192.",
        ],
        note: {
          kind: "limit",
          text: "With retries configured outside the app, the app's retries and the sidecar's can run together, each unaware of the other. So what happens when back stops completely?",
        },
      },
      {
        keyword: "Retry amplification",
        title: "App and sidecar retries multiply",
        scene: "amplify",
        body: [
          "Istio's default retry behavior for HTTP requests is to retry twice, and Istio warns that application retries and mesh retries work independently and might conflict. When every layer retries, the attempts a failing server receives multiply: (1 + app retries) × (1 + sidecar retries). This is **retry amplification**, and it leads to a [retry storm](retry-storm) that adds load to a server already failing.",
          "In this scene the app and the sidecar each retry twice and back always answers 503. In this simulation one call reached back 9 times. In the recorded run with back always failing, 100 calls reached back 300 times with only the app retrying, 300 times with only the sidecar retrying, and 900 times with both. Envoy's route timeout includes all retries, to avoid an exponential retry and timeout explosion. In the recorded run, with back taking 2 s, the sidecar cut each attempt at 0.3 s, sent three, and returned a 504 after 958 ms. Keeping retries in one layer is safer.",
        ],
        note: {
          kind: "cost",
          text: "With the policy in sidecar config, app developers cannot see in their code how many retries happen. And every request now passes two more processes. What does that cost?",
        },
      },
      {
        keyword: "Ambient mode",
        title: "Measure the latency and memory of two sidecars",
        scene: "run",
        body: [
          "Every call passes one more process on the calling side and one on the receiving side. In the recorded run, 2,000 identical GETs had a p50 of 0.096 ms called directly and 0.342 ms through two sidecars with mTLS, and 0.089 ms and 0.303 ms on a second run. One sidecar used 15.66 MiB of memory, next to 7.434 MiB for the Go app. These are local values from one machine, not production figures.",
          "Microsoft notes that sidecars add overhead, especially latency, and that for a small application the resource cost of a sidecar per instance might outweigh the isolation benefits. Istio also offers **ambient mode**, which uses a per-node Layer 4 proxy and optionally a per-namespace Envoy proxy for Layer 7 features instead of sidecars.",
        ],
      },
    ],
  },
};
