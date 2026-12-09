import type { SceneId } from "@/entities/pattern/catalog/test-double/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/test-double.tsv
// 기록한 실행: research/verify/test-double/run.sh (results.tsv, recordedRuns.ts). lab은 만든 예입니다.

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
        term: "테스트 대역",
        gloss: "테스트를 위해 운영 객체 자리에 바꿔 끼우는 객체를 모두 가리키는 말입니다.",
      },
      {
        term: "더미",
        gloss: "매개변수 자리를 채우려고 넘기기만 하고 실제로는 쓰지 않는 객체입니다.",
      },
      {
        term: "스텁",
        gloss: "테스트 중 호출에 미리 정한 답을 돌려주는 대역입니다.",
      },
      {
        term: "스파이",
        gloss: "답을 돌려주면서 자신이 어떻게 호출됐는지 기록하는 스텁입니다.",
      },
      {
        term: "목",
        gloss:
          "받을 호출을 기대로 미리 정해 두고, 그대로 오지 않으면 테스트를 실패시키는 대역입니다.",
      },
      {
        term: "페이크",
        gloss: "실제로 동작하는 구현이지만 운영에는 맞지 않는 지름길을 쓰는 대역입니다.",
      },
      {
        term: "상태 검증",
        gloss: "테스트 대상과 협력 객체의 상태를 보고 동작이 맞았는지 판단하는 방식입니다.",
      },
    ],
    chapters: [
      {
        keyword: "테스트 대역",
        title: "실제 의존 대신 끼워 넣기",
        scene: "seam",
        body: [
          "이 항목의 lab은 설명을 위해 만든 예입니다. 지갑 서비스는 계좌 저장소, 알림, 감사 로그에 기대어 송금합니다. 실제 저장소 __FileStore__는 호출마다 JSON 파일을 읽고 다시 씁니다. Gerard Meszaros는 테스트를 위해 운영 객체를 바꿔 끼우는 모든 경우를 **테스트 대역**(Test Double)이라고 부르고, Martin Fowler는 스턴트 대역(stunt double)을 떠올리라고 적습니다.",
          "대역을 끼우려면 코드에 이음새(seam)가 있어야 합니다. Software Engineering at Google은 이음새를 테스트 대역을 쓸 수 있게 해 코드를 테스트 가능하게 만드는 방법으로 정의하고, [의존성 주입](dependency-injection)을 흔한 기법으로 꼽습니다. lab의 지갑은 저장소, 알림, 감사 로그를 New로 받습니다. 기록한 실행에서 v1의 지갑 테스트 13개는 모두 통과했습니다.",
        ],
        note: {
          kind: "limit",
          text: "대역은 무엇을 대신하고 무엇을 확인하느냐에 따라 다릅니다. Meszaros는 이를 다섯 가지로 나눕니다. 가장 단순한 것부터 볼까요?",
        },
      },
      {
        keyword: "스텁",
        title: "자리를 채우고 정한 답 돌려주기",
        scene: "kinds",
        body: [
          "**더미**는 넘기기만 하고 실제로는 쓰지 않는 객체로, 대개 매개변수 목록을 채웁니다. lab의 __dummyAudit__는 거절이 없는 테스트에서 감사 로그 자리를 채우고, 불리면 테스트를 실패시킵니다. **스텁**은 테스트 중 호출에 미리 정한 답을 돌려주고, 대개 테스트를 위해 정한 것 밖에는 응답하지 않습니다. mockery가 만든 __StoreMock__에서 잔액 0을 돌려주는 BalanceFunc가 스텁입니다.",
          "**스파이**는 호출받은 방식을 기록하는 스텁입니다. Fowler는 보낸 메시지 수를 세는 메일 서비스를 예로 듭니다. lab의 __spyNotifier__는 보낸 알림을 목록에 쌓고, 테스트는 송금 뒤 알림이 1건인지 확인합니다. Google Testing Blog는 테스트 대상 코드를 특정 상태에 두려고 특정 값을 돌려받아야 할 때 스텁을 쓴다고 설명합니다.",
        ],
        note: {
          kind: "limit",
          text: "스텁과 스파이는 답을 정하고 기록할 뿐, 약속한 호출이 오지 않았다고 스스로 실패하지는 않습니다. 받을 호출을 미리 적어 두고 어긋나면 실패하게 하면 어떨까요?",
        },
      },
      {
        keyword: "목",
        title: "받을 호출을 미리 적어 두기",
        scene: "mock",
        body: [
          "**목**은 받을 호출을 기대로 미리 정해 둔 대역입니다. 기대하지 않은 호출이 오면 예외를 던지고, 검증 단계에서 기대한 호출이 모두 왔는지 확인합니다. Fowler는 다섯 가지 가운데 목만 행위 검증(behavior verification)을 고집한다고 씁니다. 행위 검증은 테스트 대상이 협력 객체를 올바르게 호출했는지 봅니다.",
          "lab의 __mockStore__는 손으로 쓴 목입니다. TestMockTransfer는 Balance(kim), SetBalance(kim, 700), Balance(lee), SetBalance(lee, 500) 네 호출을 이 순서로 기대합니다. 기록한 실행에서 v1의 목 테스트 5개는 모두 통과했습니다. Google Testing Blog는 디스크 읽기가 한 번뿐인지처럼 다른 눈에 보이는 상태 변화나 반환값이 없을 때 목이 쓸모 있다고 설명합니다.",
        ],
        note: {
          kind: "limit",
          text: "목이 확인하는 것은 지갑이 저장소를 어떻게 불렀는지입니다. 저장소가 그 호출에 어떻게 답하는지는 테스트를 쓴 사람이 정한 대로입니다. 실제 저장소의 동작이 바뀌면 어떻게 될까요?",
        },
      },
      {
        keyword: "충실도",
        title: "목이 놓친 저장소의 변화",
        scene: "drift",
        body: [
          "v2에서 저장소 팀은 한 번도 쓰지 않은 계좌의 Balance가 0 대신 ErrNotFound를 돌려주게 바꿨습니다. FileStore, 인메모리 Fake, [계약 테스트](contract-testing)를 함께 고쳤고 지갑 코드와 지갑 테스트는 그대로였습니다. 기록한 실행에서 목 테스트 5개와 mockery로 만든 스텁 테스트 1개는 모두 통과했습니다. 실제 FileStore를 쓴 테스트는 2개 중 1개가 store: account not found로 실패했고, 새 계좌에 입금하는 길이 깨져 있었습니다.",
          "상태마다 mockery로 생성해 둔 StoreMock은 세 상태에서 바이트 단위로 같았습니다. 메서드 시그니처가 그대로이기 때문입니다. Software Engineering at Google은 대역의 동작이 실제 구현과 얼마나 닮았는지를 __충실도__(fidelity)라고 부릅니다. Google Testing Blog는 목에 동작을 정해 주면 테스트가 보장하는 것은 목이 실제 구현과 똑같이 동작할 때 코드가 돈다는 것뿐이고, 코드가 바뀔수록 실제 구현이 목과 어긋나기 쉽다고 씁니다.",
        ],
        note: {
          kind: "limit",
          text: "실제 저장소로 돌리면 잡히지만, 실제 구현은 느리거나 테스트할 때 없을 수도 있습니다. 실제처럼 동작하면서 가벼운 대역은 없을까요?",
        },
      },
      {
        keyword: "페이크",
        title: "실제 구현과 같은 계약 테스트를 통과하는 페이크",
        scene: "fake",
        body: [
          "**페이크**는 실제로 동작하는 구현을 갖지만 운영에는 맞지 않는 지름길을 쓰는 대역입니다. Google Testing Blog는 인메모리 데이터베이스를 예로 들고, 실제 구현이 시작에 몇 분이 걸리거나 테스트할 때 없을 수 있는 외부 머신과 통신할 때 페이크를 쓰라고 합니다.",
          "Software Engineering at Google은 페이크가 실제 구현의 API를 따르는지 확인하는 자체 테스트를 가져야 하고, 같은 계약 테스트를 실제 구현과 페이크 양쪽에 돌리는 방법을 듭니다. 실제 구현을 가진 팀이 페이크를 쓰고 유지해야 한다고도 적습니다. lab에서는 저장소 팀의 storetest.Run이 이 계약 테스트입니다. 기록한 실행에서 v2의 FileStore와 Fake는 계약 테스트 3개씩을 모두 통과했고, 같은 지갑 테스트를 Fake로 돌린 5개 가운데 새 계좌 입금과 새 계좌로의 송금 2개가 실패했습니다.",
        ],
        note: {
          kind: "cost",
          text: "페이크는 실제 구현과 함께 고쳐야 하는 코드입니다. Google Testing Blog는 DB를 쓸 수 없으면 DB와 이야기하는 클래스 전부가 아니라 DB를 페이크로 바꾸라며, 페이크를 가능한 가장 낮은 층에 두라고 합니다. 그렇다면 목은 동작이 그대로인 변경에도 어떻게 반응할까요?",
        },
      },
      {
        keyword: "상태 검증",
        title: "동작은 같고 호출 순서만 바꾼 리팩터링",
        scene: "refactor",
        body: [
          "v1-refactor는 Transfer가 두 잔액을 먼저 다 읽고 나서 쓰게 바꿨습니다. wallet.go 한 파일에서 4줄이 늘고 4줄이 줄었고, 동작은 같습니다. 기록한 실행에서 목 테스트는 5개 중 3개가 실패했고, 셋 모두 호출 순서가 기대와 달랐습니다. 페이크 테스트 5개와 실제 저장소 테스트 2개는 모두 통과했습니다.",
          "**상태 검증**은 테스트 대상과 협력 객체의 상태를 보고 메서드가 제대로 동작했는지 판단합니다. Fowler는 목 테스트가 메서드 구현에 더 묶여 있어 협력 객체를 부르는 방식을 바꾸면 대개 깨지고, 이 묶임이 리팩터링을 방해한다고 씁니다. Software Engineering at Google은 상호작용 테스트보다 상태 테스트를 선호하고, 실제 구현도 페이크도 쓸 수 없을 때 상호작용 테스트를 쓰라고 합니다.",
        ],
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Test Double",
        gloss:
          "The generic term for any case where you replace a production object for testing purposes.",
      },
      {
        term: "Dummy",
        gloss: "An object passed around but never actually used, usually to fill a parameter list.",
      },
      {
        term: "Stub",
        gloss: "A double that provides canned answers to calls made during the test.",
      },
      {
        term: "Spy",
        gloss: "A stub that also records some information based on how it was called.",
      },
      {
        term: "Mock",
        gloss:
          "A double pre-programmed with expectations of the calls it should receive, which fails the test when they don't come.",
      },
      {
        term: "Fake",
        gloss:
          "A double with a working implementation that takes a shortcut, which makes it unsuitable for production.",
      },
      {
        term: "State verification",
        gloss:
          "Deciding whether the exercised method worked by examining the state of the system under test and its collaborators.",
      },
    ],
    chapters: [
      {
        keyword: "Test Double",
        title: "Put something in place of the real dependency",
        scene: "seam",
        body: [
          "This entry's lab is a constructed example. A wallet service makes transfers using an account store, a notifier and an audit log. The real store, __FileStore__, reads and rewrites a JSON file on every call. Gerard Meszaros calls any case where you replace a production object for testing purposes a **Test Double**, and Martin Fowler writes: think stunt double.",
          "To put a double in, the code needs a seam. Software Engineering at Google defines a seam as a way to make code testable by allowing for the use of test doubles, and names [dependency injection](dependency-injection) as a common technique for introducing seams. The lab's wallet takes its store, notifier and audit log through New. In the recorded run, all 13 v1 wallet tests passed.",
        ],
        note: {
          kind: "limit",
          text: "Doubles differ in what they stand in for and what they check, and Meszaros sorts them into five kinds. Shall we start with the simplest?",
        },
      },
      {
        keyword: "Stub",
        title: "Fill a slot, give a canned answer",
        scene: "kinds",
        body: [
          "A **dummy** is passed around but never actually used; usually it just fills a parameter list. The lab's __dummyAudit__ fills the audit slot in tests where nothing is rejected, and fails the test if it is called. A **stub** provides canned answers to calls made during the test, usually not responding at all to anything outside what's programmed in for the test. In the mockery-generated __StoreMock__, the BalanceFunc that returns a balance of 0 is a stub.",
          "A **spy** is a stub that also records some information based on how it was called. Fowler's example is an email service that records how many messages it was sent. The lab's __spyNotifier__ keeps a list of the messages it sent, and the test checks that one went out after a transfer. Google Testing Blog says stubs are used when you need an object to return specific values to get your code under test into a certain state.",
        ],
        note: {
          kind: "limit",
          text: "Stubs and spies only answer and record; they don't fail on their own when a promised call never comes. What if the calls to expect were written down first, and anything else failed the test?",
        },
      },
      {
        keyword: "Mock",
        title: "Write down the calls to expect",
        scene: "mock",
        body: [
          "A **mock** is pre-programmed with expectations which form a specification of the calls it is expected to receive. It can throw an exception on a call it doesn't expect, and is checked during verification to ensure it got all the calls it was expecting. Fowler writes that of these kinds of doubles, only mocks insist upon behavior verification: checking that the system under test made the correct calls on its collaborators.",
          "The lab's __mockStore__ is a hand-written mock. TestMockTransfer expects four calls in this order: Balance(kim), SetBalance(kim, 700), Balance(lee), SetBalance(lee, 500). In the recorded run, all 5 v1 mock tests passed. Google Testing Blog says mocks are useful where there are no other visible state changes or return results to verify, such as making sure code reads from disk only once.",
        ],
        note: {
          kind: "limit",
          text: "What a mock checks is how the wallet called the store. How the store answers those calls is whatever the test's author wrote. What happens when the real store's behavior changes?",
        },
      },
      {
        keyword: "Fidelity",
        title: "The store change the mocks missed",
        scene: "drift",
        body: [
          "In v2 the store team made Balance return ErrNotFound instead of 0 for an account that was never written. They changed FileStore, the in-memory Fake and the contract tests together; the wallet code and its tests stayed as they were. In the recorded run, the 5 mock tests and the 1 mockery-generated stub test all passed. Of the 2 tests on the real FileStore, 1 failed with store: account not found: depositing into a new account was broken.",
          "The StoreMock that mockery generated for each state was byte-identical in all three states, because the method signatures did not change. Software Engineering at Google calls how closely a double behaves like the real implementation its __fidelity__. Google Testing Blog writes that when you tell a mock how to behave, the only assurance you get is that your code will work if your mocks behave exactly like your real implementations, and that the real implementations are likely to get out of sync with your mocks as code changes.",
        ],
        note: {
          kind: "limit",
          text: "Running on the real store catches it, but a real implementation may be slow or missing when the test runs. Is there a lightweight double that behaves like the real thing?",
        },
      },
      {
        keyword: "Fake",
        title: "A fake that passes the real implementation's contract tests",
        scene: "fake",
        body: [
          "A **fake** has a working implementation but takes some shortcut which makes it not suitable for production. Google Testing Blog gives an in-memory database as the example, and suggests a fake when the real implementation takes minutes to start up or talks to an external machine that may not be available when the test runs.",
          "Software Engineering at Google writes that a fake must have its own tests to ensure that it conforms to the API of the real implementation, such as contract tests run against both the real implementation and the fake, and that the team that owns the real implementation should write and maintain the fake. In the lab, the store team's storetest.Run is that contract test. In the recorded run, v2's FileStore and Fake each passed all 3 contract tests, and of the same 5 wallet tests run on the Fake, 2 failed: the deposit into a new account and the transfer to one.",
        ],
        note: {
          kind: "cost",
          text: "A fake is code that has to change with the real implementation. Google Testing Blog says to create the fake at the lowest level possible: if you can't use a database in your tests, fake out the database instead of all the classes that talk to it. And how do mocks react to a change that keeps the behavior?",
        },
      },
      {
        keyword: "State verification",
        title: "A refactoring that only reorders the calls",
        scene: "refactor",
        body: [
          "In v1-refactor, Transfer reads both balances before it writes either. One file, wallet.go, gained 4 lines and lost 4, and the behavior is the same. In the recorded run, 3 of the 5 mock tests failed, all because the calls came in a different order than expected. All 5 fake tests and both real-store tests passed.",
          "**State verification** determines whether the exercised method worked correctly by examining the state of the system under test and its collaborators. Fowler writes that mockist tests are more coupled to the implementation of a method, so changing the nature of calls to collaborators usually causes them to break, and that this coupling interferes with refactoring. Software Engineering at Google prefers state testing to interaction testing, and keeps interaction testing for when you cannot use a real implementation or a fake.",
        ],
      },
    ],
  },
};
