import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/hexagonal-architecture.tsv
// 기록한 실행: research/verify/hexagonal-architecture/run.sh (Node v24.21.0, 한 머신, Docker 없음)
export const guide: PatternGuide = {
  origin:
    "Alistair Cockburn이 2005년 글에서 Ports and Adapters라는 이름으로 정리했습니다. 육각형은 여섯이라는 숫자가 중요해서 고른 모양이 아니라, 그림에 포트와 어댑터를 필요한 만큼 그릴 자리를 주려고 고른 모양입니다.",
  whenToUse: [
    "같은 도메인 로직을 여러 입력이 써야 할 때. AWS는 여러 종류의 클라이언트가 같은 도메인 로직을 쓸 때 이 패턴을 쓰라고 합니다. Cockburn은 사용자, 프로그램, 자동 테스트, 배치 스크립트가 애플리케이션을 똑같이 구동하게 하는 것을 의도로 적습니다.",
    "데이터 출처나 저장소가 바뀔 것을 알 때. Netflix Studio Workflows 팀은 모놀리스가 언젠가 쪼개질 것을 알고 데이터 출처를 저장소 인터페이스 뒤에 두었습니다. 한 엔티티의 읽기를 JSON API에서 GraphQL 데이터 출처로 2시간 안에 옮겼습니다.",
    "인프라 없이 도메인 규칙을 테스트해야 할 때. 이 항목의 기록에서 직접 호출 버전은 DB와 결제 서비스 없이 테스트 6개 중 1개만 통과했고, 포트 버전은 메모리 어댑터로 6개 모두 통과했습니다. Netflix는 대부분의 테스트를 인터랙터에 두고 약 3000개 스펙을 단일 프로세스에서 100초에 돌린다고 적습니다.",
  ],
  whenNotToUse: [
    "입력과 출력이 하나씩이고 바뀔 일이 없을 때. AWS는 어댑터 코드가 입력과 출력이 여럿이거나 저장소가 바뀔 때만 정당화되고, 아니면 유지할 계층 하나를 더할 뿐이라고 적습니다. 이 항목의 기록에서 같은 주문 흐름이 파일 1개 38줄에서 파일 8개 126줄이 됐습니다.",
    "호출 경로의 지연을 한 단계도 늘리기 어려울 때. AWS는 포트와 어댑터가 계층을 하나 더해 지연이 생길 수 있다고 적습니다.",
    "메모리 어댑터 테스트만으로 끝내려 할 때. 포트 뒤의 실제 어댑터가 DB와 서비스에 맞는지는 따로 확인해야 합니다. Netflix는 데이터 출처 테스트와 전체 스택 통합 스펙을 따로 두고, 이 항목의 기록에서도 SQLite와 HTTP 어댑터를 붙인 통합 스위트가 따로 필요했습니다.",
  ],
  cases: [
    {
      title: "Netflix Studio Workflows, 데이터 출처 바꾸기",
      scenario:
        "데이터 출처를 저장소 인터페이스 뒤에 둔 스튜디오 앱입니다. 여러 서비스와 모놀리스에서 데이터를 읽고, 엔티티, 저장소 인터페이스, 인터랙터로 짰으며, 데이터 출처는 저장소 인터페이스를 구현하는 어댑터입니다. 한 엔티티의 읽기를 JSON API에서 GraphQL 데이터 출처로 한 줄을 바꿔 2시간 안에 옮겼습니다.",
      sourceLabel: "Netflix Technology Blog: Ready for changes with Hexagonal Architecture",
      sourceUrl:
        "https://netflixtechblog.com/ready-for-changes-with-hexagonal-architecture-b315ec967749",
    },
    {
      title: "AWS Lambda 도메인 모델 예제",
      scenario:
        "Lambda 함수의 예약 규칙을 DynamoDB 접근과 나눕니다. API Gateway가 부르는 함수에서 규칙은 도메인 모델과 입력 포트에, DynamoDB 접근은 어댑터 클래스에 둡니다. 도메인 모델은 목 객체를 주입해 DB 없이 단위 테스트합니다.",
      sourceLabel: "AWS Prescriptive Guidance: Hexagonal architecture pattern",
      sourceUrl:
        "https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/hexagonal-architecture.html",
    },
    {
      title: "Cockburn의 할인 계산 예제",
      scenario:
        "금액은 사용자 쪽 포트로, 요율은 DB 쪽 포트로 받습니다. 계산식은 할인 = 금액 x 요율입니다. FIT 테스트 어댑터가 메모리 요율 저장소를 생성자에 넘겨, GUI와 실제 DB 없이 같은 애플리케이션을 테스트합니다.",
      sourceLabel: "Alistair Cockburn: Hexagonal architecture",
      sourceUrl: "https://alistair.cockburn.us/hexagonal-architecture/",
    },
  ],
  alternatives: [
    {
      name: "계층형 아키텍처",
      slug: "layered-architecture",
      reason:
        "도메인이 데이터 접근 계층에 의존하는 구조입니다. 표현, 도메인, 데이터 접근을 위에서 아래로 쌓습니다. Cockburn은 사람들이 층 그림의 선을 진지하게 지키지 않아 로직이 층 경계를 넘는다고 적습니다.",
    },
    {
      name: "클린 아키텍처",
      slug: "clean-architecture",
      reason:
        "같은 생각을 동심원과 의존 규칙으로 더 잘게 나눕니다. 원은 엔티티, 유스케이스, 어댑터, 프레임워크입니다. Robert C. Martin은 헥사고날 아키텍처를 이 구조가 하나로 묶은 생각 중 하나로 꼽습니다.",
    },
    {
      name: "의존성 주입",
      slug: "dependency-injection",
      reason:
        "포트에 어떤 어댑터를 꽂을지 조립 지점에서 주입으로 정합니다. Cockburn은 의존성 역전 원칙과 Fowler의 의존성 주입을 바꿔 끼울 수 있는 어댑터를 만드는 방법으로 듭니다.",
    },
  ],
};
