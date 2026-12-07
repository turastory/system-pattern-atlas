import type { SceneId } from "@/entities/pattern/catalog/microservices/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/microservices.tsv
// 기록한 실행: research/verify/microservices/run.sh (results.tsv, recordedRuns.ts)

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** A scene of the order flow, or "costs" for the recorded costs side by side. */
  readonly scene: SceneId | "costs";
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
        term: "모놀리스",
        gloss: "애플리케이션 전체를 한 단위로 빌드하고 한 프로세스로 배포하는 구조입니다.",
      },
      {
        term: "독립 배포",
        gloss:
          "서비스 하나를 다른 서비스나 애플리케이션 전체를 다시 빌드하지 않고 따로 배포하는 것입니다.",
      },
      {
        term: "네트워크 홉",
        gloss: "요청 하나가 처리되는 동안 프로세스 경계를 넘어 네트워크로 나가는 호출 한 번입니다.",
      },
      {
        term: "부분 실패",
        gloss: "시스템의 일부 서비스만 멈추거나 느려지고 나머지는 계속 도는 상태입니다.",
      },
      {
        term: "사가",
        gloss:
          "여러 서비스에 걸친 작업을 서비스마다의 로컬 트랜잭션으로 나누고, 중간에 실패하면 보상 단계로 앞의 변경을 되돌리는 방식입니다.",
        slug: "saga",
      },
      {
        term: "마이크로서비스 프리미엄",
        gloss:
          "마이크로서비스가 그 자체로 더하는 복잡도 때문에 프로젝트에 붙는 추가 비용과 위험입니다. Martin Fowler의 용어입니다.",
      },
    ],
    chapters: [
      {
        keyword: "모놀리스",
        title: "한 프로세스에서 함수로 부르기",
        scene: "monolith",
        body: [
          "주문을 받으면 재고를 잡고 결제합니다. 처음에는 주문, 재고, 결제가 한 애플리케이션 안의 패키지이고 서로를 함수로 부릅니다. 이런 구조를 **모놀리스**라고 합니다. 한 프로세스에 한 DB이므로 주문 하나를 트랜잭션 하나로 묶을 수 있습니다.",
          "이 항목의 기록은 같은 주문 흐름을 Go 프로그램 하나로 돌렸습니다. 한 프로세스 안에서 SQLite 트랜잭션 하나로 재고 예약과 결제를 묶자, 주문 2,000건의 p50이 11µs였고 네트워크 호출은 0번이었습니다. 1,000건 중 카드가 거절된 200건은 트랜잭션이 롤백돼 남은 예약이 0건이었습니다. 한 머신에서 잰 로컬 값입니다.",
        ],
        note: {
          kind: "limit",
          text: "Lewis와 Fowler는 모놀리스에서 작은 부분을 바꿔도 전체를 다시 빌드하고 배포해야 해서 변경 주기가 서로 묶인다고 지적합니다. 결제 팀의 변경을 기다리는 동안 재고 팀도 배포하지 못합니다. 그렇다면 서비스를 따로 빌드하고 배포하면 어떨까요?",
        },
      },
      {
        keyword: "독립 배포",
        title: "서비스로 나눠 따로 배포하기",
        scene: "deploy",
        body: [
          "Lewis와 Fowler는 마이크로서비스를 애플리케이션 하나를 작은 서비스 여러 개로 만드는 방식으로 정의합니다. 서비스는 비즈니스 기능을 중심으로 나누고, 자동화된 배포로 하나씩 **독립 배포**합니다. 서비스마다 자기 DB를 관리하는 편을 선호합니다. Microsoft도 서비스를 따로 배포할 수 있어 애플리케이션 전체를 다시 빌드하거나 배포하지 않고 서비스를 고칠 수 있다고 설명합니다.",
          "기록한 실행에서 payment/payment.go의 거절 규칙 한 줄을 바꾸고 바이너리 네 개를 다시 빌드했습니다. 모놀리스 바이너리는 sha256이 바뀌었고, 서비스 바이너리 세 개 중에서는 payment-svc만 바뀌었습니다. go list -deps로 보면 모놀리스는 lab 패키지 3개를, 각 서비스는 1개를 링크합니다. 경계는 __depguard__ 규칙으로 지켰습니다. order가 payment 패키지를 직접 import하자 golangci-lint 2.15.0이 1건을 잡았습니다.",
        ],
        note: {
          kind: "cost",
          text: "서비스를 나누자 주문이 재고와 결제를 함수가 아니라 네트워크로 부릅니다. 그 비용은 얼마일까요?",
        },
      },
      {
        keyword: "네트워크 홉",
        title: "함수 호출이 네트워크 호출이 되는 비용",
        scene: "hops",
        body: [
          "Lewis와 Fowler는 원격 호출이 프로세스 안 호출보다 비싸다고 씁니다. 주문 하나가 재고와 결제를 부르면 **네트워크 홉**이 두 번 생깁니다. Microsoft는 서비스가 다른 서비스를 잇달아 부르는 사슬이 길어지면 지연이 문제가 될 수 있으니, 호출이 잦은 API를 피하라고 합니다.",
          "기록한 실행에서 주문 2,000건이 서비스 사이 호출을 4,000번 했습니다. p50은 한 프로세스에서 11µs, 서비스로 나눠 loopback HTTP를 거치면 114µs였고, p99는 26µs와 268µs였습니다. 같은 머신의 loopback이라 실제 네트워크라면 더 늘어납니다. 이 장면은 기록한 p50의 비율대로, 모놀리스가 주문 10건을 끝내는 동안 서비스는 1건을 끝냅니다.",
        ],
        note: {
          kind: "limit",
          text: "네트워크 건너편의 서비스는 주문 서비스가 도는 동안에도 멈추거나 느려질 수 있습니다. 결제 서비스만 느려지면 주문은 어떻게 될까요?",
        },
      },
      {
        keyword: "부분 실패",
        title: "결제 서비스가 느릴 때 기다림을 끊기",
        scene: "slow",
        body: [
          "Lewis와 Fowler는 어느 서비스 호출이든 상대가 없어서 실패할 수 있으니 실패를 전제로 설계하라고 합니다. 함수 호출에는 없던 **부분 실패**입니다. 기록한 실행에서 결제 서비스의 포트를 닫자 주문 20건이 connection refused로 곧바로 실패했습니다.",
          "결제가 건마다 2초 걸리게 하자, 타임아웃이 없을 때 주문 5건에 10,006ms가 걸렸습니다. 클라이언트에 300ms [타임아웃](timeout)을 두자 주문 20건이 각각 302ms 안에 실패했고 모두 6,021ms였습니다. 실패 3번에 열리는 [서킷 브레이커](circuit-breaker)를 더하자 결제는 3번만 불렸고 20건이 920ms에 끝났습니다. Microsoft도 서비스 하나가 멈춰도 앞단이 장애를 제대로 다루면 전체가 멈추지 않는다며 서킷 브레이커를 예로 듭니다.",
          "타임아웃은 상대가 일을 안 했다는 뜻이 아닙니다. 이 실행에서 주문 20건은 모두 실패로 끝났지만, 결제 서비스는 호출자가 떠난 뒤에도 20건을 모두 결제했습니다. lab의 느린 결제 핸들러를 호출자가 끊겨도 결제를 끝내도록 일부러 만든 결과입니다. 요청 취소를 확인하는 핸들러라면 중간에 멈출 수 있지만, 호출자는 어느 쪽인지 알 수 없습니다. 같은 요청을 다시 받아도 한 번만 처리하려면 [멱등성 키](idempotency-key)나 결과 조회가 필요합니다.",
        ],
        note: {
          kind: "limit",
          text: "이제 주문 하나가 재고 서비스의 DB와 결제 서비스의 DB에 걸칩니다. 두 DB를 묶는 트랜잭션은 없습니다. 그렇다면 결제가 실패했을 때 이미 잡은 재고는 누가 되돌릴까요?",
        },
      },
      {
        keyword: "사가",
        title: "결제가 실패하면 잡은 재고를 보상으로 되돌리기",
        scene: "saga",
        body: [
          "Lewis와 Fowler는 분산 트랜잭션은 구현하기 어렵기로 유명해서 마이크로서비스는 서비스 사이를 트랜잭션 없이 조율하고, 일관성은 결국 일관성일 수 있다고 씁니다. Microsoft도 여러 서비스에 걸친 변경은 ACID 트랜잭션이 되기 어렵다고 설명합니다.",
          "기록한 실행에서 주문 1,000건 중 200건의 카드가 거절됐습니다. 서비스로 나눈 뒤 아무것도 하지 않자 예약 1,000건에 결제 800건으로 예약 200건이 남았습니다. 결제가 실패하면 주문 서비스가 재고 서비스에 예약 해제를 보내는 **사가**의 보상 단계를 넣자 남은 예약이 0건이 됐습니다. 되돌리는 단계는 [보상 트랜잭션](compensating-transaction)에서 다룹니다.",
          "보상 단계도 주문 프로세스가 살아 있어야 보낼 수 있습니다. 예약 직후 프로세스가 죽는 경우를 코드에서 바로 반환하는 방식으로 흉내 내, 그런 주문 20건을 넣자 예약 20건이 남았습니다. 다음 단계를 DB 변경과 같은 트랜잭션에 기록해 두고 따로 보내는 방법이 [트랜잭셔널 아웃박스](transactional-outbox)입니다.",
        ],
        note: {
          kind: "cost",
          text: "타임아웃, 서킷 브레이커, 보상 단계, 아웃박스는 모두 서비스를 나눴기 때문에 생긴 일입니다. 이 비용을 언제 낼 만할까요?",
        },
      },
      {
        keyword: "마이크로서비스 프리미엄",
        title: "모놀리스로 시작해 경계가 보이면 나누기",
        scene: "costs",
        body: [
          "Fowler는 마이크로서비스가 그 자체로 복잡도를 더해 프로젝트의 비용과 위험에 **마이크로서비스 프리미엄**이 붙는다고 하고, 모놀리스로 다루기에 너무 복잡한 시스템이 아니면 마이크로서비스를 고려하지도 말라고 권합니다. MonolithFirst에서는 성공한 마이크로서비스 사례 대부분이 너무 커진 모놀리스를 나눈 것이고, 처음부터 마이크로서비스로 만든 시스템은 대부분 심각한 문제를 겪었다고 관찰합니다. 경계를 처음부터 맞히기 어렵고, 서비스 사이로 기능을 옮기는 리팩터링은 모놀리스 안보다 훨씬 어렵기 때문입니다.",
          "이 장면은 기록한 실행의 비용을 나란히 보여 줍니다. 결제 한 줄 변경에 다시 빌드한 바이너리, 주문당 네트워크 호출, p50, 결제가 느릴 때 둘 장치, 보상 없이 남은 예약입니다. 서비스 경계는 [바운디드 컨텍스트](bounded-context)에 맞춰야 함께 바뀌는 서비스가 줄어듭니다. Lewis와 Fowler도 두 서비스를 매번 함께 바꾸고 있다면 합쳐야 한다는 신호라고 씁니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Monolith",
        gloss: "An application built as a single unit and deployed as one process.",
      },
      {
        term: "Independent deployment",
        gloss:
          "Deploying one service without rebuilding or redeploying the other services or the whole application.",
      },
      {
        term: "Network hop",
        gloss:
          "One call that leaves the process and crosses the network while a single request is served.",
      },
      {
        term: "Partial failure",
        gloss: "Some services of a system are down or slow while the rest keep running.",
      },
      {
        term: "Saga",
        gloss:
          "A cross-service operation split into a local transaction per service, where a failure part way runs compensating steps that undo the earlier changes.",
        slug: "saga",
      },
      {
        term: "Microservice premium",
        gloss:
          "The extra cost and risk microservices add to a project through the complexity they bring on their own account; Martin Fowler's term.",
      },
    ],
    chapters: [
      {
        keyword: "Monolith",
        title: "Call functions in one process",
        scene: "monolith",
        body: [
          "An order reserves stock and then charges the card. At first, order, inventory and payment are packages in one application that call each other as functions. This is a **monolith**. With one process and one database, a whole order fits in one transaction.",
          "The recorded runs for this entry ran the same order flow in one Go program. In one process, with one SQLite transaction around the reservation and the charge, 2,000 orders had a p50 of 11 µs and made no network calls. Of 1,000 orders, the 200 with a declined card rolled back, leaving no reservations behind. These are local values from one machine.",
        ],
        note: {
          kind: "limit",
          text: "Lewis and Fowler point out that in a monolith change cycles are tied together: a change to a small part means rebuilding and redeploying the whole. While the payment team's change waits, the inventory team cannot ship either. So what if each service were built and deployed on its own?",
        },
      },
      {
        keyword: "Independent deployment",
        title: "Split into services that deploy on their own",
        scene: "deploy",
        body: [
          "Lewis and Fowler define the microservice style as developing a single application as a suite of small services, built around business capabilities and capable of **independent deployment** by fully automated deployment machinery. They prefer letting each service manage its own database. Microsoft also notes that because services can be deployed independently, teams can update a service without rebuilding or redeploying the entire application.",
          "In the recorded run, one line of the decline rule in payment/payment.go changed and all four binaries were rebuilt. The monolith binary's sha256 changed; of the three service binaries, only payment-svc changed. By go list -deps the monolith links 3 lab packages and each service 1. A __depguard__ rule kept the boundary: when order imported the payment package directly, golangci-lint 2.15.0 reported 1 issue.",
        ],
        note: {
          kind: "cost",
          text: "Now the order calls inventory and payment over the network instead of as functions. What does that cost?",
        },
      },
      {
        keyword: "Network hop",
        title: "When a function call becomes a network call",
        scene: "hops",
        body: [
          "Lewis and Fowler write that remote calls are more expensive than in-process calls. An order that calls inventory and payment makes two **network hops**. Microsoft warns that a long chain of service dependencies adds latency, and advises avoiding chatty APIs.",
          "In the recorded run 2,000 orders made 4,000 calls between services. The p50 was 11 µs in one process and 114 µs split into services over loopback HTTP; the p99 was 26 µs and 268 µs. That is loopback on one machine; a real network adds more. This scene follows the ratio of the recorded medians: the monolith finishes 10 orders while the services finish 1.",
        ],
        note: {
          kind: "limit",
          text: "A service across the network can stop or slow down while the order service keeps running. What happens to orders when only payment slows down?",
        },
      },
      {
        keyword: "Partial failure",
        title: "Stop waiting when payment is slow",
        scene: "slow",
        body: [
          "Lewis and Fowler write that any service call could fail due to unavailability of the supplier, so services must be designed for failure. This is **partial failure**, which function calls never had. In the recorded run, with the payment service's port closed, 20 orders failed at once with connection refused.",
          "With payment taking 2 s per charge and no timeout, 5 orders took 10,006 ms. With a 300 ms client [timeout](timeout), 20 orders each failed within 302 ms, 6,021 ms in all. Adding a [circuit breaker](circuit-breaker) that opens after 3 failures, payment was called only 3 times and the 20 orders ended in 920 ms. Microsoft also notes that one unavailable microservice need not disrupt the whole application when upstream services handle faults correctly, naming the circuit breaker.",
          "A timeout does not mean the other side did nothing. In this run all 20 orders ended as failures, yet the payment service went on to charge all 20 after the caller left. The lab's slow payment handler was written on purpose to finish the charge after the caller disconnects. A handler that checks for cancellation might stop part way, but the caller cannot tell which happened. Handling the same request only once needs an [idempotency key](idempotency-key) or a status query.",
        ],
        note: {
          kind: "limit",
          text: "One order now spans the inventory service's database and the payment service's database, with no transaction around both. So when the charge fails, who puts the reserved stock back?",
        },
      },
      {
        keyword: "Saga",
        title: "Undo the reservation when the charge fails",
        scene: "saga",
        body: [
          "Lewis and Fowler write that distributed transactions are notoriously difficult to implement, so microservice architectures emphasize transactionless coordination between services, with explicit recognition that consistency may only be eventual. Microsoft also notes that a change persisted by more than one service is unlikely to be one ACID transaction.",
          "In the recorded run 200 of 1,000 orders had a declined card. Split into services with nothing added, 1,000 reservations met 800 charges and 200 reservations were left behind. Adding the compensating step of a **saga**, where the order service asks inventory to release the reservation when the charge fails, left none. Undo steps are covered in [compensating transaction](compensating-transaction).",
          "The compensating step also needs the order process to be alive to send it. Simulating a process that dies right after reserving by returning early in code, 20 such orders left 20 reservations behind. Recording the next step in the same transaction as the database change and sending it separately is the [transactional outbox](transactional-outbox).",
        ],
        note: {
          kind: "cost",
          text: "Timeouts, circuit breakers, compensating steps and outboxes are all there because the services were split. When is that worth paying for?",
        },
      },
      {
        keyword: "Microservice premium",
        title: "Start with a monolith and split where the boundaries show",
        scene: "costs",
        body: [
          "Fowler writes that microservices introduce complexity on their own account, adding a **microservice premium** to a project's cost and risk, and advises not to even consider microservices unless the system is too complex to manage as a monolith. In MonolithFirst he observes that almost all successful microservice stories started with a monolith that got too big and was broken up, and that systems built as microservices from scratch mostly ended up in serious trouble. Boundaries are hard to get right at the beginning, and refactoring functionality between services is much harder than in a monolith.",
          "This scene puts the recorded costs side by side: binaries rebuilt for one line of payment, network calls per order, p50, what to add when payment is slow, and reservations left without compensation. Drawing service boundaries along [bounded contexts](bounded-context) keeps fewer services changing together. Lewis and Fowler also write that repeatedly changing two services together is a sign they should be merged.",
        ],
      },
    ],
  },
};
