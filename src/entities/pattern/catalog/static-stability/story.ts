import type { SceneId } from "@/entities/pattern/catalog/static-stability/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/static-stability.tsv (guide.ts와 같은 주장만 씁니다)
// 1~3장 장면은 research/verify/static-stability에서 k3s v1.34.2로 기록한 로컬 실행을, 4장 장면은
// snippets/static-stability/capacity.ts의 계산을 그립니다.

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
        term: "반응형 복구",
        gloss: "장애가 난 뒤에 잃은 용량을 새로 만들어 채우는 방식입니다.",
      },
      {
        term: "다중 가용 영역 배포",
        gloss:
          "같은 리전의 서로 독립된 가용 영역 여러 곳에 나눠 배치해 한 영역의 장애를 견디는 방식입니다.",
        slug: "multi-az",
      },
      {
        term: "제어 영역",
        gloss:
          "자원을 만들고 바꾸고 지우는 일을 맡는 부분입니다. Kubernetes에서는 API 서버, 스케줄러, 컨트롤러입니다.",
      },
      {
        term: "데이터 영역",
        gloss: "이미 있는 자원이 매일 하는 일, 곧 요청을 받고 패킷을 보내는 부분입니다.",
      },
      {
        term: "사전 프로비저닝",
        gloss: "장애 때 필요한 용량을 장애가 나기 전에 미리 만들어 두는 일입니다.",
      },
    ],
    chapters: [
      {
        keyword: "반응형 복구",
        title: "잃은 용량을 장애 뒤에 다시 만들기",
        scene: "reactive",
        body: [
          "세 가용 영역에 나눠 둔 서비스가 한 영역을 잃으면 용량의 3분의 1을 잃어 과부하가 날 수 있습니다. 한 가지 방법은 Auto Scaling 같은 장치로 잃은 인스턴스를 다시 만드는 것입니다(**반응형 복구**).",
          "이 장면은 **다중 가용 영역 배포** 항목과 같은 실습입니다. 클라우드가 아니라 k3s 노드 세 개로 가용 영역을 흉내 냈습니다. 파드마다 초당 12건까지만 받고 넘치면 503으로 답하며, 초당 60건을 보내므로 파드 5개가 필요합니다. 영역마다 2개씩 6개를 두고 0초에 zone-a를 네트워크에서 끊었습니다.",
          "Kubernetes가 zone-a를 뺀 16.8초부터 대체 파드가 준비된 27.7초까지 10.9초 동안, 파드 4개로는 모자라 요청 653건 중 115건이 503을 받았습니다(시간 초과 11건 별도). 장애 전에도 486건 중 9건, 대체 파드가 준비된 뒤에도 1,454건 중 31건이 503을 받았는데, 이 기록은 그 원인을 따로 재지 않았습니다. 이 실습은 대체 파드를 만들기까지의 시간을 기본값보다 줄였습니다.",
        ],
        note: {
          kind: "limit",
          text: "대체 파드는 스케줄러와 컨트롤러가 만듭니다. 장애가 그 부분까지 덮치면 잃은 용량은 누가 채울까요?",
        },
      },
      {
        keyword: "제어 영역",
        title: "제어 영역 없이 하던 일 계속하기",
        scene: "control-plane",
        body: [
          "Amazon Builders' Library는 자원을 바꾸는 장치를 **제어 영역**, 그 자원이 매일 하는 일을 **데이터 영역**이라고 부릅니다. EC2에서 인스턴스를 시작하는 일은 제어 영역이, 시작된 인스턴스가 패킷을 주고받는 일은 데이터 영역이 맡습니다. 실행 중인 인스턴스의 설정은 제어 영역 정보의 읽기 전용 사본으로 데이터 영역에 두므로, 제어 영역이 없어도 데이터 영역은 마지막 상태로 동작합니다.",
          "이 장면은 0초에 k3s server를 SIGKILL로 죽인 기록입니다. 이 실습에서는 API 서버, 스케줄러, 컨트롤러가 모두 이 server 컨테이너 안에서 돕니다. 그 뒤 보낸 요청 3,116건은 시간 초과 없이 처리됐고 503은 45건으로, 장애 전(485건 중 4건)과 비슷했습니다. 10.3초에 파드를 9개로 늘리려던 kubectl scale은 실패했습니다. Kubernetes 문서도 API 서버가 멈추면 파드를 새로 시작할 수 없지만 이미 있는 파드와 서비스는 계속 동작한다고 설명합니다.",
        ],
        note: {
          kind: "limit",
          text: "데이터 영역은 버텼지만 파드를 새로 만들 수는 없었습니다. 영역 장애와 제어 영역 장애가 겹치면 잃은 용량을 채울 방법이 없습니다. 그렇다면 처음부터 남은 영역이 감당할 용량을 두면 어떨까요?",
        },
      },
      {
        keyword: "사전 프로비저닝",
        title: "남은 영역이 감당할 용량 미리 두기",
        scene: "preprov",
        body: [
          "AWS는 복구 경로에서 제어 영역 의존을 없애려고, 남은 가용 영역이 부하를 받을 만큼 EC2 인스턴스를 미리 둡니다(**사전 프로비저닝**). 세 영역을 쓰면 50%를 더 프로비저닝하고, 평소 각 영역은 부하 시험한 수준의 66%로 일합니다.",
          "이 장면은 같은 부하에 파드를 영역마다 3개씩 9개 둔 기록입니다. zone-a를 잃어도 6개가 남아 초당 72건까지 받습니다. zone-a를 뺀 17.0초 뒤로 요청 2,096건 중 503은 38건이었고, 새 파드는 하나도 만들지 않았습니다. 그 뒤의 시간 초과 13건은 모두 18.1초 전에 보낸 요청이었습니다.",
          "zone-a를 빼기 전 17.0초 동안의 시간 초과(1,021건 중 332건)는 그대로였습니다. 미리 둔 용량은 장애를 알아채고 그 영역을 뺀 뒤에야 쓰입니다.",
        ],
        note: {
          kind: "cost",
          text: "평소에 필요한 것보다 50% 많은 파드를 늘 돌립니다. 영역 수를 바꾸면 이 여유는 어떻게 달라질까요?",
        },
      },
      {
        title: "영역을 늘려 여유 줄이기",
        scene: "zones",
        body: [
          "영역 N개 중 하나를 잃어도 버티려면 남은 N - 1개가 부하를 모두 받아야 합니다. 이 항목의 TypeScript 코드로 계산하면 더 둬야 하는 용량은 1 / (N - 1)입니다. 두 영역이면 100%, 세 영역이면 50%, 네 영역이면 33%, 여섯 영역이면 20%입니다.",
          "두 영역에서는 각 쪽이 평소 절반 아래로 일해야 합니다. [액티브-액티브](active-active)에서 각 쪽에 절반의 여유를 남기는 이유와 같습니다. 세 영역에서 50%는 Amazon이 설명하는 수치와 같습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Reactive recovery",
        gloss: "Replacing lost capacity by creating new resources after a failure.",
      },
      {
        term: "Multi-AZ Deployment",
        gloss:
          "Spreading a workload over several isolated Availability Zones of one Region so it survives the loss of one zone.",
        slug: "multi-az",
      },
      {
        term: "Control plane",
        gloss:
          "The machinery that creates, changes and deletes resources: in Kubernetes, the API server, the scheduler and the controllers.",
      },
      {
        term: "Data plane",
        gloss: "The daily business of existing resources: serving requests and moving packets.",
      },
      {
        term: "Pre-provisioning",
        gloss: "Creating the capacity a failure will need before the failure happens.",
      },
    ],
    chapters: [
      {
        keyword: "Reactive recovery",
        title: "Recreate the lost capacity after the failure",
        scene: "reactive",
        body: [
          "A service spread over three Availability Zones loses a third of its capacity with one zone, which can lead to overload. One approach is to let something like Auto Scaling replace the lost instances (**reactive recovery**).",
          "This scene is the same lab as the **Multi-AZ Deployment** entry: three k3s nodes emulate Availability Zones, not a cloud provider. Each pod takes up to 12 requests a second and answers 503 beyond; the load is 60 a second, so the work needs 5 pods. 6 pods ran, 2 per zone, and at 0 s zone-a was cut off the network.",
          "For the 10.9 s from 16.8 s, when Kubernetes took zone-a out, to 27.7 s, when the replacement pods were ready, 4 pods were not enough and 115 of 653 requests got 503 (and 11 timed out). Before the failure 9 of 486 requests also got 503, and 31 of 1,454 after the replacements were ready; the recording did not measure why. The lab shortens the time before replacements are made.",
        ],
        note: {
          kind: "limit",
          text: "The scheduler and the controllers make the replacements. If the failure reaches them too, who replaces the lost capacity?",
        },
      },
      {
        keyword: "Control plane",
        title: "Keep doing the work without the control plane",
        scene: "control-plane",
        body: [
          "The Amazon Builders' Library calls the machinery that makes changes to resources the **control plane**, and the daily business of those resources the **data plane**. In EC2, launching an instance is control plane work, and the packets a running instance sends and receives are data plane work. The configuration of running instances is kept in the data plane as a read-only copy of the control plane's information, so the data plane runs on its last known state without the control plane.",
          "This scene records the k3s server killed with SIGKILL at 0 s. In this lab the API server, the scheduler and the controllers all run inside that server container. The 3,116 requests sent after that were served with no timeouts, and 45 got 503, close to before the kill (4 of 485). At 10.3 s a kubectl scale to 9 pods failed. The Kubernetes docs also say that with the API server down no new pods can start, while existing pods and services keep working.",
        ],
        note: {
          kind: "limit",
          text: "The data plane held, but no pod could be created. When a zone failure and a control plane failure come together, nothing can replace the lost capacity. So why not have enough capacity in the zones left from the start?",
        },
      },
      {
        keyword: "Pre-provisioning",
        title: "Keep enough capacity in the zones left",
        scene: "preprov",
        body: [
          "To remove the control plane from the recovery path, AWS provisions EC2 instances in advance so the remaining Availability Zones can absorb the load (**pre-provisioning**). With three zones it overprovisions by 50 percent, and each zone normally runs at 66 percent of the level it was load-tested for.",
          "This scene records the same load with 3 pods per zone, 9 in total. Losing zone-a leaves 6, which take up to 72 requests a second. After zone-a was taken out at 17.0 s, 38 of 2,096 requests got 503, and no new pod was created. The 13 timeouts after that were all sent before 18.1 s.",
          "The timeouts in the 17.0 s before zone-a was out (332 of 1,021 requests) stayed. Pre-provisioned capacity is used only once the failure is noticed and the zone is taken out.",
        ],
        note: {
          kind: "cost",
          text: "It always runs 50% more pods than the load needs. How does that extra change with the number of zones?",
        },
      },
      {
        title: "Use more zones for less extra",
        scene: "zones",
        body: [
          "To survive the loss of one of N zones, the N - 1 left must take the whole load. Computed with the entry's TypeScript code, the extra capacity is 1 / (N - 1): 100% for two zones, 50% for three, 33% for four and 20% for six.",
          "With two zones each side must normally run below half. That is why [Active-Active](active-active) leaves half of each side free. The 50% for three zones is the figure Amazon describes.",
        ],
      },
    ],
  },
};
