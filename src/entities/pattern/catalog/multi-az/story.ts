import type { SceneId } from "@/entities/pattern/catalog/multi-az/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/multi-az.tsv (guide.ts와 같은 주장만 씁니다)
// 모든 장면은 research/verify/multi-az에서 k3s v1.34.2로 기록한 로컬 실행을 다시 그립니다.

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
        term: "가용 영역",
        gloss:
          "한 리전 안에서 전력, 네트워크, 연결을 따로 갖춘 데이터센터 묶음입니다. 영역끼리는 낮은 지연의 전용망으로 이어집니다.",
      },
      {
        term: "토폴로지 분산 제약",
        gloss:
          "Kubernetes에서 파드를 영역이나 노드 같은 장애 도메인마다 고르게 나누는 규칙입니다. maxSkew는 도메인 사이에 허용하는 파드 수 차이입니다.",
      },
      {
        term: "whenUnsatisfiable",
        gloss:
          "토폴로지 분산 제약을 지킬 수 없을 때 할 일입니다. DoNotSchedule(기본값)은 파드를 Pending에 두고, ScheduleAnyway는 차이가 가장 작아지는 곳에 그래도 놓습니다.",
      },
      {
        term: "정적 안정성",
        gloss:
          "장애가 나도 새 자원을 만들거나 설정을 바꾸지 않고, 미리 갖춘 용량으로 계속 동작하게 하는 설계입니다.",
        slug: "static-stability",
      },
      {
        term: "영역 대피",
        gloss:
          "문제가 생긴 가용 영역으로 가던 트래픽을 같은 리전의 다른 영역으로 옮기는 일입니다. AWS에서는 zonal shift라고 부릅니다.",
      },
    ],
    chapters: [
      {
        keyword: "가용 영역",
        title: "한 영역에 모두 두기",
        scene: "one-zone",
        body: [
          "AWS의 **가용 영역**은 한 리전 안에서 전력, 네트워크, 연결을 따로 갖춘 하나 이상의 데이터센터입니다. 같은 리전의 영역끼리는 최대 약 100km 떨어져 있지만, 한 자릿수 밀리초 지연으로 동기 복제를 할 만큼 가깝습니다. 발전기와 냉방 장치는 영역끼리 나눠 쓰지 않습니다.",
          "이 장면은 클라우드가 아니라 k3s 노드 세 개에 zone-a, zone-b, zone-c 라벨을 붙여 가용 영역을 흉내 낸 로컬 기록입니다. 파드 6개를 모두 zone-a에 두고 초당 30건을 보내다가, 0초에 zone-a 노드를 네트워크에서 끊었습니다. 그 뒤로 보낸 요청 1,558건 중 1,557건이 실패했습니다.",
        ],
        note: {
          kind: "limit",
          text: "한 영역의 장애가 서비스 전체의 장애가 됩니다. 그렇다면 파드를 여러 영역에 나눠 두면 어떨까요?",
        },
      },
      {
        keyword: "토폴로지 분산 제약",
        title: "영역마다 고르게 나눠 두기",
        scene: "spread",
        body: [
          "Kubernetes의 kubelet은 노드에 영역 정보를 라벨로 붙이고, **토폴로지 분산 제약**은 그 라벨로 파드를 영역마다 나눕니다. maxSkew는 영역 사이에 허용하는 파드 수의 차이입니다. maxSkew 1로 파드 6개를 두면 영역마다 2개씩 놓입니다.",
          "같은 zone-a 단절을 기록했습니다. 처음 16초 동안 보낸 요청 480건 중 155건, 약 3분의 1이 시간 초과로 실패했습니다. Kubernetes가 zone-a 노드를 비정상으로 표시하고 그 파드를 Service에서 뺀 16.4초 뒤로는 실패가 없었습니다. 이 실습은 노드를 비정상으로 표시하기까지의 시간(node-monitor-grace-period)을 기본값 50초에서 20초로 줄였습니다.",
          "AWS 도쿄 리전에서 2019년 한 영역의 냉방이 멈췄을 때, 여러 영역에 고르게 나눠 둔 고객은 장애 내내 가용성을 유지했습니다.",
        ],
        note: {
          kind: "cost",
          text: "남은 두 영역이 모든 요청을 받습니다. 이 장면은 부하가 작아 버텼지만, 세 영역 중 하나를 잃으면 용량의 3분의 1이 사라집니다. Kubernetes는 잃은 파드를 남은 영역에 다시 만들어 줄까요?",
        },
      },
      {
        keyword: "whenUnsatisfiable",
        title: "잃은 파드를 남은 영역에 다시 만들기",
        scene: "reschedule",
        body: [
          "Kubernetes는 연결이 끊긴 노드의 파드를 기본 300초 동안 그 노드에 묶어 둡니다. 그 뒤에야 파드를 지우고 Deployment가 대체 파드를 만듭니다. 이 실습은 그 시간(tolerationSeconds)을 10초로 줄였습니다.",
          "대체 파드가 어디로 갈지는 **whenUnsatisfiable**이 정합니다. 기본값 DoNotSchedule에서는 zone-a의 파드 2개가 25.5초에 삭제 대상이 된 뒤, 대체 파드 2개가 기록이 끝날 때까지 Pending에 머물렀습니다. ScheduleAnyway에서는 대체 파드가 zone-b와 zone-c에 놓였고, 27.7초에 Service가 다시 파드 6개를 갖췄습니다.",
          "기록에는 스케줄러가 남긴 Pending 이유가 없습니다. Kubernetes 문서와 v1.34 스케줄러 코드로 보면 기본 nodeTaintsPolicy(Ignore)는 오염(taint)된 zone-a 노드도 영역으로 세고, 삭제 중인 파드는 세지 않습니다. 그러면 zone-a가 파드 0개인 영역이 되어, zone-b나 zone-c에 놓는 순간 maxSkew 1을 넘습니다. 이 항목의 TypeScript 코드도 zone-a를 파드 0개인 영역으로 세면 같은 결론(Pending)을 냅니다.",
        ],
        note: {
          kind: "limit",
          text: "다시 만들기는 스케줄러와 컨트롤러에 기대고, 그동안 남은 영역이 모든 부하를 받습니다. 처음부터 남은 영역이 감당할 용량을 두는 설계가 **정적 안정성**입니다. 그런데 영역이 멈추지 않고 느려지기만 하면 어떨까요?",
        },
      },
      {
        keyword: "영역 대피",
        title: "느려진 영역을 통째로 빼기",
        scene: "shift",
        body: [
          "2021년 6월 30일 클라우드 제공자의 한 가용 영역에서 네트워크 장애가 났을 때, Slack은 여러 영역에 걸쳐 있었는데도 사용자가 오류를 겪었습니다. Slack은 이 장애를 구성 요소마다 가용성을 다르게 보는 [회색 장애](gray-failure)로 분류하고, 한 영역의 트래픽을 5분 안에 빼는 장치를 목표로 삼았습니다. AWS의 zonal shift도 문제가 생긴 영역의 트래픽을 같은 리전의 다른 영역으로 옮기는 **영역 대피**입니다.",
          "이 장면에서 zone-a의 파드는 0초부터 300ms 늦게 답하지만 레디니스 검사는 통과합니다. Kubernetes는 zone-a를 그대로 두었고, zone-a가 답한 요청의 지연 중앙값은 303ms, zone-b는 2ms였습니다. 15.3초에 zone-a 파드의 라벨을 바꿔 Service에서 뺐고(AWS zonal shift가 아니라 그 효과를 라벨로 흉내 낸 조작), zone-a로 간 마지막 요청은 16.4초에 보낸 것이었습니다.",
        ],
        note: {
          kind: "cost",
          text: "AWS는 zonal shift 전에 애플리케이션을 미리 늘려 남은 영역에 충분한 용량을 두라고 합니다. AWS의 zonal shift는 만료 시간이 있는 임시 조치이고, 처음에 1분에서 3일 사이로 정합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Availability Zone",
        gloss:
          "One or more data centers in a Region with independent power, networking and connectivity, linked to the other zones by low-latency dedicated fiber.",
      },
      {
        term: "Topology spread constraint",
        gloss:
          "A Kubernetes rule that spreads pods evenly over failure domains such as zones or nodes. maxSkew is how far the pod counts of two domains may differ.",
      },
      {
        term: "whenUnsatisfiable",
        gloss:
          "What to do when a pod cannot satisfy the spread constraint: DoNotSchedule (the default) leaves it Pending, ScheduleAnyway places it where the skew stays smallest.",
      },
      {
        term: "Static stability",
        gloss:
          "A design that keeps working through a failure on capacity it already has, without creating resources or changing configuration.",
        slug: "static-stability",
      },
      {
        term: "Zonal shift",
        gloss:
          "Moving the traffic of an impaired Availability Zone to the other zones of the same Region.",
      },
    ],
    chapters: [
      {
        keyword: "Availability Zone",
        title: "Put everything in one zone",
        scene: "one-zone",
        body: [
          "An AWS **Availability Zone** is one or more discrete data centers with independent and redundant power, networking and connectivity in a Region. The zones of a Region are up to about 100 km apart, yet close enough for synchronous replication with single-digit millisecond latency. Generators and cooling equipment are not shared across zones.",
          "This scene is a local recording, not a cloud provider: three k3s nodes labelled zone-a, zone-b and zone-c emulate Availability Zones. All 6 pods ran in zone-a under 30 requests a second, and at 0 s zone-a's node was cut off the network. Of the 1,558 requests sent after that, 1,557 failed.",
        ],
        note: {
          kind: "limit",
          text: "The failure of one zone becomes the failure of the whole service. So why not spread the pods over several zones?",
        },
      },
      {
        keyword: "Topology spread constraint",
        title: "Spread evenly over the zones",
        scene: "spread",
        body: [
          "In Kubernetes the kubelet labels each node with its zone, and a **topology spread constraint** uses that label to spread pods over the zones. maxSkew is how far the pod counts of two zones may differ. With maxSkew 1, 6 pods go 2 to each zone.",
          "The same cut of zone-a was recorded. In the first 16 s, 155 of 480 requests, about a third, failed with a timeout. After 16.4 s, when Kubernetes marked zone-a's node unhealthy and took its pods out of the Service, none failed. The lab shortens the time before a node is marked unhealthy (node-monitor-grace-period) from the default 50 s to 20 s.",
          "When the cooling of one zone in the AWS Tokyo Region failed in 2019, customers running thoroughly across multiple zones kept their availability throughout the event.",
        ],
        note: {
          kind: "cost",
          text: "The two zones left take every request. The load in this scene was small enough, but losing one zone of three loses a third of the capacity. Will Kubernetes recreate the lost pods in the zones left?",
        },
      },
      {
        keyword: "whenUnsatisfiable",
        title: "Recreate the lost pods in the zones left",
        scene: "reschedule",
        body: [
          "Kubernetes keeps the pods of an unreachable node bound to it for 300 s by default. Only then are they deleted and the Deployment makes replacements. The lab shortens that time (tolerationSeconds) to 10 s.",
          "Where the replacements go is up to **whenUnsatisfiable**. With the default, DoNotSchedule, zone-a's 2 pods were marked for deletion at 25.5 s and their 2 replacements stayed Pending until the recording ended. With ScheduleAnyway the replacements went to zone-b and zone-c, and the Service had 6 pods again at 27.7 s.",
          "The recording does not include the scheduler's reason for Pending. Going by the Kubernetes docs and the v1.34 scheduler code, the default nodeTaintsPolicy (Ignore) still counts the tainted zone-a node as a domain, and terminating pods are not counted. That makes zone-a a zone with 0 pods, so placing a pod in zone-b or zone-c would exceed maxSkew 1. The entry's TypeScript code reaches the same result (Pending) when it counts zone-a as a zone with 0 pods.",
        ],
        note: {
          kind: "limit",
          text: "Recreating relies on the scheduler and the controllers, and meanwhile the zones left carry the whole load. Having enough capacity in the zones left from the start is **static stability**. But what if a zone does not stop and only slows down?",
        },
      },
      {
        keyword: "Zonal shift",
        title: "Take a slow zone out as a whole",
        scene: "shift",
        body: [
          "When a network disruption hit one Availability Zone of its cloud provider on June 30, 2021, Slack's users saw errors although Slack ran across several zones. Slack classified it as a [gray failure](gray-failure), where different components see the availability of the system differently, and set out to remove the traffic of a zone within 5 minutes. Moving an impaired zone's traffic to the other zones of the Region is a **zonal shift**; AWS offers it under that name in Amazon Application Recovery Controller (ARC).",
          "In this scene zone-a's pods answer 300 ms late from 0 s but pass their readiness checks. Kubernetes left zone-a in place: the median latency of requests zone-a answered was 303 ms, against 2 ms in zone-b. At 15.3 s zone-a's pods were relabelled out of the Service (not an AWS zonal shift, but a label change that emulates its effect), and the last request to zone-a was sent at 16.4 s.",
        ],
        note: {
          kind: "cost",
          text: "AWS says to prescale the application before a zonal shift so the other zones have enough capacity. An ARC zonal shift is a temporary mitigation with an expiry set at the start, from one minute up to three days.",
        },
      },
    ],
  },
};
