import type { SceneId } from "@/entities/pattern/catalog/postels-law/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/postels-law.tsv
// 장면과 수치는 research/verify/postels-law에서 go test 안에서 돌린 Go 모델의 로컬 실행입니다
// (Apple M4 Pro 한 대, 시드 고정, evidence/verify/postels-law/results.tsv).

export interface StoryChapter {
  readonly keyword?: string;
  readonly title: string;
  /** The recorded model run the chapter's animation replays. */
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
        term: "견고성 원칙",
        gloss: "보낼 때는 명세를 엄격하게 지키고 받을 때는 너그럽게 처리하라는 원칙입니다.",
      },
      {
        term: "프로토콜 부패",
        gloss:
          "너그럽게 받아 준 실수가 굳어 다른 구현까지 같은 실수를 받아 줘야 하게 되는 과정입니다.",
      },
      {
        term: "버그 호환",
        gloss: "널리 배포된 구현의 결함까지 그대로 따라 해야 상호 운용되는 상태입니다.",
      },
      {
        term: "요청 스머글링",
        gloss:
          "수신자마다 다른 파싱 차이를 이용해 무해해 보이는 요청 안에 다른 요청을 숨기는 공격입니다.",
      },
      {
        term: "미덕 있는 불관용",
        gloss: "명세에 어긋난 입력에 오류 복구 대신 치명적 오류를 내서 결함을 드러내는 방식입니다.",
      },
      {
        term: "빠른 실패",
        gloss: "문제가 생긴 자리에서 바로 눈에 띄게 실패시켜 원인을 빨리 드러내는 원칙입니다.",
        slug: "fail-fast",
      },
    ],
    chapters: [
      {
        keyword: "견고성 원칙",
        title: "받을 때 너그럽게 받기",
        scene: "corpus",
        body: [
          "**견고성 원칙**은 1980년 RFC 761의 TCP 명세에 실렸습니다. TCP 구현은 하는 일은 보수적으로, 남에게서 받는 것은 너그럽게 처리해야 한다는 문장입니다. RFC 1122는 이를 모든 계층의 일반 규칙으로 두고, 명세에 오류 코드가 네 개뿐이어도 다섯 번째 코드가 오면 소프트웨어가 깨지지 말아야 한다고 씁니다.",
          "이 장면은 Go 모델을 go test 안에서 돌린 로컬 실행입니다. 송신자 1,000개가 HTTP 필드 섹션을 하나씩 보내고, 각 송신자는 __RFC 9112__가 금지하거나 수신자에게 맡긴 실수 네 가지를 각각 10% 확률로 저지릅니다. 필드 이름과 콜론 사이의 공백, 줄 접기(obs-fold), CR 없는 LF 줄 끝, 값이 다른 Content-Length 두 줄입니다.",
          "이 시뮬레이션에서 RFC 9112대로 읽는 엄격한 수신자는 688개를 받고 312개를 거절했습니다. 네 실수를 모두 받아 주는 너그러운 수신자는 1,000개를 모두 받았습니다.",
        ],
        note: {
          kind: "limit",
          text: "너그러운 수신자는 실수가 있는 메시지 312개를 고쳐 읽었지만 송신자에게는 아무것도 알리지 않았습니다. 실수를 안고 배포된 구현이 세대를 거치며 늘어나면 어떻게 될까요? RFC 9413은 이 과정을 **프로토콜 부패**라고 부릅니다.",
        },
      },
      {
        keyword: "프로토콜 부패",
        title: "너그러움 위에 실수가 쌓이기",
        scene: "decay",
        body: [
          "RFC 9413은 받을 때 너그러운 구현이 병적인 되먹임 고리에 들어간다고 씁니다. 구현의 오류가 허용되거나 무시되고, 그 오류가 굳어 다른 구현까지 같은 오류를 받아 줘야 하게 됩니다.",
          "이 모델은 30세대 동안 세대마다 새 송신자 10개와 새 수신자 1개를 더합니다. 새 송신자는 배포된 수신자 3개에 보내 보고 거절된 실수를 고칩니다. 새 수신자는 명세대로 엄격하게 쓰인 뒤, 배포된 송신자를 무작위로 100번 시험해 읽지 못한 실수를 하나씩 받아 주도록 고쳐집니다.",
          "이 시뮬레이션에서 처음 수신자 3개가 모두 너그러우면 실수를 안고 배포된 송신자가 1세대 4개에서 30세대 75개(320개 중)로 늘었고, 새 수신자는 세대마다 실수 3가지를 받아 줘야 배포됐습니다. 처음 수신자가 모두 엄격하면 끝까지 0개였습니다. RFC 9413이 말하는 두 안정점, 대부분 엄격한 상태와 대부분 같은 실수를 받아 주는 상태가 모델에서도 나타납니다.",
        ],
        note: {
          kind: "limit",
          text: "실수가 쌓인 뒤에 수신자를 엄격하게 바꾸면 무엇이 깨질까요? 굳은 실수까지 맞춰 줘야 하는 이 상태를 **버그 호환**이라고 합니다.",
        },
      },
      {
        keyword: "버그 호환",
        title: "나중에 엄격하게 바꾸면 깨지기",
        scene: "tighten",
        body: [
          "RFC 9413은 굳은 결함이 사실상의 표준이 되어 모든 구현이 그 비정상 동작을 따라 해야 하는 상태를 bug-for-bug compatible이라고 부릅니다. TLS ClientHello가 빈 확장으로 끝나면 연결을 끊는 서버가 널리 배포되자, 클라이언트는 마지막 확장이 비어 있지 않도록 맞춰야 했습니다.",
          "이 시뮬레이션에서 너그럽게 시작한 세계의 30세대 뒤에 엄격한 수신자 하나를 배포하면 송신자 320개 중 75개(23.4%)를 거절했습니다. 처음 걸린 거절 사유로 세면 이름 뒤 공백 23개, 줄 접기 24개, LF 줄 끝 28개였습니다. 엄격하게 시작한 세계에서는 같은 수신자가 아무것도 거절하지 않았습니다.",
        ],
        note: {
          kind: "cost",
          text: "엄격하게 바꾸는 쪽은 그동안 너그러움에 기대 온 송신자와의 연결을 잃습니다. 수신자 둘이 같은 실수를 서로 다르게 고쳐 읽는 경우도 있습니다. 이 차이를 노리는 공격이 **요청 스머글링**입니다.",
        },
      },
      {
        keyword: "요청 스머글링",
        title: "너그러운 두 수신자가 다르게 읽기",
        scene: "split",
        body: [
          "RFC 9112는 **요청 스머글링**을 수신자마다 다른 파싱 차이를 이용해 정책에 막힐 요청을 무해해 보이는 요청 안에 숨기는 기법으로 설명합니다. 공백을 너그럽게 파싱하면 여러 수신자가 각자 견고성을 해석할 때 이런 취약점이 생길 수 있다고도 적었습니다.",
          "RFC 9112는 실수마다 처리를 정합니다. 서버는 필드 이름과 콜론 사이에 공백이 있는 요청을 400으로 거절해야 하고, 값이 다른 Content-Length는 복구할 수 없는 오류로 다뤄야 합니다. 줄 접기는 거절하거나 공백으로 바꾸고, LF 줄 끝은 받아 줄 수 있습니다.",
          "이 시뮬레이션에서 처음 값을 쓰는 __프록시__와 마지막 값을 쓰는 __백엔드__는 1,000개 중 99개에서 본문 길이를 다르게 읽었습니다. Content-Length 120과 360을 함께 보낸 메시지라면 한쪽은 본문을 120바이트, 다른 쪽은 360바이트로 봅니다. 엄격한 수신자는 99개를 모두 거절했습니다.",
        ],
        note: {
          kind: "limit",
          text: "받아 주는 방식이 수신자마다 다르면 너그러움이 상호 운용성을 해칩니다. 명세에 어긋난 입력을 일부러 거절하면 어떨까요? RFC 9413은 이를 **미덕 있는 불관용**이라고 부릅니다.",
        },
      },
      {
        keyword: "미덕 있는 불관용",
        title: "명세에 어긋난 입력을 오류로 돌려보내기",
        scene: "strict-share",
        body: [
          "RFC 9413은 명세에 없는 조건에 오류 복구 대신 치명적 오류를 내면 결함이 주목받는다고 씁니다. 새 구현은 엄격한 상대를 만나 문제를 빨리 발견합니다. 프로그램 안의 잘못된 값에 같은 판단을 하는 원칙이 **빠른 실패**입니다.",
          "효과를 내려면 엄격한 구현이 새 구현과 높은 확률로 마주칠 만큼 널리 배포돼야 합니다. 이 시뮬레이션에서 처음 수신자 3개 중 엄격한 수가 0, 1, 2, 3개일 때 30세대 뒤 실수를 안은 송신자는 75, 38, 7, 0개였습니다. 시드 20개의 평균 비율은 25.8, 9.5, 1.6, 0.0%였습니다.",
        ],
        note: {
          kind: "cost",
          text: "불관용은 명세가 뒷받침해야 합니다. RFC 9413은 이 지침이 구현을 제때 갱신할 수 있는 배포에만 맞는다고 씁니다. 갱신이 드문 배포에서는 너그러운 우회가 필요할 수 있고, 그때는 우회를 문서로 남기고 없앨 계획을 함께 적으라고 권합니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Robustness principle",
        gloss: "Follow the specification strictly when sending and be tolerant when receiving.",
      },
      {
        term: "Protocol decay",
        gloss:
          "Mistakes that receivers tolerated become entrenched until other implementations must tolerate them too.",
      },
      {
        term: "Bug-for-bug compatible",
        gloss: "Interoperating only by replicating the defects of widely deployed implementations.",
      },
      {
        term: "Request smuggling",
        gloss:
          "An attack that uses parsing differences between recipients to hide a request inside a harmless-looking one.",
      },
      {
        term: "Virtuous intolerance",
        gloss:
          "Answering input that violates the specification with a fatal error instead of recovering, so the fault gets attention.",
      },
      {
        term: "Fail Fast",
        gloss: "Fail immediately and visibly where a problem appears, so its cause shows early.",
        slug: "fail-fast",
      },
    ],
    chapters: [
      {
        keyword: "Robustness principle",
        title: "Be liberal in what you accept",
        scene: "corpus",
        body: [
          "The **robustness principle** appeared in the TCP specification, RFC 761, in 1980: TCP implementations should be conservative in what they do and liberal in what they accept from others. RFC 1122 makes it a general rule at every layer and says that if a specification defines four error codes, the software must not break when a fifth shows up.",
          "This scene is a local run of a Go model inside go test. 1,000 senders each send one HTTP field section, and each sender makes each of four mistakes that __RFC 9112__ forbids or leaves to the recipient with a 10% chance: whitespace between the field name and the colon, obsolete line folding (obs-fold), a bare LF as the line end, and two Content-Length lines with different values.",
          "In this simulation a strict receiver that follows RFC 9112 accepted 688 and rejected 312. A lenient receiver that accepts all four mistakes accepted all 1,000.",
        ],
        note: {
          kind: "limit",
          text: "The lenient receiver repaired the 312 messages with mistakes and told no sender about them. What happens when implementations that ship with mistakes pile up over generations? RFC 9413 describes that process as **protocol decay**.",
        },
      },
      {
        keyword: "Protocol decay",
        title: "Mistakes pile up on tolerance",
        scene: "decay",
        body: [
          "RFC 9413 says an implementation that is tolerant on receipt enters a pathological feedback cycle. Errors in implementations are permitted or ignored, and they become entrenched, forcing other implementations to tolerate them.",
          "The model adds 10 new senders and 1 new receiver in each of 30 generations. A new sender tries 3 deployed receivers and fixes whatever they reject. A new receiver is written strictly to the specification, then loosened one mistake at a time until 100 random tries of deployed senders all parse.",
          "In this simulation, when all 3 starting receivers were lenient, the senders that shipped with a mistake grew from 4 in generation 1 to 75 of 320 in generation 30, and every new receiver had to accept 3 mistakes to ship. When all 3 were strict, the count stayed at 0. The two stable points RFC 9413 describes, mostly strict or mostly tolerant of the same mistakes, show up in the model too.",
        ],
        note: {
          kind: "limit",
          text: "What breaks if a receiver turns strict after the mistakes have piled up? Having to match even entrenched mistakes is called being **bug-for-bug compatible**.",
        },
      },
      {
        keyword: "Bug-for-bug compatible",
        title: "Tightening later breaks senders",
        scene: "tighten",
        body: [
          "RFC 9413 calls it bug-for-bug compatible when an entrenched flaw becomes a de facto standard that every implementation must replicate. When servers that closed the connection on a TLS ClientHello ending in an empty extension were widely deployed, clients had to make sure their last extension was not empty.",
          "In this simulation a strict receiver deployed after 30 generations of the lenient-start world rejected 75 of 320 senders (23.4%). By the first mistake it hit, 23 were for a space before the colon, 24 for line folding and 28 for a bare LF. In the strict-start world the same receiver rejected none.",
        ],
        note: {
          kind: "cost",
          text: "The side that turns strict loses the senders that relied on its tolerance. Two receivers can also repair the same mistake differently. The attack on that difference is **request smuggling**.",
        },
      },
      {
        keyword: "Request smuggling",
        title: "Two lenient receivers read differently",
        scene: "split",
        body: [
          "RFC 9112 describes **request smuggling** as a technique that exploits differences in protocol parsing among recipients to hide requests that policy would block inside an apparently harmless request. It also notes that lenient whitespace parsing can lead to such vulnerabilities when multiple recipients each have their own interpretation of robustness.",
          "RFC 9112 specifies the handling of each mistake. A server must reject a request with whitespace between a field name and the colon with 400, and treat Content-Length values that differ as an unrecoverable error. Line folding is either rejected or replaced with spaces, and a bare LF may be accepted.",
          "In this simulation a __proxy__ that keeps the first value and a __backend__ that keeps the last read a different body length in 99 of 1,000 messages. For a message sent with Content-Length 120 and 360, one sees a 120-byte body and the other a 360-byte one. A strict receiver rejected all 99.",
        ],
        note: {
          kind: "limit",
          text: "When receivers tolerate in different ways, tolerance hurts interoperability. What if receivers reject input that violates the specification on purpose? RFC 9413 calls this **virtuous intolerance**.",
        },
      },
      {
        keyword: "Virtuous intolerance",
        title: "Return a fatal error for input the spec forbids",
        scene: "strict-share",
        body: [
          "RFC 9413 says generating fatal errors for unspecified conditions instead of attempting error recovery ensures that faults receive attention. A new implementation that meets an intolerant peer discovers its problem quickly. The principle that makes the same call for bad values inside a program is **fail fast**.",
          "To work, intolerant implementations must be deployed widely enough that new implementations meet them with high probability. In this simulation, with 0, 1, 2 and 3 of the 3 starting receivers strict, 75, 38, 7 and 0 senders carried a mistake after 30 generations. The mean share over 20 seeds was 25.8, 9.5, 1.6 and 0.0%.",
        ],
        note: {
          kind: "cost",
          text: "Intolerance needs the specification behind it. RFC 9413 says its guidance applies only where implementations can be updated in time. Deployments that are rarely updated may need tolerant workarounds, and then the workaround should be documented together with a plan to remove it.",
        },
      },
    ],
  },
};
