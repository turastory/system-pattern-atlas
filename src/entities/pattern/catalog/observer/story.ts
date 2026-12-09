import type { SceneId } from "@/entities/pattern/catalog/observer/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/observer.tsv
// 기록한 실행: research/verify/observer/run.sh (results.tsv, recordedRuns.ts)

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
        term: "옵서버",
        gloss:
          "한 객체의 상태가 바뀌면 의존하는 객체들이 모두 알림을 받고 갱신되게 하는 행위 패턴입니다.",
      },
      {
        term: "주체",
        gloss:
          "상태를 갖고, 바뀌면 구독한 옵서버들에 알리는 객체입니다. 옵서버의 구체 클래스는 모릅니다.",
      },
      {
        term: "구독 해제",
        gloss: "더 듣지 않을 옵서버를 주체의 목록에서 빼는 일입니다.",
      },
      {
        term: "동기 알림",
        gloss: "주체가 알림을 보낸 호출 안에서 옵서버를 차례로 실행하는 방식입니다.",
      },
      {
        term: "발행-구독",
        gloss:
          "발행자와 구독자 사이에 브로커를 두고, 브로커가 메시지를 관심 있는 구독자마다 전하는 방식입니다.",
      },
    ],
    chapters: [
      {
        keyword: "직접 호출",
        title: "주문 서비스가 알릴 곳을 하나씩 부르기",
        scene: "direct",
        body: [
          "주문을 저장하면 확인 메일을 보내고, 매출을 기록하고, 포인트를 쌓아야 합니다. 가장 쉬운 길은 주문 서비스가 이 세 패키지를 import해 차례로 부르는 것입니다.",
          "이 항목의 기록은 Go로 작은 lab을 만들어 셌습니다. orders 패키지는 analytics, email, loyalty 3개에 의존했고(go list -deps), orders.go의 OrderPlaced 호출은 3곳이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "orders가 알릴 곳을 모두 알고 있습니다. 알릴 곳이 하나 늘면 어떻게 될까요?",
        },
      },
      {
        keyword: "알릴 곳 추가",
        title: "알릴 곳 하나가 늘면 주문 서비스를 고치는 문제",
        scene: "addDirect",
        body: [
          "송장을 만드는 invoice 패키지를 넷째로 붙였습니다. 기록한 실행에서 기존 파일 3개가 바뀌었고, 그중 2개가 orders 패키지의 orders.go와 orders_test.go였습니다. 10줄이 늘고 1줄이 줄었으며, orders가 의존하는 패키지는 3개에서 4개가 됐습니다.",
          "Microsoft의 발행-구독 패턴 문서는 보내는 쪽이 받는 쪽과 직접 통신하면 모든 받는 쪽을 알아야 하고, 받는 쪽을 더하거나 빼려면 보내는 쪽을 바꿔야 한다고 설명합니다.",
        ],
        note: {
          kind: "limit",
          text: "주문 서비스는 누가 알림을 받는지 몰라도 됩니다. 그렇다면 받는 쪽이 스스로 목록에 등록하고, 주문 서비스는 그 목록에만 알리면 어떨까요? 이것이 **옵서버**입니다.",
        },
      },
      {
        keyword: "옵서버",
        title: "구독한 목록에 알리고 누가 듣는지는 모르기",
        scene: "observer",
        body: [
          "GoF의 **옵서버**는 객체 사이에 일대다 의존을 정의해, 한 객체의 상태가 바뀌면 의존하는 객체들이 모두 알림을 받고 자동으로 갱신되게 합니다. 상태를 가진 쪽이 **주체**입니다. 주체는 Observer 인터페이스를 따르는 목록만 알고 옵서버의 구체 클래스는 모릅니다. GoF는 이 패턴으로 주체나 다른 옵서버를 고치지 않고 옵서버를 더할 수 있다고 씁니다.",
          "lab의 orders는 Observer 인터페이스와 Subscribe만 두고 구독자 패키지를 하나도 import하지 않습니다. 같은 invoice 추가에서 바뀐 기존 파일은 연결 코드 cmd/app/main.go 하나(2줄 추가)였고, orders 파일은 0개였습니다.",
          "이 항목의 설정 예시는 golangci-lint depguard로 orders가 구독자 패키지를 import하면 오류를 냅니다. 기록한 실행에서 직접 부르는 쪽은 invoice를 붙인 뒤 4건, 옵서버 쪽은 0건이었습니다.",
        ],
        note: {
          kind: "cost",
          text: "구독을 끝내는 일은 Subscribe를 부른 쪽이 맡습니다. 주체보다 먼저 사라지는 옵서버가 구독을 끊지 않으면 어떻게 될까요?",
        },
      },
      {
        keyword: "구독 해제",
        title: "끊지 않은 구독이 쌓이는 문제",
        scene: "lapsed",
        body: [
          "주체는 목록의 리스너를 참조로 붙잡습니다. Node.js 24.21.0의 EventEmitter에 짧게 사는 위젯 1000개가 리스너를 등록하고 끊지 않은 기록(한 기기에서 한 번 실행)에서 리스너는 1000개가 남았고, GC 뒤 힙은 62.7 MiB 늘었습니다. 리스너마다 클로저가 위젯 데이터(숫자 8192개)를 붙잡고 있었습니다. 언마운트 때 off로 **구독 해제**하자 리스너는 0개, 힙 증가는 0.0 MiB였습니다.",
          "Node.js 문서는 한 이벤트에 리스너가 10개를 넘으면 기본으로 경고를 내고, 이 기본값이 메모리 누수를 찾는 데 도움이 된다고 설명합니다. 이 실행에서는 11번째 리스너에서 MaxListenersExceededWarning이 한 번 나왔습니다. 경고일 뿐 제한은 아니어서 1000개가 모두 등록됐습니다.",
          "MDN에 따르면 addEventListener의 signal 옵션은 abort() 때 리스너를 지웁니다. 이 항목의 Subject도 AbortSignal을 받고, 같은 실행에서 리스너 0개를 남겼습니다.",
        ],
        note: {
          kind: "limit",
          text: "구독을 잘 끊어도 알림은 주체의 호출 안에서 실행됩니다. 옵서버 하나가 느리면 어떻게 될까요?",
        },
      },
      {
        keyword: "동기 알림",
        title: "느린 옵서버 하나가 주문 처리를 붙잡는 문제",
        scene: "slow",
        body: [
          "Node.js의 EventEmitter는 모든 리스너를 등록한 순서대로 동기로 부릅니다. 문서는 이 **동기 알림**이 이벤트 순서를 지키고 경쟁 조건을 피하게 돕는다고 설명합니다. 이 항목의 기록에서 가운데 리스너가 50 ms 동안 동기로 일하자 emit()은 한 기기에서 5번 잰 중앙값 50.03 ms 뒤에 돌아왔고, 호출자는 세 리스너가 끝난 뒤에야 다음 줄로 갔습니다.",
          "GoF도 옵서버는 서로의 존재를 몰라 주체를 바꾸는 최종 비용을 모를 수 있고, 사소해 보이는 연산이 갱신의 연쇄를 일으킬 수 있다고 경고합니다.",
          "Node.js 문서는 리스너가 setImmediate()나 process.nextTick()으로 비동기로 넘어갈 수 있다고 설명합니다. 같은 일을 setImmediate로 미루자 emit()은 0.02 ms에 돌아왔고 report는 호출자 다음에 실행됐습니다. 일은 같은 이벤트 루프에서 나중에 할 뿐 줄지 않습니다. 옵서버를 큐 뒤로 옮기면 쌓이는 양을 다뤄야 하고, Reactive Streams는 받는 쪽이 임의의 양을 버퍼링하지 않게 [배압](backpressure)을 모델에 넣었습니다.",
        ],
        note: {
          kind: "limit",
          text: "느린 것보다 나쁜 경우도 있습니다. 옵서버 하나가 예외를 던지면 나머지 옵서버는 알림을 받을까요?",
        },
      },
      {
        keyword: "옵서버 예외",
        title: "던진 예외 하나가 나머지 알림을 끊는 문제",
        scene: "throws",
        body: [
          "세 리스너 중 가운데가 예외를 던진 기록입니다. EventEmitter에서는 email과 analytics만 불렸고 loyalty는 불리지 않았으며, 예외는 emit()을 부른 쪽으로 올라갔습니다. Node.js의 EventTarget은 문서대로 나머지 핸들러를 계속 불렀고, 예외는 process.nextTick에서 잡히지 않은 예외가 됐습니다. 기본 설정이면 이 예외로 프로세스가 끝납니다.",
          "이 항목의 Subject는 리스너마다 예외를 잡아 세 리스너를 모두 부르고, 예외 1개를 호출자에게 돌려줍니다. Go 예시는 panic을 recover로 잡아 같은 방식으로 다룹니다.",
          "알림이 프로세스 밖으로 나가야 하면 **발행-구독**으로 넘어갑니다. Microsoft는 브로커를 두면 구독자 하나의 실패가 발행자나 다른 구독자에 영향을 주지 않고, 브로커가 회복한 구독자를 위해 메시지를 보관한다고 설명합니다. 대신 [최소 한 번 전달](delivery-semantics)은 중복을 만들 수 있어 구독자를 [멱등 컨슈머](idempotent-consumer)로 만들어야 하고, 처리할 수 없는 메시지는 Service Bus 같은 브로커가 [데드 레터 큐](dead-letter-queue)로 뺍니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Observer",
        gloss:
          "A behavioral pattern where, when one object changes state, all its dependents are notified and updated.",
      },
      {
        term: "Subject",
        gloss:
          "The object that holds the state and notifies its subscribed observers when it changes, without knowing their concrete classes.",
      },
      {
        term: "Unsubscribe",
        gloss: "Taking an observer that no longer listens off the subject's list.",
      },
      {
        term: "Synchronous notification",
        gloss:
          "The subject runs its observers one after another inside the call that notifies them.",
      },
      {
        term: "Publish-subscribe",
        gloss:
          "A broker between publishers and subscribers copies each message to every subscriber interested in it.",
      },
    ],
    chapters: [
      {
        keyword: "Direct calls",
        title: "The order service calls each part it informs",
        scene: "direct",
        body: [
          "After an order is stored, a confirmation email goes out, the sale is recorded and loyalty points are added. The easiest path is for the order service to import these three packages and call them in turn.",
          "The recorded runs for this entry built a small Go lab and counted. The orders package depended on 3 packages, analytics, email and loyalty (go list -deps), and orders.go had 3 OrderPlaced calls.",
        ],
        note: {
          kind: "limit",
          text: "orders knows every part it informs. What happens when one more needs to be told?",
        },
      },
      {
        keyword: "Adding a dependent",
        title: "One more dependent means editing the order service",
        scene: "addDirect",
        body: [
          "An invoice package joined as the fourth dependent. In the recorded run, 3 existing files changed, 2 of them in the orders package, orders.go and orders_test.go. 10 lines were added and 1 removed, and orders went from 3 dependencies to 4.",
          "Microsoft's Publisher-Subscriber pattern page says that when a sender communicates directly with its consumers it must know every consumer, and adding or removing a consumer requires changes to the sender.",
        ],
        note: {
          kind: "limit",
          text: "The order service doesn't need to know who gets told. What if the receivers put themselves on a list, and the order service notified only that list? That is an **observer**.",
        },
      },
      {
        keyword: "Observer",
        title: "Notify the subscribed list without knowing who listens",
        scene: "observer",
        body: [
          "GoF's **observer** defines a one-to-many dependency between objects so that when one object changes state, all its dependents are notified and updated automatically. The object with the state is the **subject**. It knows only a list of objects conforming to the Observer interface, not their concrete classes. GoF write that the pattern lets you add observers without modifying the subject or other observers.",
          "In the lab, orders has only an Observer interface and Subscribe, and imports none of its subscribers. Adding invoice changed one existing file, the wiring code in cmd/app/main.go (2 lines added), and 0 orders files.",
          "This entry's config example uses golangci-lint depguard to fail when orders imports a subscriber package. In the recorded run it flagged 4 imports on the direct side after invoice joined, and 0 on the observer side.",
        ],
        note: {
          kind: "cost",
          text: "Ending a subscription is up to whoever called Subscribe. What happens when an observer that goes away before the subject never unsubscribes?",
        },
      },
      {
        keyword: "Unsubscribe",
        title: "Subscriptions nobody ended pile up",
        scene: "lapsed",
        body: [
          "A subject holds references to the listeners on its list. In the recorded run on Node.js 24.21.0 (a single run on one machine), 1000 short-lived widgets added a listener to an EventEmitter and never removed it: 1000 listeners remained, and the heap after GC grew by 62.7 MiB. Each listener's closure held the widget's data, 8192 numbers. With **unsubscribe** through off on unmount, 0 listeners remained and the heap grew by 0.0 MiB.",
          "The Node.js docs say an EventEmitter prints a warning by default when more than 10 listeners are added for one event, a default that helps finding memory leaks. In this run MaxListenersExceededWarning appeared once, at the 11th listener. It is a warning, not a limit, so all 1000 were added.",
          "According to MDN, addEventListener's signal option removes the listener when abort() is called. This entry's Subject takes an AbortSignal too, and left 0 listeners in the same run.",
        ],
        note: {
          kind: "limit",
          text: "Even with subscriptions ended properly, notifications run inside the subject's call. What happens when one observer is slow?",
        },
      },
      {
        keyword: "Synchronous notification",
        title: "One slow observer holds up order handling",
        scene: "slow",
        body: [
          "Node.js's EventEmitter calls all listeners synchronously in the order in which they were registered. The docs say this **synchronous notification** ensures proper sequencing and helps avoid race conditions. In this entry's recorded run, with the middle listener doing 50 ms of synchronous work, emit() returned after a median of 50.03 ms over 5 emits on one machine, and the caller moved on only after all three listeners finished.",
          "GoF also warn that observers have no knowledge of each other, so they can be blind to the ultimate cost of changing the subject, and a seemingly innocuous operation may cause a cascade of updates.",
          "The Node.js docs say listeners can switch to an asynchronous mode with setImmediate() or process.nextTick(). With the same work deferred to setImmediate, emit() returned in 0.02 ms and report ran after the caller. The work still runs later on the same event loop; it doesn't shrink. Once observers sit behind a queue, what piles up there has to be handled, and Reactive Streams makes [backpressure](backpressure) part of its model so the receiving side isn't forced to buffer arbitrary amounts.",
        ],
        note: {
          kind: "limit",
          text: "There is something worse than slow. When one observer throws, do the others still get notified?",
        },
      },
      {
        keyword: "Observer exceptions",
        title: "One thrown exception cuts off the rest",
        scene: "throws",
        body: [
          "In this recorded run the middle of three listeners throws. With EventEmitter, only email and analytics were called, loyalty was not, and the error reached the code that called emit(). Node.js's EventTarget kept calling the other handlers, as its docs say, and the error became an uncaught exception on process.nextTick. By default that ends the process.",
          "This entry's Subject catches each listener's error, calls all three and returns the 1 error to the caller. The Go example recovers a panic the same way.",
          "When notifications have to leave the process, the next step is **publish-subscribe**. Microsoft explains that with a broker, a subscriber failure doesn't affect the publisher or other subscribers, and the broker keeps messages for a recovered subscriber. In return, [at-least-once delivery](delivery-semantics) can produce duplicates, so subscribers should be [idempotent consumers](idempotent-consumer), and brokers like Service Bus move messages that can't be processed to a [dead-letter queue](dead-letter-queue).",
        ],
      },
    ],
  },
};
