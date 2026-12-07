import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/observer.tsv
// 실행 기록: research/verify/observer (Go 1.26.0, golangci-lint 2.15.0, Node.js 24.21.0,
// Apple M4 Pro 한 대; evidence/verify/observer)
export const guide: PatternGuide = {
  origin:
    "Gamma, Helm, Johnson, Vlissides의 책 Design Patterns가 행위 패턴의 하나로 정리했습니다. 의도는 객체 사이에 일대다 의존을 정의해 한 객체의 상태가 바뀌면 의존하는 객체들이 모두 알림을 받고 자동으로 갱신되게 하는 것입니다. 다른 이름은 Dependents와 Publish-Subscribe입니다.",
  whenToUse: [
    "한 객체의 변경을 몇 개일지 모를 다른 객체에 알려야 할 때. GoF는 한 객체의 변경이 다른 객체의 변경을 요구하는데 몇 개를 바꿔야 할지 모를 때를 적용 조건으로 듭니다. 이 항목의 기록에서 알릴 곳 하나를 더하자 직접 부르는 쪽은 orders 파일 2개가 바뀌었고, 옵서버 쪽은 0개였습니다.",
    "알리는 쪽이 받는 쪽을 몰라야 할 때. GoF는 주체가 옵서버의 구체 클래스를 몰라 낮은 계층의 주체가 높은 계층의 옵서버에 알려도 계층 구조가 유지된다고 설명합니다. 이 항목의 설정 예시인 depguard 규칙은 기록한 실행에서 invoice를 더한 뒤 직접 부르는 쪽의 import 4건을 잡았고, 옵서버 쪽은 0건이었습니다.",
    "같은 프로세스 안에서 순서대로 바로 알려도 될 때. Node.js의 EventEmitter는 리스너를 등록한 순서대로 동기로 부르고, 문서는 이 방식이 이벤트 순서를 지키고 경쟁 조건과 논리 오류를 피하게 돕는다고 설명합니다.",
  ],
  whenNotToUse: [
    "옵서버가 느리거나 실패할 수 있는데 같은 호출 안에서 돌릴 때. 이 항목의 기록에서 50 ms 걸리는 리스너 하나가 emit()을 50.03 ms(한 기기에서 5번 잰 중앙값) 붙잡았고, 던진 리스너 하나 때문에 EventEmitter는 다음 리스너를 부르지 않았습니다. GoF도 사소해 보이는 연산이 옵서버 갱신의 연쇄를 일으킬 수 있다고 경고합니다.",
    "알림이 프로세스 경계를 넘거나 구독자가 꺼져 있을 수 있을 때. Microsoft의 발행-구독 패턴에서는 브로커가 구독자 하나의 실패가 발행자나 다른 구독자에 영향을 주지 않게 하고, 회복한 구독자를 위해 메시지를 보관합니다.",
    "알림 순서나 변경과 알림의 일대일 대응이 중요할 때. Java는 java.util.Observable을 Java 9부터 deprecated로 두면서 알림 순서가 정해지지 않았고 상태 변경과 알림이 일대일로 대응하지 않는다는 점을 이유로 듭니다. GoF도 상태를 바꾸는 연산마다 알리면 연속된 연산이 연속된 갱신을 일으킨다고 적습니다.",
  ],
  cases: [
    {
      title: "Smalltalk MVC: 모델이 뷰에 알리기",
      scenario:
        "Smalltalk MVC에서 Model은 주체, View는 옵서버입니다. GoF가 첫 번째 알려진 사용처로 드는 MVC에서 Model은 Subject 역할을 하고 View는 옵서버의 기반 클래스입니다. GoF의 동기 예시에서는 스프레드시트와 막대그래프가 서로 모른 채 같은 데이터 객체를 보여 주고, 데이터가 바뀌면 둘 다 바뀐 값을 반영합니다.",
      sourceLabel: "Design Patterns (Gamma et al.), Observer, MIT CSAIL copy",
      sourceUrl: "https://people.csail.mit.edu/addy/pattern/pat5g.htm",
    },
    {
      title: "Node.js EventEmitter: 리스너 수 경고",
      scenario:
        "EventEmitter는 리스너를 등록 순서대로 동기로 부릅니다. 한 이벤트에 리스너가 10개를 넘으면 기본으로 MaxListenersExceededWarning을 내고, 문서는 이 기본값이 메모리 누수를 찾는 데 도움이 된다고 설명합니다.",
      sourceLabel: "Node.js documentation: Events",
      sourceUrl: "https://nodejs.org/api/events.html",
    },
    {
      title: "Java: java.util.Observable을 deprecated로 두기",
      scenario:
        "Java는 Observable과 Observer를 Java 9부터 deprecated로 표시했습니다. 이벤트 모델이 제한적이고 알림 순서가 정해지지 않았다는 이유를 들고, 대신 java.beans, java.util.concurrent, Flow API를 권합니다.",
      sourceLabel: "Java SE 21 API: java.util.Observable",
      sourceUrl:
        "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Observable.html",
    },
  ],
  alternatives: [
    {
      name: "배압",
      slug: "backpressure",
      reason:
        "비동기 옵서버를 보완합니다. 옵서버를 큐 뒤로 옮기면 느린 쪽에 일이 쌓이고, Reactive Streams는 받는 쪽이 임의의 양을 버퍼링하지 않도록 배압을 모델의 일부로 둡니다.",
    },
    {
      name: "멱등 컨슈머",
      slug: "idempotent-consumer",
      reason:
        "알림을 브로커로 옮길 때 필요합니다. Microsoft는 최소 한 번 전달이 중복을 만들 수 있고, 브로커가 중복을 없애지 않으면 구독자가 메시지를 멱등하게 다루도록 설계하라고 합니다.",
    },
    {
      name: "데드 레터 큐",
      slug: "dead-letter-queue",
      reason:
        "브로커 쪽에서 던지는 구독자를 다룹니다. Microsoft는 처리할 수 없는 독 메시지를 따로 저장하라고 하고, Service Bus 같은 브로커는 데드 레터 큐로 이를 지원한다고 설명합니다.",
    },
    {
      name: "중재자",
      reason:
        "갱신 규칙이 복잡할 때 함께 씁니다. GoF는 주체와 옵서버 사이의 갱신 의미를 감싼 ChangeManager가 둘 사이의 중재자 역할을 한다고 설명합니다.",
    },
  ],
};
