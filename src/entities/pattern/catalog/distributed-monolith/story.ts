import type { SceneId } from "@/entities/pattern/catalog/distributed-monolith/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/distributed-monolith.tsv (guide.ts와 같은 주장만 씁니다)
// 수치는 시드 고정 모델(snippets/distributed-monolith/coupling.go)의 기록(recordedRuns.ts)입니다.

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
        term: "독립 배포",
        gloss: "서비스 하나를 다른 서비스의 배포를 기다리지 않고 혼자 배포할 수 있는 성질입니다.",
      },
      {
        term: "분산 모놀리스",
        gloss: "서비스는 여럿인데 모두 함께 배포해야 하고 함께 장애가 나는 구조입니다.",
      },
      {
        term: "동기 호출",
        gloss:
          "응답을 받을 때까지 요청이 기다리는 호출입니다. 경로의 서비스가 모두 살아 있어야 답합니다.",
        slug: "synchronous-chain",
      },
      {
        term: "바운디드 컨텍스트",
        gloss:
          "한 모델이 정의되고 적용되는 경계입니다. 서비스가 자기 데이터와 계약을 소유하는 단위가 됩니다.",
        slug: "bounded-context",
      },
      {
        term: "계약 테스트",
        gloss:
          "소비자가 읽는 필드를 계약으로 남기고, 제공자 버전이 그 계약을 지키는지 배포 전에 확인합니다.",
        slug: "contract-testing",
      },
    ],
    chapters: [
      {
        keyword: "독립 배포",
        title: "다섯 서비스가 한 모델을 함께 쓰기",
        scene: "split",
        body: [
          "주문 시스템을 order, payment, inventory, shipping, notify의 다섯 서비스로 나눴습니다. 다섯 서비스는 같은 주문 모델 패키지를 컴파일해 쓰고, order는 주문 요청마다 나머지 넷을 동기로 부릅니다.",
          "Lewis와 Fowler는 [마이크로서비스](microservices)를 따로 배포할 수 있는 서비스의 묶음으로 정의합니다. payment가 자기 로직만 고치면 payment만 배포합니다. Newman은 마이크로서비스를 고르는 이유 중 자신이 거듭 돌아오는 것이 **독립 배포(independent deployability)**라고 말합니다.",
        ],
        note: {
          kind: "limit",
          text: "공유 모델의 필드를 바꾸는 변경은 다릅니다. 다섯 서비스가 같은 패키지를 컴파일하고 엄격하게 디코딩하면, 새 필드는 모두가 새 버전을 돌릴 때에만 동작합니다. 그러면 배포는 어떻게 될까요?",
        },
      },
      {
        keyword: "분산 모놀리스",
        title: "필드 하나에 다섯 서비스를 함께 배포하기",
        scene: "lockstep",
        body: [
          "Newman은 서비스는 여럿인데 모든 것을 같은 때 배포해야 하는 구조를 **분산 모놀리스(distributed monolith)**라 부르고, 모놀리스 중 최악이라고 경고합니다. 무엇이든 내보내려면 팀들이 많이 조율해야 합니다.",
          "이 시뮬레이션에서 변경 200개 중 87개가 공유 모델의 필드를 바꿨고, 그때마다 다섯 서비스가 한 릴리스로 함께 나갔습니다. 변경 하나가 건드린 서비스는 평균 2.74개, 배포는 모두 548번이었습니다.",
          "Segment는 공유 라이브러리 변경을 테스트하고 배포하는 일이 모든 목적지 서비스에 영향을 줬고, 모놀리스로 합친 뒤에는 공유 라이브러리 하나를 바꾸려고 140개 넘는 서비스를 배포할 필요가 없어졌다고 씁니다. Newman은 릴리스 조율을 전담하는 사람이 있으면 이 구조일 가능성이 높고, 릴리스 트레인을 너무 오래 유지하면 이 구조에 이른다고 봅니다.",
        ],
        note: {
          kind: "limit",
          text: "함께 묶인 것은 배포만이 아닙니다. 주문 요청은 다섯 서비스가 모두 답해야 끝납니다. 그중 하나가 죽으면 어떻게 될까요?",
        },
      },
      {
        keyword: "동기 호출",
        title: "서비스 하나가 죽으면 멈추는 주문",
        scene: "chain",
        body: [
          "order는 네 서비스를 **동기 호출**로 부르고, 넷이 모두 답해야 주문을 받습니다. 이 시뮬레이션에서 order를 포함한 다섯 서비스가 요청마다 1% 확률로 실패하게 하자 주문 10,000건 중 95.10%만 성공했습니다. notify가 내려가자 주문 알림 하나 때문에 10,000건이 모두 실패했습니다.",
          "Microsoft는 서비스 하나가 내려가도 위쪽 서비스가 장애를 제대로 다루면 애플리케이션 전체가 멈추지 않는다고 설명합니다. 그 조건이 빠지면 한 서비스의 장애가 [연쇄 장애](cascading-failure)로 이어집니다. Uber는 장애 원인 하나를 찾으려고 12개 팀의 서비스 50개쯤을 살펴야 했다고 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "Lewis와 Fowler는 두 서비스를 거듭 함께 바꾸고 있다면 합쳐야 한다는 신호라고 씁니다. 함께 바뀌는 것을 한 서비스 안에 두려면 경계를 어디에 그어야 할까요?",
        },
      },
      {
        keyword: "바운디드 컨텍스트",
        title: "데이터와 계약을 서비스마다 소유하기",
        scene: "bounded",
        body: [
          "Microsoft는 서비스 하나가 **바운디드 컨텍스트** 안의 비즈니스 기능 하나를 맡고, 데이터 저장소는 그 데이터를 가진 서비스만 쓰게 하라고 설명합니다. 함께 바뀔 기능은 함께 묶어 배포하라고도 합니다. 서비스마다 자기 모델을 두면 공유 모델 패키지가 사라집니다.",
          "필드를 바꿀 때는 [확장 후 축소](expand-contract)로 나눕니다. payment가 옛 필드와 새 필드를 함께 내보내고, 그 필드를 읽는 서비스가 각자 옮긴 뒤, payment가 옛 필드를 지웁니다. 이 시뮬레이션에서 같은 변경 200개를 이렇게 나누자 변경당 서비스는 1.73개, 함께 배포한 릴리스는 0번이었고, 배포는 548번에서 419번으로 줄었습니다.",
          "Uber는 관련 서비스를 도메인으로 묶고 도메인마다 게이트웨이를 입구로 두는 DOMA로 옮겼습니다. 서비스 약 2,200개를 도메인 70개쯤으로 분류했고, 플랫폼의 새 기능 연동 시간이 25에서 50% 줄었다고 밝혔습니다.",
        ],
        note: {
          kind: "cost",
          text: "계약을 바꾸는 변경은 릴리스 여러 번을 순서대로 거쳐야 하고, 그동안 옛 필드와 새 필드를 함께 유지합니다. Newman은 독립 배포를 원하면 하위 호환성이 필요하다고 말합니다. 배포는 풀었지만 notify가 내려가면 주문은 여전히 실패합니다. 주문에 꼭 필요하지 않은 호출은 어떻게 할까요?",
        },
      },
      {
        keyword: "비동기 이벤트",
        title: "주문에 꼭 필요한 호출만 동기로 두기",
        scene: "async",
        body: [
          "배송 준비와 알림은 주문을 받은 뒤에 해도 됩니다. order는 payment와 inventory만 동기로 부르고, shipping과 notify는 큐에서 주문 접수 이벤트를 읽습니다. Microsoft는 서비스들이 비동기 메시징으로 통신하게 설계하는 것을 장애를 격리하는 방법으로 듭니다.",
          "이 시뮬레이션에서 같은 1% 실패에 주문 성공률은 97.01%였습니다. notify가 내려가도 주문은 97.01%가 성공했고, 이벤트 전달 9,803건(알림 9,701건, 배송 102건)이 큐에서 다시 보낼 때를 기다렸습니다.",
        ],
        note: {
          kind: "cost",
          text: "알림은 늦게 나가고, 쌓인 메시지는 notify가 돌아온 뒤 비워야 합니다. 쌓이는 속도를 지켜보는 일은 [큐 적체](queue-backlog)에서 다룹니다. 마지막으로, 서비스 하나를 혼자 배포해도 안전한지는 어떻게 알 수 있을까요?",
        },
      },
      {
        keyword: "계약 테스트",
        title: "함께 배포하지 않고 호환 확인하기",
        scene: "contract",
        body: [
          "**계약 테스트**는 소비자가 읽는 필드를 계약으로 남깁니다. Pact의 can-i-deploy는 배포하려는 버전이 그 환경에 이미 있는 다른 애플리케이션의 버전과 호환되는지 확인하고, 안전하면 0, 아니면 1로 끝납니다. 배포 뒤에는 record-deployment로 배포를 기록합니다.",
          "contract.ts로 amount를 amountMinor로 바꾸는 후보를 검사하면 notify가 amount를 읽어 배포할 수 없다고 나옵니다. 옛 필드와 새 필드를 함께 내보내는 확장 단계는 바로 배포할 수 있습니다. payment-deploy.yml은 payment의 코드와 계약이 바뀔 때만 돌고, can-i-deploy를 통과한 뒤 payment만 배포합니다. actionlint 1.7.7은 이 파일에서 지적 사항을 찾지 못했습니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Independent deployability",
        gloss: "A service can be deployed on its own without waiting for other services' releases.",
      },
      {
        term: "Distributed monolith",
        gloss: "Many services that all have to be deployed together and fail together.",
      },
      {
        term: "Synchronous call",
        gloss:
          "A call where the request waits for the answer; it succeeds only if every service on the path is up.",
        slug: "synchronous-chain",
      },
      {
        term: "Bounded context",
        gloss:
          "The boundary within which a model is defined and applies; a service owns its data and contract along it.",
        slug: "bounded-context",
      },
      {
        term: "Contract testing",
        gloss:
          "Consumers record the fields they read as a contract, and a provider version is checked against it before it deploys.",
        slug: "contract-testing",
      },
    ],
    chapters: [
      {
        keyword: "Independent deployability",
        title: "Five services sharing one model",
        scene: "split",
        body: [
          "The order system is split into five services: order, payment, inventory, shipping and notify. All five compile the same order model package, and for every order request order calls the other four synchronously.",
          "Lewis and Fowler define [microservices](microservices) as a suite of independently deployable services. When payment changes only its own logic, only payment deploys. Newman says that among the reasons to pick microservices, the one he keeps coming back to is **independent deployability**.",
        ],
        note: {
          kind: "limit",
          text: "A change to a field of the shared model is different. When five services compile the same package and decode it strictly, the new field only works once every one of them runs the new version. What happens to the deploys then?",
        },
      },
      {
        keyword: "Distributed monolith",
        title: "One field, five services deployed together",
        scene: "lockstep",
        body: [
          "Newman calls many services where everything has to be deployed at the same time a **distributed monolith**, and warns that it is the worst of the monoliths. Shipping anything takes heavy coordination between teams.",
          "In this simulation 87 of 200 changes altered a field of the shared model, and each time all five services went out in one release. A change touched 2.74 services on average, and there were 548 deploys in all.",
          "Segment writes that testing and deploying changes to its shared libraries impacted all of its destination services, and that after merging them into a monolith it no longer had to deploy 140+ services for a change to one shared library. Newman says that a full-time release coordination role means you probably have this structure, and that sticking with release trains for too long ends in it.",
        ],
        note: {
          kind: "limit",
          text: "Deploys aren't the only thing tied together. An order request ends only when all five services answer. What happens when one of them is down?",
        },
      },
      {
        keyword: "Synchronous call",
        title: "One service down stops every order",
        scene: "chain",
        body: [
          "order makes a **synchronous call** to each of the four services and accepts the order only when all four answer. In this simulation, with each of the five services, order included, failing a request with probability 1%, only 95.10% of 10,000 orders succeeded. With notify down, all 10,000 failed because of the order notification alone.",
          "Microsoft explains that an unavailable service doesn't disrupt the entire application as long as the upstream services handle faults correctly. Without that condition, one service's failure turns into a [cascading failure](cascading-failure). Uber writes that finding one root cause meant working through around 50 services across 12 teams.",
        ],
        note: {
          kind: "limit",
          text: "Lewis and Fowler write that repeatedly changing two services together is a sign they should be merged. Where should the boundaries go so that what changes together stays inside one service?",
        },
      },
      {
        keyword: "Bounded context",
        title: "Each service owns its data and contract",
        scene: "bounded",
        body: [
          "Microsoft explains that each service should implement a single business capability within a **bounded context**, and that data storage should be private to the service that owns the data. It also says that functions likely to change together should be deployed together. With a model per service, the shared model package goes away.",
          "A field change is split with [expand and contract](expand-contract): payment returns the old and the new field, each service that reads it moves on its own schedule, and then payment drops the old field. In this simulation the same 200 changes split this way touched 1.73 services per change, had 0 joint releases, and needed 419 deploys instead of 548.",
          "Uber moved to DOMA, grouping related services into domains with a gateway as each domain's entry point. It classified about 2,200 services into about 70 domains and reported that platforms cut new feature onboarding time by 25 to 50%.",
        ],
        note: {
          kind: "cost",
          text: "A contract change goes through several releases in order, and the old and new fields live side by side meanwhile. Newman says that if you want independent deployability, you need backwards compatibility. Deploys are free now, but orders still fail when notify is down. What about the calls an order doesn't need?",
        },
      },
      {
        keyword: "Asynchronous event",
        title: "Keep only the calls an order needs synchronous",
        scene: "async",
        body: [
          "Shipping preparation and notification can happen after the order is accepted. order calls only payment and inventory synchronously, and shipping and notify read an order-placed event from a queue. Microsoft gives designing services to communicate through asynchronous messaging as one way to isolate faults.",
          "In this simulation, with the same 1% failures, 97.01% of orders succeeded. With notify down, 97.01% of orders still succeeded, and 9,803 deliveries (9,701 notifications and 102 shipping events) waited in the queue to be sent again.",
        ],
        note: {
          kind: "cost",
          text: "Notifications go out late, and the messages that piled up have to be drained when notify is back. Watching how fast they pile up is covered in [queue backlog](queue-backlog). Finally, how do you know a service is safe to deploy on its own?",
        },
      },
      {
        keyword: "Contract testing",
        title: "Check compatibility without deploying together",
        scene: "contract",
        body: [
          "**Contract testing** records the fields consumers read as contracts. Pact's can-i-deploy checks whether the version about to be deployed is compatible with the versions of other applications already in that environment, and exits 0 when it is safe and 1 when it isn't. After the deploy, record-deployment records it.",
          "Checking a candidate that renames amount to amountMinor with contract.ts says it can't deploy, because notify reads amount. The expand step, which returns the old and new field together, can deploy right away. payment-deploy.yml runs only when payment's code or contract changes, and deploys only payment after can-i-deploy passes. actionlint 1.7.7 found nothing to report in this file.",
        ],
      },
    ],
  },
};
