import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/postels-law.tsv
// 모델 실행 기록: research/verify/postels-law (Go 1.26.0, go test 안에서 돌린 시드 고정 모델,
// Apple M4 Pro 한 대; evidence/verify/postels-law)
export const guide: PatternGuide = {
  origin:
    "Jon Postel이 편집한 1980년 RFC 761(TCP)의 2.10절 Robustness Principle에서 나왔습니다. 같은 해 RFC 760(IP)에는 명세에 다른 해석의 여지가 있다는 문장 뒤에 같은 원칙이 실렸고, RFC 1122(1989)는 이를 모든 계층의 규칙으로 넓혔습니다. 2023년 RFC 9413은 받을 때 너그러운 해석이 시간이 지나며 상호 운용성을 해친다고 정리했습니다.",
  whenToUse: [
    "사람이 직접 쓰는 입력을 받을 때. RFC 9413은 사용자가 입력을 만드는 경우 유연성이 비전문가의 접근성을 높일 수 있다고 보고 HTML 작성을 예로 듭니다.",
    "명세가 정한 확장 지점에서 모르는 값을 받을 때. RFC 1122는 헤더 필드의 열거형이 불완전하다고 가정해야 하며 다섯 번째 오류 코드가 와도 실패하지 말아야 한다고 씁니다. RFC 8701은 TLS에서 응답하는 쪽이 모르는 값을 무시해야 새 기능을 들일 수 있다고 적습니다.",
    "갱신할 수 없는 배포와 이어야 할 때. RFC 9413은 배포 주기가 긴 경우 견고성 원칙을 따르는 임시 우회가 필요할 수 있다고 봅니다. 그때는 우회의 내용과 없앨 계획을 문서로 남기라고 권합니다.",
    "보낼 때. RFC 1122는 원칙의 두 번째 부분도 거의 같은 만큼 중요하다고 쓰고, 다른 호스트의 결함을 생각해 합법이지만 잘 쓰이지 않는 기능을 피하라고 권합니다.",
  ],
  whenNotToUse: [
    "명세가 오류 처리를 정한 입력일 때. RFC 9112는 필드 이름과 콜론 사이에 공백이 있는 요청을 서버가 400으로 거절해야 한다고 정하고, 이 공백의 처리 차이가 과거 보안 취약점으로 이어졌다고 적습니다.",
    "여러 수신자가 같은 메시지를 따로 해석할 때. RFC 9112는 여러 수신자가 각자 견고성을 해석하면 너그러운 파싱이 요청 스머글링 취약점이 될 수 있다고 씁니다. 이 시뮬레이션에서 처음 값과 마지막 값을 쓰는 두 수신자는 1,000개 중 99개에서 본문 길이를 다르게 읽었습니다.",
    "구현을 갱신할 수 있는 프로토콜일 때. RFC 9413은 많은 문제를 너그러움 대신 명세와 구현을 함께 고치는 능동적 유지보수로 푸는 편이 낫다고 봅니다. 이 시뮬레이션에서 너그럽게 시작한 세계는 30세대 뒤 송신자 320개 중 75개가 실수를 안고 있었습니다.",
    "새 프로토콜의 초기 구현일 때. RFC 9413은 초기 구현의 동작이 이후 모든 구현에 영향을 주므로 명세를 더 엄격하게 따라야 한다고 씁니다. 초기 배포의 오류 허용이 가장 문제를 일으키기 쉽다고도 적었습니다.",
  ],
  cases: [
    {
      title: "TLS: 빈 확장으로 끝나는 ClientHello",
      scenario:
        "일부 TLS 서버 구현은 ClientHello가 빈 확장으로 끝나면 연결을 끊었습니다. 이 서버들이 널리 배포돼 있어 클라이언트는 이 버그를 알고 마지막 확장이 비어 있지 않게 만들어야 했습니다. RFC 9413은 이를 굳은 결함이 사실상의 표준이 되는 예로 듭니다.",
      sourceLabel: "RFC 9413, Maintaining Robust Protocols, 4.1",
      sourceUrl: "https://www.rfc-editor.org/rfc/rfc9413.html#section-4.1",
    },
    {
      title: "GREASE: 모르는 값을 일부러 보내기",
      scenario:
        "모르는 값을 거부하는 버그가 있는 TLS 구현은 기존 상대와는 잘 통해 눈에 띄지 않고 퍼질 수 있습니다. RFC 8701은 쓰지 않는 값을 예약해 구현이 무작위로 광고하게 합니다. 올바른 상대는 무시하고, 모르는 값을 견디지 못하는 상대는 실패해 실수가 퍼지기 전에 드러납니다.",
      sourceLabel: "RFC 8701, GREASE for TLS",
      sourceUrl: "https://www.rfc-editor.org/rfc/rfc8701.html",
    },
    {
      title: "BGP: 잘못된 UPDATE의 처리를 명세로 정리",
      scenario:
        "RFC 4271은 잘못된 BGP UPDATE를 받으면 세션을 재설정하라고 정했지만 이 요구는 널리 구현되지 않았습니다. 많은 배포는 해당 경로를 철회된 것으로 다루는 식으로 덜 엄격하게 처리했고, RFC 7606이 이 관행을 오류 조건별 필수 동작과 함께 명세로 정리했습니다.",
      sourceLabel: "RFC 9413, Maintaining Robust Protocols, 2.3",
      sourceUrl: "https://www.rfc-editor.org/rfc/rfc9413.html#section-2.3",
    },
    {
      title: "Kubernetes: 무시되던 필드 오타를 엄격하게 거절",
      scenario:
        "Kubernetes v1.8 이전에는 replica: 1000처럼 s를 빠뜨린 오타가 무시되어 replicas가 1로 돌아가는 장애가 날 수 있었습니다. 서버 쪽 필드 검증은 v1.27에서 GA가 됐고, kubectl은 이를 Strict 모드로 씁니다. kubectl apply의 --validate는 기본값이 strict이고, ignore로 두면 모르는 필드와 중복 필드를 조용히 버립니다.",
      sourceLabel: "Kubernetes Blog, Server Side Field Validation and OpenAPI V3 move to GA (2023)",
      sourceUrl: "https://kubernetes.io/blog/2023/04/24/openapi-v3-field-validation-ga/",
    },
  ],
  alternatives: [
    {
      name: "빠른 실패",
      slug: "fail-fast",
      reason:
        "비교됩니다. RFC 9413은 명세에 없는 조건에 오류 복구 대신 치명적 오류를 내면 결함이 주목받는다고 씁니다. 빠른 실패는 같은 판단을 프로그램 안의 설정과 전제 조건에 적용합니다.",
    },
    {
      name: "확장 후 축소",
      slug: "expand-contract",
      reason:
        "함께 씁니다. 새 필드를 먼저 더하는 단계는 받는 쪽이 모르는 값을 무시해야 안전합니다. RFC 9413은 이런 처리를 수신자의 너그러움에 맡기지 말고 확장 규칙으로 명세에 정하라고 씁니다.",
    },
    {
      name: "하이럼의 법칙",
      slug: "hyrums-law",
      reason:
        "함께 봅니다. 받을 때 너그러우면 그 너그러움에 기대는 구현이 생겨 나중에 엄격하게 바꾸기 어렵습니다. RFC 9413은 배포된 구현과의 상호 운용이 공식 명세를 넘어서는 사실상의 적합성 시험이 된다고 씁니다.",
    },
  ],
};
