import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/end-to-end-principle.tsv
// 모델 실행 기록: research/verify/end-to-end-principle (Go 1.26.0, go test 안에서 돌린 시드 고정
// 모델과 실제 go 명령, Apple M4 Pro 한 대; evidence/verify/end-to-end-principle)
export const guide: PatternGuide = {
  origin:
    "J. H. Saltzer, D. P. Reed, D. D. Clark의 End-to-End Arguments in System Design(ACM Transactions on Computer Systems, 1984)에서 나왔습니다. 1981년 파리의 분산 컴퓨팅 시스템 학회에서 발표한 논문을 고친 판이고, 저자들은 이 논증이 오래전부터 쓰였지만 명시적으로 정리되지 않았다고 썼습니다.",
  whenToUse: [
    "데이터가 끝까지 정확해야 할 때. 논문은 통신 시스템이 완벽히 믿을 만해도 디스크, 버퍼 복사, 메모리 오류 같은 위험이 남으므로 파일 전송 프로그램이 종단 간 체크섬과 재시도를 직접 해야 한다고 씁니다.",
    "상대가 요청을 처리했는지 알아야 할 때. 논문은 애플리케이션이 원하는 것은 배달 확인이 아니라 상대가 그 메시지대로 행동했는지이고, 그 확인은 상대 애플리케이션만 줄 수 있다고 씁니다. 이 시뮬레이션에서 배달 확인으로 끝낸 파일 200개 중 17개가 받는 쪽에 없거나 손상돼 있었습니다.",
    "재시도가 중복을 만들 수 있을 때. 논문은 애플리케이션이 자기 재시도로 만든 중복은 통신 시스템이 거를 수 없고 애플리케이션이 직접 걸러야 한다고 씁니다.",
    "중간 단계를 믿을 수 없을 때. 논문은 통신 시스템이 암호화하면 키 관리를 맡겨야 하고 대상 노드에서 데이터가 평문이 되며 인증은 애플리케이션이 여전히 확인해야 한다고 씁니다.",
  ],
  whenNotToUse: [
    "하위 계층 검사를 없애자는 근거로 쓸 때. 논문은 하위 계층이 신뢰성에 아무 역할도 하지 않아야 한다는 결론은 지나치게 단순하다고 씁니다. 이 시뮬레이션에서 끝 검사만 쓰면 패킷 64개 파일의 평균 전송이 14.11번, 홉 검사를 함께 쓰면 1.15번이었습니다.",
    "실시간 음성처럼 늦은 정확함보다 제때가 중요할 때. 논문은 실시간 통화에서 하위 계층이 비트 단위 정확성을 추구하면 지연이 생기므로 조금 손상된 패킷을 그대로 쓰는 편이 낫다고 씁니다. 같은 음성이라도 녹음해 두는 시스템이면 판단이 달라집니다.",
    "끝을 정하지 않고 적용할 때. 논문은 종단 간 원칙이 절대 규칙이 아니라 지침이며, 어느 끝점에 적용할지 신중하게 정해야 한다고 씁니다.",
  ],
  cases: [
    {
      title: "MIT: 게이트웨이 안에서 뒤바뀐 바이트 쌍",
      scenario:
        "MIT의 한 네트워크는 게이트웨이 사이 홉마다 패킷 체크섬을 썼고, 개발자들은 네트워크가 믿을 만한 전송을 한다고 여겼습니다. 한 게이트웨이가 버퍼를 복사하며 백만 바이트에 한 번꼴로 바이트 쌍을 뒤바꿨고, 여러 번 전송된 운영체제 소스 파일 일부가 손상돼 옛 출력물과 손으로 대조해야 했습니다.",
      sourceLabel: "Saltzer, Reed, Clark, End-to-End Arguments in System Design (1984)",
      sourceUrl: "https://web.mit.edu/Saltzer/www/publications/endtoend/endtoend.pdf",
    },
    {
      title: "SWALLOW: 하위 계층의 중복 제거와 배달 확인 빼기",
      scenario:
        "MIT의 SWALLOW 분산 저장 시스템은 객체 식별자와 버전으로 중복 쓰기를 알아낼 수 있어 메시지 계층에서 중복 제거를 뺐습니다. 쓰기의 확인은 데이터가 안전하게 저장됐다는 상위 계층의 응답으로 대신하고 배달 확인을 없애 전송 메시지 수가 절반이 됐습니다.",
      sourceLabel: "Saltzer, Reed, Clark, End-to-End Arguments in System Design (1984)",
      sourceUrl: "https://web.mit.edu/Saltzer/www/publications/endtoend/endtoend.pdf",
    },
    {
      title: "Amazon S3: 체크섬이 없던 내부 상태 메시지",
      scenario:
        "2008년 7월 Amazon S3는 서버 간 가십 메시지 몇 개의 비트 하나가 바뀌어 메시지는 읽히지만 시스템 상태가 틀린 채 퍼지면서 여러 시간 요청을 처리하지 못했습니다. 고객 객체에는 MD5 체크섬을 썼지만 이 내부 상태 정보에는 같은 보호가 없었고, AWS는 상태 메시지에 체크섬을 더해 손상을 감지하고 거부하기로 했습니다.",
      sourceLabel: "AWS, Amazon S3 Availability Event: July 20, 2008 (보관본)",
      sourceUrl:
        "https://web.archive.org/web/2008id_/http://status.aws.amazon.com/s3-20080720.html",
    },
    {
      title: "Go 모듈: 프록시를 지나도 go.sum으로 검사",
      scenario:
        "go 명령은 내려받은 모듈 zip과 go.mod의 해시를 주 모듈의 go.sum과 비교하고, 다르면 보안 오류를 내고 파일을 모듈 캐시에 넣지 않습니다. 이 항목의 기록에서 첫 다운로드 뒤 프록시의 zip을 바꾸자 go mod download가 checksum mismatch와 SECURITY ERROR로 멈췄고, go.sum 줄이 없고 GOSUMDB=off이면 바뀐 zip을 받아들였습니다.",
      sourceLabel: "Go Modules Reference, Authenticating modules",
      sourceUrl: "https://go.dev/ref/mod#authenticating",
    },
  ],
  alternatives: [
    {
      name: "전달 보장 수준",
      slug: "delivery-semantics",
      reason:
        "함께 봅니다. 논문은 통신 시스템이 중복을 걸러도 애플리케이션의 재시도가 만든 중복은 거를 수 없다고 씁니다. 전송 계층의 보장만으로는 정확히 한 번 처리를 만들 수 없고 양 끝이 맡아야 합니다.",
    },
    {
      name: "멱등 키",
      slug: "idempotency-key",
      reason:
        "함께 씁니다. 중복 요청은 하위 계층이 아니라 애플리케이션이 스스로 알아볼 수 있는 키로 걸러야 완전히 막을 수 있습니다. 이 시뮬레이션에서 처리 확인으로 다시 보내면 7개가 두 번 저장됐고 파일 ID로 거르면 0개였습니다.",
    },
    {
      name: "2단계 커밋",
      slug: "two-phase-commit",
      reason:
        "함께 봅니다. 논문은 다른 호스트의 동작이 성공할 때만 실행해야 하는 요청에는 정교한 종단 간 확인 응답인 2단계 커밋이 필요하다고 씁니다. 이 프로토콜들은 통신 시스템의 신뢰성, 순서, 중복 제거에 정확성을 기대지 않습니다.",
    },
  ],
};
