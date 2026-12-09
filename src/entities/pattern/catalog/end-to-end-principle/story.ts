import type { SceneId } from "@/entities/pattern/catalog/end-to-end-principle/simulation";
import type { StoryKeyword, StoryNoteKind } from "@/entities/pattern/ui/StoryChapters";
import type { Locale } from "@/shared/i18n/locale";

// 사실 주장의 출처: research/claims/end-to-end-principle.tsv
// 장면과 수치는 research/verify/end-to-end-principle에서 go test 안에서 돌린 Go 모델의 로컬
// 실행입니다(Apple M4 Pro 한 대, 시드 1984, evidence/verify/end-to-end-principle/results.tsv).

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
        term: "홉 단위 검사",
        gloss: "링크나 홉마다 체크섬을 확인하고 틀린 패킷을 그 구간에서 다시 보내는 방식입니다.",
      },
      {
        term: "종단 간 검사",
        gloss:
          "받는 쪽 애플리케이션이 저장한 결과를 다시 확인하고 맞을 때만 전송을 확정하는 방식입니다.",
      },
      {
        term: "종단 간 원칙",
        gloss:
          "어떤 기능은 통신 양 끝에 있는 애플리케이션의 지식과 도움이 있어야만 완전하고 정확하게 구현할 수 있다는 논증입니다.",
      },
      {
        term: "재시도 비용",
        gloss:
          "실패할 때마다 다시 보내는 양으로, 끝에서만 확인하면 파일 길이에 따라 지수적으로 늘어납니다.",
      },
      {
        term: "성능 향상",
        gloss:
          "하위 계층의 신뢰성 기능은 정확성이 아니라 재시도를 줄이는 데 기여한다는 논문의 관점입니다.",
      },
      {
        term: "종단 간 확인 응답",
        gloss: "배달이 아니라 상대 애플리케이션이 요청을 처리했는지를 알려 주는 확인입니다.",
      },
      {
        term: "멱등 키",
        gloss: "요청마다 고유 키를 붙여 같은 키의 재요청에는 저장한 첫 결과를 돌려주는 방식입니다.",
        slug: "idempotency-key",
      },
    ],
    chapters: [
      {
        keyword: "홉 단위 검사",
        title: "홉마다 체크섬으로 확인하기",
        scene: "hop",
        body: [
          "통신망에 신뢰성을 맡기는 쉬운 방법은 홉마다 체크섬을 붙이고 틀리면 그 홉에서 다시 보내는 것입니다. Saltzer, Reed, Clark의 논문이 전하는 MIT의 한 네트워크도 게이트웨이 사이 홉마다 패킷 체크섬을 썼고, 애플리케이션 개발자들은 [네트워크가 믿을 만한 전송을 해 준다고](fallacies-distributed) 여겼습니다.",
          "데이터는 게이트웨이에 머무는 동안 보호받지 못했습니다. 한 게이트웨이가 입력 버퍼에서 출력 버퍼로 복사하며 백만 바이트에 한 번꼴로 바이트 쌍을 뒤바꿨고, 여러 번 전송된 운영체제 소스 파일 일부가 손상돼 주인들은 옛 출력물과 손으로 대조해 고쳐야 했습니다.",
          "이 장면은 그 상황을 옮긴 Go 모델을 go test 안에서 돌린 로컬 실행입니다. 256바이트 패킷 64개짜리 파일 200개가 링크 4개와 게이트웨이 3개를 지납니다. 링크는 패킷의 비트 하나를 1% 확률로 뒤집고, 게이트웨이는 패킷을 복사하며 0.05% 확률로 바이트 쌍을 뒤바꾼 뒤 바뀐 내용으로 CRC를 계산합니다. 이 시뮬레이션에서 홉마다 CRC-32를 검사해 527번 다시 보냈지만 파일 18개(예측 18.3개)가 손상된 채 저장됐습니다.",
        ],
        note: {
          kind: "limit",
          text: "홉 검사는 링크 위의 손상만 봅니다. 두 검사 사이에서 생긴 손상은 끝에서 파일 전체를 다시 확인해야 보입니다. 이 방식이 **종단 간 검사**입니다.",
        },
      },
      {
        keyword: "종단 간 검사",
        title: "끝에서 다시 읽어 확인하고 재시도하기",
        scene: "e2e",
        body: [
          "논문은 이를 종단 간 검사와 재시도라고 부릅니다. B의 파일 전송 프로그램이 디스크에 쓴 사본을 다시 읽어 체크섬을 계산해 A에 보내고, 원본의 체크섬과 같을 때만 전송을 확정합니다. 다르면 처음부터 다시 보냅니다.",
          "여기서 **종단 간 원칙**이 나옵니다. 어떤 기능은 통신 양 끝에 있는 애플리케이션의 지식과 도움이 있어야만 완전하고 정확하게 구현할 수 있으므로 통신 시스템의 기능으로는 제공할 수 없다는 논증입니다. 통신 시스템이 아무리 믿을 만해도 파일 전송 프로그램은 자기 검사를 해야 합니다.",
          "이 시뮬레이션에서 홉 검사 없이 끝에서 SHA-256만 검사하면 손상된 채 저장된 파일은 0개였습니다. 대신 파일 200개에 2,822번, 파일당 평균 14.11번을 보냈고, 링크 전송은 최소의 14.11배였습니다.",
        ],
        note: {
          kind: "cost",
          text: "끝에서만 검사하면 어느 링크에서 비트 하나만 틀려도 파일 전체를 다시 보냅니다. 파일이 길어지면 이 **재시도 비용**은 어떻게 늘어날까요?",
        },
      },
      {
        keyword: "재시도 비용",
        title: "파일이 길수록 늘어나는 재시도",
        scene: "length",
        body: [
          "논문은 메시지 백 개 중 하나를 잃는 네트워크를 예로 듭니다. 파일 전체를 보낸 뒤 확인하면 파일이 길수록 모든 패킷이 무사할 확률이 지수적으로 줄어 예상 전송 시간이 지수적으로 늘어납니다.",
          "이 모델에서 한 번의 전송이 성공하려면 링크 전송 4n번과 게이트웨이 복사 3n번이 모두 무사해야 하고, 평균 전송 횟수는 그 확률의 역수입니다. 이 시뮬레이션에서 끝에서만 검사하면 패킷 4, 8, 16, 32, 64개 파일의 평균 전송이 1.11, 1.46, 1.97, 3.96, 14.11번이었고 예측 1.18, 1.40, 1.95, 3.80, 14.42번과의 차이는 6.1% 이하였습니다. 홉 검사를 함께 쓰면 1.01, 1.01, 1.02, 1.05, 1.15번이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "홉 검사는 재시도를 크게 줄이지만 정확성은 끝 검사가 맡습니다. 하위 계층의 신뢰성 기능은 무엇을 위해 두는 걸까요? 논문의 답은 **성능 향상**입니다.",
        },
      },
      {
        keyword: "성능 향상",
        title: "하위 계층 검사는 재시도를 줄이는 데 쓰기",
        scene: "both",
        body: [
          "논문은 하위 계층이 신뢰성에 아무 역할도 하지 말라는 결론은 지나치게 단순하다고 씁니다. 하위 계층이 완벽한 신뢰성을 줄 필요는 없고, 얼마나 투자할지는 정확성 요구가 아니라 성능에 따른 공학적 절충입니다. 하위 계층에 두면 그 기능이 필요 없는 애플리케이션도 비용을 내고, 하위 계층은 상위 계층만큼 정보가 없어 일을 덜 효율적으로 할 수 있습니다.",
          "이 시뮬레이션에서 홉 검사만 쓰면 손상 18개에 링크 전송 1.01배, 끝 검사만 쓰면 손상 0개에 14.11배, 둘 다 쓰면 손상 0개에 1.16배였습니다. 둘 다 쓴 경우 파일 200개에 229번을 보냈고, 다시 보낸 29번은 모두 게이트웨이의 바이트 교환 때문이었습니다.",
        ],
        note: {
          kind: "limit",
          text: "데이터가 무사히 도착했다고 상대가 그 데이터를 처리했다는 뜻은 아닙니다. 확인 응답도 끝에서 받아야 할까요? 논문은 이를 **종단 간 확인 응답**으로 설명합니다.",
        },
      },
      {
        keyword: "종단 간 확인 응답",
        title: "배달 확인 대신 처리 확인 받기",
        scene: "ack",
        body: [
          "ARPANET은 메시지를 배달할 때마다 RFNM이라는 패킷을 돌려보냈지만 애플리케이션에는 별 도움이 되지 않았습니다. 애플리케이션이 알고 싶은 것은 배달 여부가 아니라 상대가 요청대로 행동했는지이고, 그 확인은 상대 애플리케이션만 줄 수 있습니다.",
          "이 모델에서 B는 마지막 패킷을 받은 뒤 디스크에 쓰기 전에 5% 확률로 죽고, B의 확인 응답은 5% 확률로 사라집니다. 이 시뮬레이션에서 배달 확인으로 끝내면 송신자가 끝났다고 여긴 200개 중 17개가 B에 없거나 손상돼 있었습니다. B가 저장한 사본의 SHA-256으로 확인하면 잃은 파일은 0개였지만, 확인 응답이 사라져 다시 보낸 탓에 7개가 두 번 저장됐습니다. B가 [파일 ID로 중복을 거르면](idempotent-consumer) 0개였습니다.",
          "논문은 애플리케이션이 자기 재시도로 만든 중복은 통신 시스템에 다른 메시지로 보이므로 애플리케이션이 직접 걸러야 한다고 씁니다. 요청마다 키를 붙여 거르는 방식이 **멱등 키**이고, 전송 계층이 보장하는 범위는 [전달 보장 수준](delivery-semantics)에서 다룹니다.",
        ],
        note: {
          kind: "limit",
          text: "끝이 어디인지도 애플리케이션이 정합니다. 실시간 음성 통화는 다시 보낸 정확한 패킷을 기다리기보다 조금 손상된 패킷을 그대로 쓰는 편이 낫고, 녹음해 두었다가 듣는 음성 메시지 시스템이라면 판단이 달라집니다. 논문은 종단 간 원칙을 절대 규칙이 아니라 설계 분석을 돕는 지침이라고 씁니다.",
        },
      },
    ],
  },
  en: {
    keywords: [
      {
        term: "Hop-by-hop check",
        gloss: "A checksum on every link or hop, with a damaged packet resent over that hop.",
      },
      {
        term: "End-to-end check",
        gloss:
          "The receiving application checks what it stored and commits the transfer only when it matches.",
      },
      {
        term: "End-to-end argument",
        gloss:
          "Some functions can be implemented completely and correctly only with the knowledge and help of the applications at the end points.",
      },
      {
        term: "Retry cost",
        gloss:
          "How much is sent again after failures; with a check at the end only it grows exponentially with file length.",
      },
      {
        term: "Performance enhancement",
        gloss:
          "The paper's view that reliability in a lower layer reduces retries rather than providing correctness.",
      },
      {
        term: "End-to-end acknowledgement",
        gloss:
          "An acknowledgement that the target application acted on the request, not just that it was delivered.",
      },
      {
        term: "Idempotency Key",
        gloss:
          "A unique key on each request, so a retry with the same key gets the first stored result.",
        slug: "idempotency-key",
      },
    ],
    chapters: [
      {
        keyword: "Hop-by-hop check",
        title: "Check a checksum on every hop",
        scene: "hop",
        body: [
          "The easy way to make a network reliable is a checksum on every hop, with a resend over the hop when it fails. A network at MIT that Saltzer, Reed and Clark describe used a packet checksum on each hop from one gateway to the next, and application programmers assumed [the network was providing reliable transmission](fallacies-distributed).",
          "The data was unprotected while stored in each gateway. One gateway interchanged a byte pair about once in every million bytes while copying from an input to an output buffer, and some operating system source files that went through it repeatedly were corrupted; their owners had to compare them by hand with old listings.",
          "This scene is a local run of a Go model of that situation inside go test. 200 files of 64 packets of 256 bytes cross 4 links and 3 gateways. A link flips one bit of a packet with a 1% chance, and a gateway swaps a byte pair with a 0.05% chance while copying a packet, then computes the CRC over the changed bytes. In this simulation CRC-32 checks on every hop caused 527 resends, yet 18 files (18.3 predicted) were stored corrupt.",
        ],
        note: {
          kind: "limit",
          text: "Hop checks see damage on the links only. Damage between two checks shows only when the whole file is checked again at the end. That is the **end-to-end check**.",
        },
      },
      {
        keyword: "End-to-end check",
        title: "Read it back at the end, check and retry",
        scene: "e2e",
        body: [
          "The paper calls it end-to-end check and retry. The file transfer program at B reads the copy back from its disk, recalculates the checksum and sends it to A, and the transfer commits only if it matches the original's. If not, it is retried from the beginning.",
          "This is where the **end-to-end argument** comes from: a function that can be implemented completely and correctly only with the knowledge and help of the applications at the end points cannot be provided as a feature of the communication system. However reliable the communication system is, the file transfer program must still do its own check.",
          "In this simulation a SHA-256 check at the end with no hop checks stored no corrupt file. It took 2,822 sends for 200 files, 14.11 per file on average, and 14.11 times the minimum link sends.",
        ],
        note: {
          kind: "cost",
          text: "With a check at the end only, one flipped bit on any link sends the whole file again. How does this **retry cost** grow as files get longer?",
        },
      },
      {
        keyword: "Retry cost",
        title: "Longer files, more retries",
        scene: "length",
        body: [
          "The paper's example is a network that drops one message in a hundred. If the file is sent and then checked, the probability that all packets arrive correctly decreases exponentially with file length, so the expected time to transmit it grows exponentially.",
          "In this model one attempt succeeds only if all 4n link sends and 3n gateway copies are clean, and the mean number of attempts is the inverse of that probability. In this simulation, with the end check only, files of 4, 8, 16, 32 and 64 packets took 1.11, 1.46, 1.97, 3.96 and 14.11 sends on average, within 6.1% of the predicted 1.18, 1.40, 1.95, 3.80 and 14.42. With hop checks as well they took 1.01, 1.01, 1.02, 1.05 and 1.15.",
        ],
        note: {
          kind: "limit",
          text: "Hop checks cut the retries sharply, but correctness still rests on the end check. What are lower-layer reliability measures for, then? The paper's answer is **performance enhancement**.",
        },
      },
      {
        keyword: "Performance enhancement",
        title: "Use lower-layer checks to cut retries",
        scene: "both",
        body: [
          "The paper says it would be too simplistic to conclude that lower levels should play no part in reliability. They need not provide perfect reliability, and how much to invest is an engineering tradeoff based on performance, not a requirement for correctness. A function in a lower layer is paid for by applications that do not need it, and the lower layer may lack the information to do the job as efficiently.",
          "In this simulation hop checks alone left 18 corrupt files at 1.01 times the minimum link sends, the end check alone left 0 at 14.11 times, and both left 0 at 1.16 times. With both, 200 files took 229 sends, and all 29 resends were caused by gateway byte swaps.",
        ],
        note: {
          kind: "limit",
          text: "Data arriving intact does not mean the other side acted on it. Should the acknowledgement come from the end too? The paper explains this as the **end-to-end acknowledgement**.",
        },
      },
      {
        keyword: "End-to-end acknowledgement",
        title: "Ask for an acknowledgement of the action, not of delivery",
        scene: "ack",
        body: [
          "The ARPANET returned a packet called RFNM whenever it delivered a message, but it was never found very helpful to applications. What the application wants to know is whether the target acted on the message, and only the target application can say so.",
          "In this model B crashes with a 5% chance after the last packet arrives and before it writes the file, and B's acknowledgement is lost with a 5% chance. In this simulation, finishing on the delivery acknowledgement left 17 of the 200 files the sender considered done missing or corrupt at B. Checking the SHA-256 of B's stored copy lost no file, but 7 were stored twice because lost acknowledgements caused resends. With B [dropping duplicates by file id](idempotent-consumer), none were.",
          "The paper says duplicates an application creates with its own retries look like different messages to the communication system, so the application must suppress them itself. Tagging each request with a key for that is an **idempotency key**; what the transport can guarantee is covered in [Delivery Semantics](delivery-semantics).",
        ],
        note: {
          kind: "limit",
          text: "Where the ends are is also for the application to decide. A real-time voice call is better off playing a slightly damaged packet than waiting for a correct resend, while a voice message system that stores the recording for later changes the answer. The paper calls the end-to-end argument not an absolute rule but a guideline for design analysis.",
        },
      },
    ],
  },
};
