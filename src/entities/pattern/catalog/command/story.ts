import type { SceneId } from "@/entities/pattern/catalog/command/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/command.tsv
// 기록한 실행: research/verify/command/run.sh (results.tsv, recordedRuns.ts)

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
        term: "리시버",
        gloss:
          "요청을 실제로 수행하는 방법을 아는 객체입니다. lab에서는 상품을 바꾸는 catalog입니다.",
      },
      {
        term: "커맨드",
        gloss: "요청을 객체로 감싸 큐에 넣거나 기록하거나 되돌릴 수 있게 하는 GoF 행위 패턴입니다.",
      },
      {
        term: "인보커",
        gloss:
          "커맨드에 실행을 요청하는 객체입니다. GoF 예에서는 메뉴 항목, lab에서는 툴바, 명령줄, 작업 실행기입니다.",
      },
      {
        term: "실행 기록",
        gloss:
          "실행한 커맨드를 차례로 담은 목록입니다. 뒤로 따라가면 되돌리기, 앞으로 따라가면 다시 하기가 됩니다.",
      },
      {
        term: "멱등 키",
        gloss: "요청마다 붙인 고유 id로, 같은 id가 다시 오면 다시 반영하지 않게 합니다.",
        slug: "idempotency-key",
      },
    ],
    chapters: [
      {
        keyword: "리시버 직접 호출",
        title: "툴바와 작업 실행기가 카탈로그 메서드를 직접 부르기",
        scene: "direct",
        body: [
          "상품 가격을 바꾸고, 이름을 고치고, 재고를 조정하는 방법은 catalog가 압니다. GoF는 이렇게 요청을 수행하는 방법을 아는 객체를 **리시버**라고 부릅니다. 가장 쉬운 길은 관리자 툴바(ui), 명령줄(cli), 작업 실행기(jobs)가 각자 catalog 메서드를 부르는 것입니다.",
          "이 항목의 기록은 Go로 작은 lab을 만들고 go/parser로 셌습니다. 세 곳의 catalog 호출은 15곳, 동작 이름으로 나누는 case는 12개였습니다. 툴바는 되돌리기와 다시 하기도 직접 맡아 호출 9곳과 case 6개가 툴바에 있었습니다. 명령줄과 작업 실행기에는 되돌리기가 없습니다.",
        ],
        note: {
          kind: "limit",
          text: "동작마다 호출과 case가 세 곳에 복사됐습니다. 동작을 하나 더하면 어떻게 될까요?",
        },
      },
      {
        keyword: "새 동작 추가",
        title: "할인 동작 하나에 호출하는 쪽 세 곳 고치기",
        scene: "addDirect",
        body: [
          "catalog에 ApplyDiscount를 더하고 세 곳에서 쓰게 했습니다. 기록한 실행에서 catalog 밖에서 바뀐 파일은 6개(코드 3개, 테스트 3개)였고 52줄이 늘었습니다. action case는 툴바에 되돌리기와 다시 하기 하나씩, 명령줄과 작업 실행기에 하나씩 생겨 12개에서 16개가 됐습니다.",
          "GoF는 버튼과 메뉴를 만드는 툴킷이 요청을 버튼이나 메뉴 안에 직접 구현할 수 없다고 설명합니다. 어떤 객체에 무엇을 해야 하는지는 그 툴킷을 쓰는 애플리케이션만 알기 때문입니다.",
        ],
        note: {
          kind: "limit",
          text: "요청을 보내는 쪽이 받는 쪽의 메서드와 인자를 모두 압니다. 그렇다면 요청 자체를 객체로 만들고, 보내는 쪽은 그 객체를 실행만 하면 어떨까요? 이것이 **커맨드**입니다.",
        },
      },
      {
        keyword: "커맨드",
        title: "요청을 객체로 만들어 실행하기",
        scene: "addCommand",
        body: [
          "GoF의 **커맨드**는 요청을 객체로 감싸, 클라이언트를 여러 요청으로 매개변수화하고 요청을 큐에 넣거나 기록하고 되돌릴 수 있게 합니다. 실행을 요청하는 **인보커**는 커맨드의 Execute만 부르고, 커맨드가 리시버의 연산을 부릅니다. GoF는 이것이 연산을 부르는 객체와 수행 방법을 아는 객체를 떼어 놓는다고 씁니다.",
          "lab의 commands 패키지는 동작마다 타입 하나를 두고, 툴바, 명령줄, 작업 실행기는 커맨드를 실행만 합니다. 세 곳의 catalog 호출과 action case는 0개가 됐습니다. 같은 할인 동작을 더하자 discount.go와 그 테스트, registry.go 3개 파일이 바뀌었고 32줄이 늘고 3줄이 줄었습니다. 줄어든 3줄은 gofmt가 registry.go의 기존 항목을 다시 정렬한 것이고 동작은 바뀌지 않았습니다. 호출하는 쪽 파일은 0개였습니다. GoF도 기존 클래스를 바꾸지 않아도 되므로 새 커맨드를 더하기 쉽다고 씁니다.",
          "GoF는 커맨드를 콜백의 객체 지향 대체물이라고 설명합니다. 여러 커맨드를 차례로 실행하는 MacroCommand는 [컴포지트 패턴](composite)으로 만들 수 있습니다. GoF의 행위 패턴 소개는 커맨드를, 알고리즘을 객체에 감싸는 [전략](strategy)과 함께 동작을 객체에 감싸고 요청을 맡기는 패턴으로 묶습니다.",
        ],
        note: {
          kind: "cost",
          text: "동작마다 커맨드 타입이 하나씩 생기고, 메시지에서 타입을 찾는 registry도 함께 고쳐야 합니다. 커맨드가 객체가 되면 실행한 것을 모아 둘 수 있습니다. 모아 둔 커맨드로 무엇을 할 수 있을까요?",
        },
      },
      {
        keyword: "실행 기록",
        title: "실행 기록을 거꾸로 따라가 되돌리기",
        scene: "undo",
        body: [
          "GoF는 Execute가 되돌릴 상태를 커맨드 안에 저장하고, 실행한 커맨드를 **실행 기록**에 두라고 합니다. 기록을 뒤로 따라가며 Unexecute를, 앞으로 따라가며 Execute를 부르면 단계 제한 없는 되돌리기와 다시 하기가 됩니다. lab의 History는 툴바만이 아니라 커맨드를 실행하는 어느 쪽이든 쓸 수 있습니다.",
          "기록한 실행에서 시드로 만든 커맨드 1000개를 실행했습니다. 재고가 0 아래로 내려가는 21개는 거절됐고, 기록된 979개를 모두 되돌리자 시작 상태와 같았으며 모두 다시 하자 끝 상태와 같았습니다.",
          "되돌릴 값을 어떻게 남기는지가 결과를 가릅니다. GoF는 실행, 되돌리기, 다시 실행을 반복하면 오차가 쌓여 상태가 원래 값에서 벗어날 수 있다고 경고합니다. 15% 할인과 되돌리기를 1999센트에서 1000번 반복하자, 바꾸기 전 가격을 저장한 커맨드는 1999센트로 돌아왔고 가격을 역산한 커맨드는 첫 번째부터 벗어나 1980센트로 끝났습니다. Fowler도 [이벤트 소싱](event-sourcing)의 이벤트를 되돌릴 때 차이로 표현된 이벤트는 바로 되돌릴 수 있지만, 그렇지 않으면 바꾸기 전 값을 저장해야 한다고 씁니다.",
        ],
        note: {
          kind: "cost",
          text: "커맨드마다 되돌릴 상태를 저장하는 코드가 필요합니다. 커맨드는 요청이 끝난 뒤에도 남는 객체이므로 큐에 넣어 다른 프로세스에서 실행할 수도 있습니다. 같은 커맨드가 두 번 전달되면 어떻게 될까요?",
        },
      },
      {
        keyword: "큐에 넣은 커맨드",
        title: "커맨드를 큐에 넣고 다시 전달받기",
        scene: "queue",
        body: [
          "GoF는 커맨드가 원래 요청과 독립된 수명을 가질 수 있고, 리시버를 주소 공간과 무관하게 나타낼 수 있으면 커맨드를 다른 프로세스로 보내 실행할 수 있다고 씁니다. lab의 메시지는 타입, id, 인자만 담고 catalog는 worker가 넘깁니다. 기록한 실행에서 커맨드 타입 4개가 66바이트에서 72바이트의 JSON이 됐고 4개 모두 같은 값으로 읽혔습니다. 함수를 담은 필드가 있으면 Go의 json.Marshal은 UnsupportedTypeError로 실패합니다.",
          "Celery 문서에 따르면 큐는 worker의 확인(ack)을 받기 전까지 메시지를 지우지 않고, 태스크 함수는 멱등한 것이 좋습니다. Celery는 기본으로 실행 직전에 확인하고, acks_late를 켜야 태스크가 끝난 뒤 확인합니다. 실행을 마친 메시지가 확인을 잃고 다시 오는 것은 이때입니다. lab의 큐는 실제 브로커가 아니라 이 동작을 메모리 안에서 흉내 낸 것입니다. 기록한 실행에서 재고 +1 메시지 100개를 보내고 10번째 전달마다 확인을 잃게 하자 전달은 111번이었습니다. id를 보지 않는 worker는 111번 실행해 재고가 111 늘었고, 메시지 id를 **멱등 키**로 기록한 worker는 100번 실행해 100 늘었습니다.",
          "없는 상품을 가리키는 메시지는 첫 전달과 [재시도](retry)를 합쳐 3번 실패한 뒤 [데드 레터 큐](dead-letter-queue)로 옮겼습니다. [CQRS](cqrs)도 커맨드라는 말을 씁니다. Microsoft의 CQRS 예에서 RateProduct 커맨드는 필드만 담은 클래스이고 핸들러가 받아 도메인 메서드를 부르며, 커맨드는 낮은 수준의 데이터 갱신이 아니라 업무 작업을 나타내야 한다고 설명합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Receiver",
        gloss:
          "The object that knows how to carry out a request. In the lab, the catalog that changes products.",
      },
      {
        term: "Command",
        gloss:
          "A GoF behavioral pattern that encapsulates a request as an object, so it can be queued, logged or undone.",
      },
      {
        term: "Invoker",
        gloss:
          "The object that asks a command to carry out the request: a menu item in GoF, the toolbar, CLI and job runner in the lab.",
      },
      {
        term: "History list",
        gloss:
          "The commands that have been executed, in order. Walking it backwards undoes them, walking it forwards redoes them.",
      },
      {
        term: "Idempotency key",
        gloss:
          "A unique id on each request, so a request that arrives again with the same id is not applied again.",
        slug: "idempotency-key",
      },
    ],
    chapters: [
      {
        keyword: "Calling the receiver directly",
        title: "A toolbar and a job runner call catalog methods themselves",
        scene: "direct",
        body: [
          "The catalog knows how to change a price, rename a product and adjust stock. GoF call the object that knows how to perform a request the **receiver**. The easiest path is for an admin toolbar (ui), a command line (cli) and a job runner (jobs) to each call the catalog's methods.",
          "The recorded runs for this entry built a small Go lab and counted with go/parser. The three invokers had 15 catalog calls and 12 case clauses that switch on the action name. The toolbar also does undo and redo itself, so 9 of the calls and 6 of the cases sit in the toolbar. The command line and the job runner have no undo.",
        ],
        note: {
          kind: "limit",
          text: "Each action's call and case are copied into three places. What happens when one more action is added?",
        },
      },
      {
        keyword: "Adding an action",
        title: "One discount action rewrites three invokers",
        scene: "addDirect",
        body: [
          "ApplyDiscount was added to the catalog and used from all three places. In the recorded run 6 files outside the catalog changed (3 code, 3 test), adding 52 lines. Action cases went from 12 to 16: an undo case and a redo case in the toolbar next to its handler, and one case each in the command line and the job runner.",
          "GoF explain that a toolkit of buttons and menus can't implement a request explicitly in the button or menu. Only the applications that use the toolkit know what should be done on which object.",
        ],
        note: {
          kind: "limit",
          text: "The side that sends a request knows the receiver's methods and arguments. What if the request itself were an object, and the sender only executed it? That is a **command**.",
        },
      },
      {
        keyword: "Command",
        title: "Turn the request into an object and execute it",
        scene: "addCommand",
        body: [
          "GoF's **command** encapsulates a request as an object, letting you parameterize clients with different requests, queue or log requests, and support undoable operations. The **invoker** only calls the command's Execute, and the command calls the operations on its receiver. GoF write that this decouples the object that invokes the operation from the one that knows how to perform it.",
          "The lab's commands package has one type per action, and the toolbar, command line and job runner only execute commands. Their catalog calls and action cases went to 0. Adding the same discount changed 3 files, discount.go, its test and registry.go, adding 32 lines and removing 3. The 3 removed lines are existing registry.go entries that gofmt realigned, with no change in behavior. 0 invoker files changed. GoF also note that it's easy to add new commands because you don't have to change existing classes.",
          "GoF describe commands as an object-oriented replacement for callbacks. A MacroCommand that executes a sequence of commands can be built with the [Composite pattern](composite). GoF's introduction to behavioral patterns groups command with [strategy](strategy), which encapsulates an algorithm in an object, as patterns that encapsulate behavior in an object and delegate requests to it.",
        ],
        note: {
          kind: "cost",
          text: "Each action becomes one more command type, and the registry that finds a type from a message changes with it. Once commands are objects, the executed ones can be kept. What can kept commands do?",
        },
      },
      {
        keyword: "History list",
        title: "Walk the history backwards to undo",
        scene: "undo",
        body: [
          "GoF have Execute store the state for reversing its effects in the command itself, and keep executed commands in a **history list**. Traversing the list backwards calling Unexecute and forwards calling Execute gives unlimited undo and redo. The lab's History serves any invoker that executes commands, not only the toolbar.",
          "The recorded run executed 1000 seeded commands. 21 that would take stock below zero were rejected; undoing the 979 recorded ones returned the start state, and redoing them all returned the end state.",
          "How the undo value is kept decides the result. GoF warn that errors can accumulate as commands are executed, unexecuted and reexecuted, so the state drifts from its original values. Applying and undoing a 15% discount 1000 times from 1999 cents, the command that stored the old price came back to 1999 cents, and the one that computed the price back drifted from the first cycle and ended at 1980 cents. Fowler likewise writes that in [event sourcing](event-sourcing) an event cast as a difference is easy to reverse, and otherwise the event must store the previous values.",
        ],
        note: {
          kind: "cost",
          text: "Every command needs code that stores its undo state. A command is an object that outlives the request, so it can also be queued and run in another process. What happens when the same command is delivered twice?",
        },
      },
      {
        keyword: "Queued commands",
        title: "Queue a command and receive it again",
        scene: "queue",
        body: [
          "GoF write that a command can have a lifetime independent of the original request, and that if the receiver can be represented in an address space-independent way, the command can be transferred to a different process. The lab's messages carry only a type, an id and the arguments, and the worker passes in its catalog. In the recorded run the 4 command types became JSON of 66 to 72 bytes, and all 4 read back equal. With a field that holds a function, Go's json.Marshal fails with UnsupportedTypeError.",
          "The Celery docs say a task message is not removed from the queue until a worker acknowledges it, and that task functions should ideally be idempotent. By default Celery acknowledges a message just before the task runs; with acks_late it acknowledges after the task returns, and only then can a finished message lose its acknowledgement and come back. The lab's queue is not a real broker but an in-memory stand-in for that behavior. In the recorded run, 100 messages of stock +1 were sent and every 10th delivery lost its acknowledgement, for 111 deliveries. A worker that ignored the id executed 111 times and added 111 to stock; one that recorded the message id as an **idempotency key** executed 100 times and added 100.",
          "A message naming a missing product failed 3 times, counting the first delivery and its [retries](retry), and then went to a [dead-letter queue](dead-letter-queue). [CQRS](cqrs) uses the word command too. In Microsoft's CQRS example the RateProduct command is a class of fields that a handler receives and turns into calls on the domain, and commands should represent business tasks rather than low-level data updates.",
        ],
      },
    ],
  },
};
