import type { SceneId } from "@/entities/pattern/catalog/liveness-readiness/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/liveness-readiness.tsv (guide.ts와 같은 주장만 씁니다)
// 모든 장면은 research/verify/liveness-readiness에서 k3s v1.34.2로 기록한 실행을 다시 그립니다.

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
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
        term: "헬스 체크",
        gloss: "정해진 간격으로 인스턴스의 엔드포인트를 물어 상태를 확인하는 검사입니다.",
        slug: "health-check",
      },
      {
        term: "라이브니스 프로브",
        gloss: "연속으로 실패하면 kubelet이 컨테이너를 재시작하는 프로브입니다.",
      },
      {
        term: "레디니스 프로브",
        gloss:
          "실패하면 파드를 Service의 EndpointSlice에서 빼지만 컨테이너는 재시작하지 않는 프로브입니다.",
      },
      {
        term: "스타트업 프로브",
        gloss: "성공할 때까지 라이브니스와 레디니스 프로브를 실행하지 않게 하는 프로브입니다.",
      },
      {
        term: "CrashLoopBackOff",
        gloss:
          "컨테이너가 거듭 재시작될 때 kubelet이 다음 재시작까지 기다리는 상태입니다. 기다리는 시간은 지수적으로 늘어납니다.",
      },
    ],
    chapters: [
      {
        keyword: "라이브니스 프로브",
        title: "멈춘 컨테이너 재시작하기",
        scene: "hang",
        body: [
          "프로브는 kubelet이 컨테이너에 주기적으로 하는 진단입니다. 정해진 간격으로 엔드포인트를 묻는 **헬스 체크**의 한 형태이고, Kubernetes는 그 결과로 컨테이너를 재시작하거나 준비되지 않은 컨테이너에 트래픽을 보내지 않습니다.",
          "**라이브니스 프로브**는 컨테이너를 언제 재시작할지 정합니다. Kubernetes 문서는 앱이 돌고 있지만 진행하지 못하는 [교착 상태](deadlock)를 예로 듭니다. failureThreshold(기본 3)번 연속 실패하면 kubelet이 컨테이너를 재시작하고, timeoutSeconds(기본 1초) 안에 답이 없어도 실패로 셉니다.",
          "이 장면은 k3s v1.34.2에서 시작 15초 뒤부터 /livez에 답하지 않는 앱의 기록입니다. 프로브는 1초마다 묻습니다. /readyz는 계속 200으로 답해 그동안 파드는 Ready였습니다. 답이 없는 첫 /livez 뒤 3.20초에 새 컨테이너가 시작했습니다.",
        ],
        note: {
          kind: "limit",
          text: "재시작이 답이 아닌 경우도 있습니다. Kubernetes 문서는 큰 데이터를 읽는 중이거나 외부 서비스에 기대는 앱처럼 잠시 요청을 처리할 수 없을 때는 앱을 죽이지 않되 요청도 보내지 않기를 원한다고 설명합니다. 재시작 없이 트래픽만 끊을 수는 없을까요?",
        },
      },
      {
        keyword: "레디니스 프로브",
        title: "재시작 없이 트래픽에서만 빼기",
        scene: "blip",
        body: [
          "**레디니스 프로브**는 컨테이너가 트래픽을 받을 준비가 됐는지 정합니다. 실패하면 EndpointSlice 컨트롤러가 그 파드의 IP를 파드에 맞는 모든 Service의 EndpointSlice에서 뺍니다. kubelet은 컨테이너를 계속 돌리며 프로브도 계속 실행하고, 레디니스 프로브는 컨테이너의 수명 내내 돕니다.",
          "이 장면의 앱은 시작 15초 뒤부터 10초 동안 /readyz에 503을 돌려줍니다. 첫 실패 뒤 2.03초에 파드가 EndpointSlice에서 빠졌습니다. /readyz가 다시 200을 돌려주자 파드는 엔드포인트로 돌아왔고, 재시작은 0번이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "라이브니스 프로브는 레디니스 프로브가 성공하기를 기다리지 않습니다. Kubernetes 문서는 컨테이너가 initialDelaySeconds + failureThreshold × periodSeconds보다 오래 걸려 시작한다면 따로 대비하라고 권합니다. 시작이 느린 앱은 어떻게 기다려 줄까요?",
        },
      },
      {
        keyword: "스타트업 프로브",
        title: "느린 시작 기다려 주기",
        scene: "startup",
        body: [
          "**스타트업 프로브**가 있으면 Kubernetes는 그것이 성공할 때까지 라이브니스와 레디니스 프로브를 실행하지 않습니다. 문서는 라이브니스 프로브와 같은 엔드포인트를 검사하고, failureThreshold × periodSeconds가 가장 늦은 시작 시간을 덮게 하라고 권합니다. 그 안에 성공하지 못하면 kubelet이 컨테이너를 죽입니다.",
          "이 장면의 앱은 시작에 30초가 걸립니다. 위 줄은 라이브니스 프로브(2초 간격, 3번 실패)만 둔 파드입니다. 첫 컨테이너는 시작 4.78초 뒤 재시작이 결정됐고, 100초 동안 4번 재시작하며 한 번도 Ready가 되지 못했습니다. 처음 두 재시작은 바로 일어났지만 세 번째는 12.45초, 네 번째는 25.47초를 기다렸습니다(**CrashLoopBackOff**). 문서는 첫 재시작은 바로 하고, 그 뒤 대기를 10초, 20초, 40초처럼 늘려 300초에서 멈춘다고 설명합니다.",
          "아래 줄은 failureThreshold 20인 스타트업 프로브를 더한 파드입니다. 재시작 없이 적용 뒤 32.52초에 Ready가 됐습니다.",
        ],
        note: {
          kind: "cost",
          text: "스타트업 프로브의 예산 동안은 시작 중에 멈춘 컨테이너도 기다립니다. 이 설정에서는 최대 40초입니다. 그렇다면 라이브니스 프로브는 무엇까지 검사해야 할까요? 의존성까지 확인하면 어떻게 될까요?",
        },
      },
      {
        keyword: "라이브니스 프로브",
        title: "의존성은 라이브니스에 넣지 않기",
        scene: "dependency",
        body: [
          "Kubernetes 문서는 라이브니스 프로브가 교착 상태처럼 복구할 수 없는 실패만 가리켜야 하고, 잘못 구현하면 [연쇄 장애](cascading-failure)로 이어진다고 경고합니다. 앱이 백엔드에 강하게 의존한다면 라이브니스 프로브는 앱 자체만, 레디니스 프로브는 필요한 백엔드까지 확인하라고 권합니다. Spring Boot 문서도 라이브니스 프로브가 외부 시스템에 기대면 DB 하나의 장애로 Kubernetes가 모든 인스턴스를 재시작할 수 있다고 설명합니다.",
          "이 장면은 파드 3개짜리 디플로이먼트 둘을 같은 의존성에 붙이고, 0초에 의존성을 0개로 줄였다가 40.22초에 되돌린 기록입니다. 라이브니스까지 의존성을 확인한 쪽은 파드마다 4번, 모두 12번 재시작했고, 레디니스만 확인한 쪽은 재시작이 없었습니다. 세 파드가 모두 엔드포인트에서 빠진 시점은 4.93초와 5.89초였고, 의존성이 돌아온 뒤 3.95초와 3.68초에 다시 모두 들어왔습니다. 재시작은 트래픽을 더 빨리 돌려주지 못했습니다.",
        ],
        note: {
          kind: "cost",
          text: "레디니스 프로브가 공유 의존성을 확인해도 모든 파드가 함께 빠집니다. 이 기록에서 레디니스만 확인한 쪽도 38초 동안 받을 파드가 없었습니다. Henning Jacobs는 레디니스 프로브도 같은 앱의 다른 파드를 포함한 외부 의존성에 기대지 말라고 권합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Health check",
        gloss: "A check that asks an instance's endpoint at a set interval to learn its state.",
        slug: "health-check",
      },
      {
        term: "Liveness probe",
        gloss: "A probe whose failures in a row make the kubelet restart the container.",
      },
      {
        term: "Readiness probe",
        gloss:
          "A probe whose failure takes the Pod out of its Services' EndpointSlices without restarting the container.",
      },
      {
        term: "Startup probe",
        gloss: "A probe that keeps liveness and readiness probes from running until it succeeds.",
      },
      {
        term: "CrashLoopBackOff",
        gloss:
          "The state in which the kubelet waits before restarting a container that keeps restarting. The wait grows exponentially.",
      },
    ],
    chapters: [
      {
        keyword: "Liveness probe",
        title: "Restart a stuck container",
        scene: "hang",
        body: [
          "A probe is a diagnostic the kubelet performs periodically on a container. It is a form of **health check** that asks an endpoint at a set interval, and based on the results Kubernetes restarts containers or stops sending traffic to containers that are not ready.",
          "A **liveness probe** determines when to restart a container. The Kubernetes docs give a [deadlock](deadlock) as the example, where an application is running but unable to make progress. After failureThreshold (3 by default) failures in a row the kubelet restarts the container, and no answer within timeoutSeconds (1 s by default) counts as a failure.",
          "This scene records, on k3s v1.34.2, an app that stops answering /livez 15 s after it starts. The probe asks every second. /readyz kept answering 200, so the Pod stayed Ready meanwhile. A new container started 3.20 s after the first unanswered /livez.",
        ],
        note: {
          kind: "limit",
          text: "Restarting is not always the answer. The Kubernetes docs say that when an app is temporarily unable to serve, for example while loading large data or depending on external services, you don't want to kill it, but you don't want to send it requests either. Can traffic be cut without a restart?",
        },
      },
      {
        keyword: "Readiness probe",
        title: "Take it out of traffic without a restart",
        scene: "blip",
        body: [
          "A **readiness probe** determines when a container is ready to accept traffic. When it fails, the EndpointSlice controller removes the Pod's IP address from the EndpointSlices of all Services that match the Pod. The kubelet keeps the container running and keeps probing, and readiness probes run during the container's whole lifecycle.",
          "The app in this scene answers /readyz with 503 for 10 s starting 15 s after it starts. The Pod left the EndpointSlice 2.03 s after the first failure. Once /readyz answered 200 again, the Pod came back into the endpoints, with 0 restarts.",
        ],
        note: {
          kind: "limit",
          text: "Liveness probes do not wait for readiness probes to succeed. The Kubernetes docs say to plan for a container that usually starts in more than initialDelaySeconds + failureThreshold × periodSeconds. How do you wait for an app that starts slowly?",
        },
      },
      {
        keyword: "Startup probe",
        title: "Wait for a slow start",
        scene: "startup",
        body: [
          "With a **startup probe**, Kubernetes does not run liveness or readiness probes until it succeeds. The docs say to check the same endpoint as the liveness probe and to make failureThreshold × periodSeconds cover the worst case startup time. If it does not succeed in that time, the kubelet kills the container.",
          "The app in this scene needs 30 s to start. The upper row is a Pod with only a liveness probe (every 2 s, 3 failures). Its first container was marked for restart 4.78 s after it started, and in 100 s it restarted 4 times without ever becoming Ready. The first two restarts came at once, but the third waited 12.45 s and the fourth 25.47 s (**CrashLoopBackOff**). The docs describe an immediate first restart and then a wait growing like 10 s, 20 s, 40 s, capped at 300 s.",
          "The lower row adds a startup probe with failureThreshold 20. That Pod became Ready 32.52 s after it was applied, with no restart.",
        ],
        note: {
          kind: "cost",
          text: "During the startup probe's budget, a container that hangs while starting is waited for too: up to 40 s with this setting. So what should a liveness probe check? What happens if it checks dependencies too?",
        },
      },
      {
        keyword: "Liveness probe",
        title: "Keep dependencies out of liveness",
        scene: "dependency",
        body: [
          "The Kubernetes docs warn that liveness probes must indicate unrecoverable failures such as a deadlock, and that incorrect implementation can lead to [cascading failures](cascading-failure). When an app has a strict dependency on back-end services, they suggest a liveness probe that passes when the app itself is healthy and a readiness probe that also checks the back-end services. The Spring Boot docs also say that a liveness probe depending on external systems lets one database failure make Kubernetes restart all application instances.",
          "This scene records two Deployments of 3 Pods on the same dependency, which was scaled to 0 at 0 s and back at 40.22 s. The side whose liveness probe also checked the dependency restarted each Pod 4 times, 12 in all; the side that checked it only in readiness did not restart. All three Pods were out of the endpoints at 4.93 s and 5.89 s, and all were back in 3.95 s and 3.68 s after the dependency returned. Restarting did not bring traffic back any sooner.",
        ],
        note: {
          kind: "cost",
          text: "A readiness probe that checks a shared dependency also takes every Pod out at once. In this recording the side that checked it only in readiness had no Pod to serve for 38 s too. Henning Jacobs recommends that readiness probes not depend on external dependencies either, including other Pods of the same application.",
        },
      },
    ],
  },
};
