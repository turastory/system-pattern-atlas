import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/builder.tsv
// 실행 기록: research/verify/builder (Go 1.26.0, tsc 6.0.3, Node v24.21.0, Apple M4 Pro 한 대;
// evidence/verify/builder)
export const guide: PatternGuide = {
  origin:
    "Gamma, Helm, Johnson, Vlissides의 책 Design Patterns: Elements of Reusable Object-Oriented Software가 생성 패턴의 하나로 정리했습니다. 의도는 복잡한 객체의 생성 과정을 표현과 분리해, 같은 생성 과정으로 다른 표현을 만들게 하는 것입니다.",
  whenToUse: [
    "선택 설정이 많고 호출부 대부분이 기본값을 쓸 때. 이 항목의 기록에서 생성자 인자로 만드는 호출부 12곳은 값 72개를 썼고, 그중 원한 값은 27개였습니다. 빌더로 만드는 호출부는 원한 27개만 썼고, 설정을 하나 더해도 깨진 호출부가 없었습니다.",
    "설정 사이의 조합 규칙을 만들기 전에 검사해야 할 때. 빌더는 인증서와 키처럼 함께 있어야 하는 값을 모든 단계가 끝난 Build에서 한 번 검사하고, 규칙에 맞지 않으면 객체를 만들지 않습니다. 이 검사는 다른 생성 방식에도 둘 수 있어서, 이 항목의 lab은 네 방식 모두 만드는 자리에서 같은 규칙을 검사했습니다. Java의 HttpClient도 빌더로 만들고, 한 번 만든 HttpClient는 바꿀 수 없습니다.",
    "같은 생성 절차로 다른 표현을 만들 때. GoF의 예에서 RTF 리더는 같은 읽기 절차를 따르고, 변환기만 바꿔 ASCII 같은 다른 형식의 결과를 만듭니다.",
  ],
  whenNotToUse: [
    "설정이 두세 개뿐이고 모두 필수일 때. 빌더는 설정마다 메서드를 하나씩 더합니다. 이 항목의 기록에서 라이브러리 코드는 생성자 인자 방식의 32줄에서 빌더의 46줄로 늘었습니다.",
    "언어에 객체 리터럴이 있어 옵션 객체로 충분할 때. 이 항목의 TypeScript 기록에서 설정 하나를 더해도 옵션 객체 호출부의 tsc 오류는 0개였습니다. undefined가 기본값을 덮는 함정은 exactOptionalPropertyTypes나 키마다 ??로 기본값을 채우는 코드로 막습니다.",
    "빌더 하나를 여러 스레드가 함께 쓸 때. Java 문서는 HttpClient.Builder가 스레드 안전하지 않아 외부 동기화 없이 여러 스레드에서 쓰면 안 된다고 적습니다. 빌더는 한 곳에서 쓰고, Build로 만든 제품을 공유합니다.",
  ],
  cases: [
    {
      title: "Java: HttpClient.newBuilder",
      scenario:
        "Java의 HttpClient는 newBuilder가 돌려준 빌더로 프로토콜 버전, 리다이렉트 정책, 연결 타임아웃, 프록시, 인증기를 설정하고 build()로 만듭니다. 한 번 만든 HttpClient는 바꿀 수 없고 여러 요청에 씁니다. 빌더의 설정 메서드는 같은 빌더를 돌려주고, connectTimeout은 0 이하의 시간을 받으면 IllegalArgumentException을 던집니다.",
      sourceLabel: "Java SE 21 API: HttpClient.Builder",
      sourceUrl:
        "https://docs.oracle.com/en/java/javase/21/docs/api/java.net.http/java/net/http/HttpClient.Builder.html",
    },
    {
      title: "Protocol Buffers: Java 메시지 빌더",
      scenario:
        "protoc가 만든 Java 메시지 클래스는 모두 불변이고, 메시지를 만들려면 먼저 빌더를 만들어 필드를 설정한 뒤 build()를 부릅니다. 빌더의 설정 메서드는 같은 빌더를 돌려주어 여러 설정을 한 줄로 이어 쓸 수 있습니다.",
      sourceLabel: "Protocol Buffers: Java tutorial, Builders vs. Messages",
      sourceUrl: "https://protobuf.dev/getting-started/javatutorial/",
    },
    {
      title: "gRPC-Go: DialOption과 ServerOption",
      scenario:
        "gRPC-Go는 클라이언트 연결을 NewClient(target string, opts ...DialOption)로, 서버를 NewServer(opt ...ServerOption)로 만듭니다. WithTransportCredentials, WithUserAgent 같은 함수가 옵션 값을 돌려주는 함수형 옵션 모양입니다.",
      sourceLabel: "gRPC-Go package documentation",
      sourceUrl: "https://pkg.go.dev/google.golang.org/grpc",
    },
  ],
  alternatives: [
    {
      name: "추상 팩토리",
      slug: "abstract-factory",
      reason:
        "비교됩니다. GoF는 추상 팩토리가 제품군을 만들고 제품을 바로 돌려주는 데 비해, 빌더는 복잡한 객체를 단계별로 만들고 마지막 단계에서 돌려준다고 구분합니다.",
    },
    {
      name: "컴포지트",
      slug: "composite",
      reason: "함께 씁니다. GoF는 빌더가 만드는 객체가 컴포지트인 경우가 많다고 적습니다.",
    },
  ],
};
