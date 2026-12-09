import type { SceneId } from "@/entities/pattern/catalog/horizontal-scaling/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/horizontal-scaling.tsv (guide.ts와 같은 주장만 씁니다)
// 장면과 수치는 research/verify/horizontal-scaling에서 한 머신으로 기록한 로컬 실행입니다
// (14코어 호스트의 colima VM 4 vCPU, 인스턴스마다 vCPU 하나, nginx와 PostgreSQL 17.12는 vCPU 0).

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
        term: "수직 확장",
        gloss: "인스턴스 수는 그대로 두고 한 인스턴스의 CPU, 메모리 같은 용량을 키우는 방식입니다.",
      },
      {
        term: "수평 확장",
        gloss: "같은 인스턴스를 더 띄우고 로드 밸런서가 요청을 나눠 보내 용량을 늘리는 방식입니다.",
      },
      {
        term: "공유 병목",
        gloss:
          "모든 인스턴스가 함께 쓰는 DB나 잠금처럼, 인스턴스를 늘려도 용량이 늘지 않는 구성 요소입니다.",
      },
      {
        term: "범용 확장성 법칙",
        gloss:
          "경합(α)과 일관성 비용(β) 두 계수로 인스턴스 수에 따른 처리량을 어림하는 Gunther의 모델입니다(USL).",
        slug: "universal-scalability-law",
      },
      {
        term: "암달의 법칙",
        gloss:
          "직렬 구간이 남아 있으면 아무리 나눠도 속도 향상에 상한이 있다는 법칙입니다. USL에서 β가 0인 경우입니다.",
        slug: "amdahls-law",
      },
      {
        term: "스티키 세션",
        gloss:
          "같은 클라이언트의 요청을 늘 같은 인스턴스로 보내는 라우팅입니다. 세션 어피니티라고도 합니다.",
        slug: "sticky-session",
      },
    ],
    chapters: [
      {
        keyword: "수직 확장",
        title: "한 인스턴스를 더 큰 머신으로 키우기",
        scene: "vertical",
        body: [
          "부하가 늘면 가장 먼저 떠오르는 방법은 서버를 더 큰 것으로 바꾸는 것입니다. Azure는 VM을 더 큰 크기로 옮기는 것처럼 자원의 용량을 바꾸는 일을 **수직 확장**이라 부릅니다. 코드를 바꿀 필요가 없습니다.",
          "이 장면은 한 머신에서 기록한 로컬 실행입니다. 14코어 호스트의 colima VM(vCPU 4개)에서 Go 서비스 하나를 nginx 뒤에 두고, 요청마다 SHA-256을 100,000번 돌리게 했습니다. 클라이언트 16개가 쉬지 않고 요청하자 vCPU 1개에서 초당 193.1건, 2개에서 376.8건, 3개에서 564.9건을 처리했고, p50 지연은 83.1ms에서 27.0ms로 줄었습니다.",
        ],
        note: {
          kind: "limit",
          text: "머신 크기에는 끝이 있습니다. Figma도 2020년에 AWS에서 가장 큰 물리 인스턴스 하나로 Postgres를 돌리다 그 너머가 필요해졌습니다. Azure는 수직 확장이 재배포 동안 시스템을 잠시 멈추게 하는 경우가 많다고 적었습니다. 같은 크기의 인스턴스를 여러 개 띄우면 어떨까요?",
        },
      },
      {
        keyword: "수평 확장",
        title: "같은 인스턴스를 여러 개 띄우기",
        scene: "scale",
        body: [
          "**수평 확장**은 인스턴스를 더하거나 빼서 용량을 바꿉니다. 새 인스턴스가 뜨는 동안에도 기존 인스턴스는 요청을 계속 받을 수 있습니다. 이 실행의 nginx 설정은 network alias app 하나만 적어 둡니다. nginx는 여러 주소로 풀리는 이름을 여러 서버로 보고, 기본으로 가중 라운드 로빈으로 나눕니다.",
          "vCPU 하나씩 받은 인스턴스를 1개, 2개, 3개로 늘리자 초당 190.1건, 381.8건, 565.1건이었습니다. 인스턴스 3개는 8초 동안 1,511건, 1,509건, 1,501건씩 고르게 받았습니다. 같은 3 vCPU를 인스턴스 하나에 준 수직 확장의 564.9건과 거의 같습니다.",
        ],
        note: {
          kind: "cost",
          text: "인스턴스끼리 나눠 쓰는 것이 없을 때만 이렇게 늡니다. 모든 요청이 같은 DB 한 대를 거치면 어떻게 될까요?",
        },
      },
      {
        keyword: "공유 병목",
        title: "모두가 쓰는 DB 한 대에서 멈추는 처리량",
        scene: "shared",
        body: [
          "같은 인스턴스에 요청마다 PostgreSQL 쿼리를 하나씩 더했습니다. DB는 한 대이고 nginx, 부하 생성기와 vCPU 하나를 나눠 씁니다. 이 기록은 DB와 그 vCPU 중 어느 쪽이 먼저 찼는지 나누지 않습니다. 인스턴스 1개에서 초당 175.3건, 2개에서 236.5건, 3개에서 239.5건으로, 세 번째 인스턴스는 거의 보태지 못했습니다. 8초 동안 인스턴스 하나가 받은 요청은 1개일 때 1,402건, 2개일 때 949건, 3개일 때 640건이었습니다.",
          "Azure는 백엔드 DB가 **공유 병목**이면 웹 서버를 더해도 소용없다고 설명합니다. 상태를 가진 부분이 병목이 되기 쉬워서, 인스턴스를 늘리기 전에 병목부터 찾으라고 권합니다. DB까지 나눠야 한다면 [읽기 복제본](read-replica)이나 [샤딩](sharding)이 다음 단계입니다.",
        ],
        note: {
          kind: "limit",
          text: "몇 개까지 늘릴 가치가 있는지 미리 알면 낭비를 줄일 수 있습니다. 측정값 몇 개로 꺾이는 지점을 어림할 수 있을까요?",
        },
      },
      {
        keyword: "범용 확장성 법칙",
        title: "측정값으로 꺾이는 지점 어림하기",
        scene: "usl",
        body: [
          "Gunther의 **범용 확장성 법칙**(USL)은 인스턴스 N개의 상대 처리량을 C(N) = N / (1 + α(N - 1) + βN(N - 1))로 씁니다. α는 공유 자원을 기다리는 경합, β는 데이터를 서로 맞추는 일관성 비용입니다. β가 0이면 **암달의 법칙**이 되어 처리량이 1/α를 넘지 못하고, β가 0보다 크면 sqrt((1 - α)/β)개에서 정점을 찍고 떨어집니다. Azure도 확장성을 경합과 일관성 계수로 모델링하라고 권합니다.",
          "이 항목의 usl.ts로 두 실행을 맞췄습니다. CPU만 쓰는 쪽은 α 0, β 0.0012로 거의 N배였습니다. DB를 함께 쓰는 쪽은 α 0.2509, β 0.11557이 나와 정점이 인스턴스 2.5개로 어림됩니다. 점이 세 개뿐이라 계수 두 개짜리 곡선이 세 점을 그대로 지나가고, Gunther가 권하는 측정점 여섯 개 이상에 못 미칩니다. 2.5개는 측정이 아니라 대략의 어림이고, 실제 정점은 더 많은 인스턴스로 재야 합니다.",
        ],
        note: {
          kind: "limit",
          text: "처리량만으로는 끝나지 않습니다. 로그인한 사용자의 다음 요청이 다른 인스턴스로 가면 어떻게 될까요?",
        },
      },
      {
        keyword: "스티키 세션",
        title: "세션을 인스턴스 밖에 두기",
        scene: "session",
        body: [
          "같은 서비스가 세션을 자기 메모리에 두게 하고, 200명이 로그인한 뒤 /me를 10번씩 불렀습니다. 인스턴스 1개에서는 2,000건이 모두 성공했지만, 2개에서는 1,005건, 3개에서는 1,327건이 401이었습니다. 라운드 로빈이 다음 요청을 세션이 없는 인스턴스로 보냈기 때문입니다.",
          "nginx에 ip_hash를 더해 **스티키 세션**을 만들자 401은 0건이었지만, 2,000건이 모두 한 인스턴스에 갔습니다. ip_hash는 IPv4 주소의 앞 세 옥텟으로 서버를 고르는데, 이 실행의 요청은 모두 한 컨테이너, 한 IP에서 나왔습니다. 이 결과는 요청이 고정되는 것만 보여 주고, 여러 IP가 어떻게 나뉘는지는 보여 주지 않습니다. Azure도 스티키니스가 많은 요청을 보내는 사용자를 여러 인스턴스에 나누지 못하게 한다고 적었습니다.",
          "세션을 PostgreSQL에 두자 401 없이 684건, 660건, 656건으로 고르게 나뉘었습니다. Twelve-Factor App은 프로세스를 무상태로 두고 세션은 Memcached나 Redis 같은 저장소에 두라고 하며, 스티키 세션에 기대지 말라고 합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Vertical scaling",
        gloss:
          "Growing one instance's capacity, such as CPU and memory, while keeping the number of instances.",
      },
      {
        term: "Horizontal scaling",
        gloss:
          "Adding instances of the same kind and letting a load balancer spread requests over them.",
      },
      {
        term: "Shared bottleneck",
        gloss:
          "A component every instance uses, such as one database or a lock, whose capacity does not grow with the instances.",
      },
      {
        term: "Universal Scalability Law",
        gloss:
          "Gunther's model that estimates throughput by instance count from two coefficients, contention (α) and coherency (β).",
        slug: "universal-scalability-law",
      },
      {
        term: "Amdahl's law",
        gloss:
          "While a serial part remains, the speedup from dividing work has an upper bound. It is the USL with β at 0.",
        slug: "amdahls-law",
      },
      {
        term: "Sticky session",
        gloss:
          "Routing that always sends the same client's requests to the same instance, also called session affinity.",
        slug: "sticky-session",
      },
    ],
    chapters: [
      {
        keyword: "Vertical scaling",
        title: "Grow one instance onto a bigger machine",
        scene: "vertical",
        body: [
          "When load grows, the first idea is usually a bigger server. Azure calls changing a resource's capacity, such as moving to a larger VM size, **vertical scaling**. No code has to change.",
          "This scene is a local run recorded on one machine. One Go service ran behind nginx in a colima VM (4 vCPUs) on a 14-core host, burning 100,000 rounds of SHA-256 per request. With 16 clients sending back to back, it handled 193.1 requests per second on 1 vCPU, 376.8 on 2 and 564.9 on 3, and the p50 latency fell from 83.1 ms to 27.0 ms.",
        ],
        note: {
          kind: "limit",
          text: "Machine sizes end somewhere. Figma ran Postgres on AWS's largest physical instance in 2020 and then needed more. Azure notes that vertical scaling often makes the system temporarily unavailable while it is redeployed. What if several instances of the same size ran instead?",
        },
      },
      {
        keyword: "Horizontal scaling",
        title: "Run several copies of the same instance",
        scene: "scale",
        body: [
          "**Horizontal scaling** changes capacity by adding or removing instances. Existing instances can keep serving while new ones start. The nginx config of this run names only the network alias app: nginx treats a name that resolves to several addresses as several servers and spreads requests by weighted round robin by default.",
          "With 1, 2 and 3 instances of one vCPU each, the service handled 190.1, 381.8 and 565.1 requests per second. The three instances got 1,511, 1,509 and 1,501 requests over 8 seconds, an even split. That is close to the 564.9 of one instance given the same 3 vCPUs.",
        ],
        note: {
          kind: "cost",
          text: "Throughput grows like this only while the instances share nothing. What happens when every request goes through the same single database?",
        },
      },
      {
        keyword: "Shared bottleneck",
        title: "Throughput that stops at one shared database",
        scene: "shared",
        body: [
          "The same instances now also ran one PostgreSQL query per request. There is one database, and it shares a vCPU with nginx and the load generator. The record does not separate the database from that vCPU as the part that filled up first. One instance handled 175.3 requests per second, two 236.5 and three 239.5: the third instance added almost nothing. Over 8 seconds each instance got 1,402 requests with one instance, 949 with two and 640 with three.",
          "Azure says that if the backend database is a **shared bottleneck**, adding web servers won't help. Stateful parts are the most likely bottlenecks, so it advises finding them before adding instances. When the database itself has to be divided, [read replicas](read-replica) or [sharding](sharding) come next.",
        ],
        note: {
          kind: "limit",
          text: "Knowing how many instances are worth adding avoids waste. Can a few measurements estimate where throughput bends?",
        },
      },
      {
        keyword: "Universal Scalability Law",
        title: "Estimate where throughput bends from measurements",
        scene: "usl",
        body: [
          "Gunther's **Universal Scalability Law** (USL) writes the relative throughput of N instances as C(N) = N / (1 + α(N - 1) + βN(N - 1)). α is contention, waiting for shared resources; β is coherency, the cost of keeping data consistent between them. With β at 0 it becomes **Amdahl's law** and throughput never passes 1/α; with β above 0 it peaks at sqrt((1 - α)/β) instances and then falls. Azure also advises modelling scalability with contention and coherency.",
          "This entry's usl.ts fitted both runs. The CPU-only series gave α 0 and β 0.0012, close to N times. The series with the shared database gave α 0.2509 and β 0.11557, an estimated peak at 2.5 instances. With only three points, the two-coefficient curve passes through all three exactly, short of the at least half a dozen points Gunther asks for. The 2.5 is a rough estimate, not a measurement; the real peak has to be measured with more instances.",
        ],
        note: {
          kind: "limit",
          text: "Throughput is not the whole story. What happens when a logged-in user's next request reaches another instance?",
        },
      },
      {
        keyword: "Sticky session",
        title: "Keep sessions outside the instance",
        scene: "session",
        body: [
          "The same service kept sessions in its own memory, and 200 users logged in and called /me 10 times each. With one instance all 2,000 calls succeeded; with two, 1,005 returned 401, and with three, 1,327. Round robin sent the next request to an instance that did not have the session.",
          "Adding ip_hash to nginx made a **sticky session**: no 401s, but all 2,000 calls went to one instance. The ip_hash method picks the server by the first three octets of the IPv4 address, and every request of this run came from one container with one IP. The result shows stickiness only, not how many client IPs would be spread. Azure also notes that stickiness keeps a high-volume user's traffic from being spread across instances.",
          "With sessions in PostgreSQL there were no 401s and the calls split evenly, 684, 660 and 656. The Twelve-Factor App keeps processes stateless, puts session state in a store such as Memcached or Redis, and says sticky sessions should never be relied on.",
        ],
      },
    ],
  },
};
