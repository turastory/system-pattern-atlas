import type { SceneId } from "@/entities/pattern/catalog/horizontal-pod-autoscaler/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/horizontal-pod-autoscaler.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/horizontal-pod-autoscaler에서 한 머신으로 기록한 로컬 실행입니다
// (14코어 호스트의 colima VM 4 vCPU 안 k3s v1.34.2 노드 1개, 번들 metrics-server, Go 1.26 앱).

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
        term: "목표 사용률",
        gloss:
          "HPA가 파드 평균으로 맞추려는 CPU 사용률입니다. 사용량을 CPU 요청값으로 나눈 백분율이고 averageUtilization에 적습니다.",
      },
      {
        term: "허용 오차",
        gloss:
          "현재 값과 목표 값의 비율이 1.0에서 이만큼 안이면 복제본 수를 바꾸지 않는 범위입니다. 기본값은 0.1입니다.",
      },
      {
        term: "요청값",
        gloss:
          "컨테이너가 쓸 CPU와 메모리로 적어 두는 값입니다. 스케줄러가 파드를 놓는 기준이고 HPA 사용률의 분모입니다.",
        slug: "resource-requests-limits",
      },
      {
        term: "스케일 업 지연",
        gloss:
          "부하가 오른 뒤 지표가 반영되고, HPA가 다음 주기에 읽고, 새 파드가 준비될 때까지 걸리는 시간입니다.",
      },
      {
        term: "안정화 기간",
        gloss:
          "스케일 다운 때 이 기간 동안의 권고 중 가장 높은 값을 따르는 창입니다. 기본값은 300초입니다.",
      },
      {
        term: "keep-alive 연결",
        gloss:
          "요청 하나가 끝나도 닫지 않고 다음 요청에 다시 쓰는 연결입니다. 맺을 때 고른 파드에 계속 붙어 있습니다.",
        slug: "http-keep-alive",
      },
    ],
    chapters: [
      {
        keyword: "목표 사용률",
        title: "요청값 대비 사용률로 파드 수 정하기",
        scene: "formula",
        body: [
          "HPA는 기본 15초마다 파드의 CPU 사용량을 읽어 복제본 수를 다시 계산합니다. **목표 사용률**이 50%이고 파드마다 CPU 200m을 요청하면, 파드 평균 100m이 목표입니다. 원하는 복제본 수는 ceil(현재 복제본 수 × 현재 사용률 / 목표 사용률)입니다. 비율이 1.0에서 **허용 오차** 0.1 안이면 바꾸지 않습니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. k3s 노드 하나에서 파드 1개에 초당 6건을 보내다가 30초에 16건으로 올렸습니다. HPA는 38.1초에 35%를 읽고 그대로 두었고, 53.2초에 66%를 읽고 ceil(1 × 66 / 50) = 2개로 늘렸습니다. 두 번째 파드는 55초 전에 준비됐고, 실패한 요청은 없었습니다.",
        ],
        note: {
          kind: "limit",
          text: "사용률은 사용량을 요청값으로 나눈 값입니다. 컨테이너에 요청값이 없으면 HPA는 무엇으로 나눌까요? 그 기준이 **요청값**입니다.",
        },
      },
      {
        keyword: "요청값",
        title: "요청값이 없으면 멈추는 계산",
        scene: "norequest",
        body: [
          "요청값이 없는 컨테이너가 하나라도 있으면 CPU 사용률이 정의되지 않습니다. Kubernetes 문서는 이때 HPA가 그 지표로 아무것도 하지 않는다고 적습니다. 리소스 설정을 지운 같은 Deployment에 같은 HPA를 두고 초당 10건을 60초 보냈습니다.",
          "HPA는 ScalingActive를 False로, 이유를 FailedGetResourceMetric으로 적었습니다. 메시지는 missing request for cpu in container web이었고, 파드는 60초 내내 1개였습니다.",
        ],
        note: {
          kind: "limit",
          text: "요청값이 있어도 HPA는 바로 움직이지 않습니다. 첫 장면의 실행에서는 부하가 오른 뒤 23.2초가 지나서야 파드를 늘렸습니다. 그 사이 파드 하나가 감당 못 할 부하가 오면 어떻게 될까요? 이 시간이 **스케일 업 지연**입니다.",
        },
      },
      {
        keyword: "스케일 업 지연",
        title: "새 파드를 기다리는 동안 밀리는 요청",
        scene: "overload",
        body: [
          "**스케일 업 지연**은 세 단계를 더한 시간입니다. metrics-server가 사용량을 모으고(이 클러스터는 --metric-resolution=15s), HPA가 다음 주기에 읽고, 새 파드가 준비돼야 합니다. 그동안에는 기존 파드가 모든 요청을 받습니다.",
          "30초에 CPU를 더 많이 쓰는 요청을 초당 40건으로 올렸습니다. 파드 하나의 CPU 제한 500m으로는 감당할 수 없는 양입니다. 30초부터 40초 사이에 보낸 요청의 p99는 7.1초까지 올랐고, 파드는 39.4초와 44.6초에 [레디니스 프로브](liveness-readiness)에 실패했습니다. 53.2초에는 HPA가 계산에 쓸 수 있는 파드 지표가 하나도 없어 사용률을 계산하지 못했습니다.",
          "시작한 지 5분(--horizontal-pod-autoscaler-cpu-initialization-period)이 안 된 파드는 Ready이고 표본 전체를 Ready인 동안 잰 경우에만 CPU 지표를 씁니다. 스케일 업이면 HPA는 빼 둔 파드를 0%로 넣어 다시 계산합니다. 68.1초의 174%는 파드 2개 중 1개만의 값과 맞고, 나머지 1개를 0%로 넣으면 87%라 ceil(2 × 87 / 50) = 4입니다. 7개는 113.2초에 정했고, 파드 7개는 115초 전에 모두 준비됐습니다. 부하가 오른 지 85초 뒤입니다.",
        ],
        note: {
          kind: "limit",
          text: "늘리는 데 걸리는 시간은 미리 둔 여유 용량이나 [부하 차단](load-shedding)으로 메웁니다. 반대로 부하가 빠지면 파드를 바로 줄여도 될까요?",
        },
      },
      {
        keyword: "안정화 기간",
        title: "부하가 빠져도 바로 줄이지 않기",
        scene: "down",
        body: [
          "스케일 다운 때 HPA는 **안정화 기간** 동안의 권고 중 가장 높은 값을 따릅니다. 기본값은 300초이고, 이 실행은 60초로 줄여 두었습니다. 지표가 잠깐 내려갔다고 파드를 지웠다가 곧 다시 만드는 일을 막습니다.",
          "첫 장면의 실행에서 180초에 부하를 초당 6건으로 내렸습니다. HPA는 217.7초에 15%를 읽고 1개를 권고했습니다. 앞선 60초 안에 2개 권고가 남아 있어, 파드는 부하가 빠진 지 83초 뒤인 263.0초에 1개가 됐습니다.",
        ],
        note: {
          kind: "limit",
          text: "HPA가 보는 값은 파드들의 평균입니다. 파드를 늘려도 요청이 새 파드로 가지 않으면 어떻게 될까요?",
        },
      },
      {
        keyword: "keep-alive 연결",
        title: "늘어난 파드로 가지 않는 요청",
        scene: "keepalive",
        body: [
          "kube-proxy는 클라이언트가 Service에 연결을 맺을 때 백엔드 파드를 고릅니다. [L4 분산](l4-l7-load-balancer)은 이미 열린 **keep-alive 연결**을 새 파드로 옮기지 않습니다.",
          "파드가 1개일 때 연결 8개를 열어 두고, 그 연결로 초당 16건을 보냈습니다. HPA는 38.1초에 2개, 67.8초에 3개로 늘렸고 파드 3개는 70초 전에 모두 준비됐습니다. 그런데 요청의 100%를 첫 파드가 받았습니다.",
          "첫 파드는 CPU를 230m 안팎으로 써 요청값의 115%였습니다. 97.6초부터 HPA의 평균 사용률은 새 파드 두 개의 0%와 섞여 37%에서 40% 사이였고, HPA는 더 늘리지 않았습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Target utilization",
        gloss:
          "The CPU utilization the HPA keeps the Pods' average at: usage as a percentage of the CPU request, set in averageUtilization.",
      },
      {
        term: "Tolerance",
        gloss:
          "How far the ratio of the current value to the target may stray from 1.0 before the replicas change. 0.1 by default.",
      },
      {
        term: "Request",
        gloss:
          "The CPU and memory written down for a container. The scheduler places Pods by it, and it is the denominator of the HPA's utilization.",
        slug: "resource-requests-limits",
      },
      {
        term: "Scale-up delay",
        gloss:
          "The time from the load rising until the metric shows it, the HPA reads it on its next loop, and new Pods are Ready.",
      },
      {
        term: "Stabilization window",
        gloss:
          "On a scale-down, the period whose highest recommendation the HPA follows. 300 s by default.",
      },
      {
        term: "Keep-alive connection",
        gloss:
          "A connection kept open after a request and reused for the next. It stays on the Pod chosen when it was made.",
        slug: "http-keep-alive",
      },
    ],
    chapters: [
      {
        keyword: "Target utilization",
        title: "Set the Pod count from utilization over requests",
        scene: "formula",
        body: [
          "The HPA reads the Pods' CPU usage every 15 s by default and computes the replicas again. With a **target utilization** of 50% and 200m of CPU requested per Pod, the target is 100m per Pod on average. The desired replicas are ceil(current replicas × current utilization / target utilization). Within a **tolerance** of 0.1 around a ratio of 1.0, nothing changes.",
          "This scene is a local run recorded on one machine. On one k3s node, 1 Pod took 6 requests per second, raised to 16 at 30 s. The HPA read 35% at 38.1 s and left it, then read 66% at 53.2 s and went to ceil(1 × 66 / 50) = 2. The second Pod was Ready before 55 s, and no request failed.",
        ],
        note: {
          kind: "limit",
          text: "Utilization is usage divided by the request. What does the HPA divide by when a container has no request? That basis is the **request**.",
        },
      },
      {
        keyword: "Request",
        title: "A calculation that stops without requests",
        scene: "norequest",
        body: [
          "If any container lacks a request, CPU utilization is not defined. The Kubernetes docs say the HPA then takes no action for that metric. The same Deployment without its resources ran under the same HPA, with 10 requests per second for 60 s.",
          "The HPA set ScalingActive to False with the reason FailedGetResourceMetric. The message was missing request for cpu in container web, and there was 1 Pod for the whole 60 s.",
        ],
        note: {
          kind: "limit",
          text: "Even with requests, the HPA does not act at once. In the first scene's run it added a Pod only 23.2 s after the load rose. What if, in that time, more load arrives than one Pod can take? That time is the **scale-up delay**.",
        },
      },
      {
        keyword: "Scale-up delay",
        title: "Requests piling up while new Pods start",
        scene: "overload",
        body: [
          "The **scale-up delay** adds up three steps. Metrics Server collects usage (this cluster runs --metric-resolution=15s), the HPA reads it on its next loop, and new Pods must turn Ready. Until then the existing Pods take every request.",
          "At 30 s the load went to 40 heavier requests per second, more than one Pod's 500m CPU limit can serve. The p99 of requests sent between 30 s and 40 s rose to 7.1 s, and the Pod failed its [readiness probe](liveness-readiness) at 39.4 s and 44.6 s. At 53.2 s the HPA had no Pod metric it could use and could not compute utilization.",
          "For a Pod that started less than 5 minutes ago (--horizontal-pod-autoscaler-cpu-initialization-period), the HPA uses its CPU only if the Pod is Ready and the metric sample was taken entirely while it was Ready. On a scale-up the HPA adds the Pods set aside back in at 0% and computes again. The 174% at 68.1 s matches one of the two Pods alone; with the other at 0% it is 87%, and ceil(2 × 87 / 50) = 4. It chose 7 at 113.2 s, and all 7 Pods were Ready before 115 s, 85 s after the load rose.",
        ],
        note: {
          kind: "limit",
          text: "The time it takes to scale up is covered by spare capacity kept in advance or by [load shedding](load-shedding). And when the load falls, should Pods go right away?",
        },
      },
      {
        keyword: "Stabilization window",
        title: "Hold the Pods after the load falls",
        scene: "down",
        body: [
          "On a scale-down the HPA follows the highest recommendation within the **stabilization window**. The default is 300 s, and these runs shortened it to 60 s. It keeps Pods from being removed on a brief dip only to be created again moments later.",
          "In the first scene's run the load went back to 6 requests per second at 180 s. The HPA read 15% at 217.7 s and recommended 1. A recommendation of 2 was still within the previous 60 s, so the Pods went to 1 at 263.0 s, 83 s after the load fell.",
        ],
        note: {
          kind: "limit",
          text: "What the HPA sees is the Pods' average. What happens when requests do not reach the new Pods?",
        },
      },
      {
        keyword: "Keep-alive connection",
        title: "Requests that never reach the new Pods",
        scene: "keepalive",
        body: [
          "kube-proxy picks a backend Pod when a client connects to the Service. [L4 balancing](l4-l7-load-balancer) does not move a **keep-alive connection** that is already open to a new Pod.",
          "With 1 Pod, 8 connections were opened, and 16 requests per second went over them. The HPA went to 2 at 38.1 s and 3 at 67.8 s, and all 3 Pods were Ready before 70 s. Yet the first Pod answered 100% of the requests.",
          "The first Pod used about 230m of CPU, 115% of its request. From 97.6 s, averaged with the two new Pods at 0%, the HPA's utilization stayed between 37% and 40%, and it added no more Pods.",
        ],
      },
    ],
  },
};
