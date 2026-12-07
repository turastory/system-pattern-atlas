import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/template-method.tsv
// 실행 기록: research/verify/template-method (Node 24, Go 1.26, TypeScript 6.0.3;
// evidence/verify/template-method)
export const guide: PatternGuide = {
  origin:
    "GoF의 Design Patterns가 행동 패턴으로 정리했습니다. 의도는 한 연산 안에 알고리즘의 골격을 정의하고 일부 단계를 하위 클래스로 미루는 것입니다. GoF는 이 패턴이 거의 모든 추상 클래스에서 찾을 수 있을 만큼 기본적이라고 적습니다.",
  whenToUse: [
    "여러 작업이 같은 순서로 돌고 일부 단계만 다를 때. GoF는 변하지 않는 부분을 한 번만 구현하고 하위 클래스들의 공통 동작을 한 곳에 모아 코드 중복을 피할 때 쓰라고 합니다. 이 항목의 기록에서 가져오기 작업 3개를 복사한 구현은 57줄 중 30줄이 같은 줄의 반복이었습니다.",
    "공통 흐름의 버그를 한 곳에서 고쳐야 할 때. 골격이 하나면 수정도 한 곳입니다. 이 항목의 기록에서 parse가 실패할 때 source를 닫는 수정은 복사한 구조에서 파일 3개 15줄, 골격 구조에서 importJob.ts 하나 5줄이었습니다.",
    "확장할 수 있는 지점을 정해 두고 싶을 때. GoF는 템플릿 메서드가 정해진 지점에서 훅을 불러 그 지점에서만 확장을 허용할 수 있다고 설명합니다. 하위 클래스가 부모 연산을 재정의하며 부모 호출을 잊기 쉬운 경우에도 부모가 훅을 부르게 바꾸라고 권합니다.",
  ],
  whenNotToUse: [
    "단계가 아니라 알고리즘 전체가 바뀔 때. GoF는 템플릿 메서드는 상속으로 알고리즘의 일부를, 전략은 위임으로 알고리즘 전체를 바꾼다고 구분합니다.",
    "하위 클래스가 단계가 아닌 메서드까지 재정의할 때. GoF는 상속이 하위 클래스를 부모 구현의 세부에 노출해 부모 구현이 바뀌면 하위 클래스도 바뀌어야 한다고 설명합니다. 이 항목의 기록에서 save와 saveAll을 재정의한 하위 클래스는 기반 클래스가 run()을 바꾸자 하위 클래스를 고치지 않았는데도 감사 기록이 3건에서 6건이 됐습니다.",
    "Go에서 기반 struct를 임베딩해 흉내 낼 때. Effective Go는 임베딩한 메서드가 호출될 때 수신자는 안쪽 타입이라고 설명합니다. 이 항목의 기록에서 Parse를 다시 정의한 TSVJob의 Run은 바깥 Parse를 0번 불렀습니다. 단계를 함수 필드나 인터페이스로 넘깁니다.",
    "하위에서 채워야 할 단계가 많아질 때. GoF는 템플릿 메서드를 설계할 때 재정의해야 하는 기본 연산의 수를 줄이는 것을 중요한 목표로 꼽습니다.",
  ],
  cases: [
    {
      title: "Go sort: sort.Interface를 채우면 sort.Sort가 정렬",
      scenario:
        "sort 패키지는 Len, Less, Swap을 가진 sort.Interface를 구현한 값을 정렬합니다. 정렬 알고리즘은 패키지에 고정돼 있고 호출자는 길이, 비교, 교환만 채웁니다. 문서는 많은 경우 더 새로운 slices.SortFunc가 쓰기 편하고 빠르다고 적습니다.",
      sourceLabel: "Go Packages: sort",
      sourceUrl: "https://pkg.go.dev/sort",
    },
    {
      title: "Java AbstractList: get과 size만 채우는 목록",
      scenario:
        "수정할 수 없는 목록은 AbstractList를 상속해 get(int)와 size()만 구현하면 됩니다. 수정 가능한 목록은 set(int, E)를, 크기가 바뀌는 목록은 add(int, E)와 remove(int)도 재정의하고, 재정의하지 않은 set은 UnsupportedOperationException을 던집니다. 추상이 아닌 메서드의 문서는 그 구현을 자세히 설명합니다.",
      sourceLabel: "Java SE 21 API: AbstractList",
      sourceUrl:
        "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/AbstractList.html",
    },
    {
      title: "Spring JdbcTemplate: 흐름은 템플릿이, SQL과 결과 추출은 앱이",
      scenario:
        "JdbcTemplate은 자원 생성과 해제를 맡고 문장 생성과 실행 같은 JDBC 흐름을 수행합니다. 애플리케이션 코드는 SQL을 주고 결과를 추출하며, PreparedStatementCreator나 RowCallbackHandler 같은 콜백 인터페이스만 구현합니다. 단계를 하위 클래스가 아니라 콜백 객체로 넘기는 형태입니다.",
      sourceLabel: "Spring Framework: Using the JDBC Core Classes",
      sourceUrl: "https://docs.spring.io/spring-framework/reference/data-access/jdbc/core.html",
    },
    {
      title: "Python unittest: setUp과 tearDown 훅",
      scenario:
        "TestCase는 테스트 메서드 바로 전에 setUp을, 테스트 메서드가 불리고 결과가 기록된 직후 tearDown을 부릅니다. 둘 다 기본 구현은 아무것도 하지 않아 필요한 테스트 클래스만 재정의합니다. tearDown은 테스트가 예외를 던져도 불리지만 setUp이 성공했을 때만 불립니다.",
      sourceLabel: "Python docs: unittest",
      sourceUrl: "https://docs.python.org/3/library/unittest.html",
    },
  ],
  alternatives: [
    {
      name: "전략",
      slug: "strategy",
      reason:
        "상속 대신 위임으로 알고리즘을 바꿉니다. GoF는 템플릿 메서드는 알고리즘의 일부를, 전략은 알고리즘 전체를 바꾼다고 구분합니다.",
    },
    {
      name: "팩토리 메서드",
      slug: "factory-method",
      reason:
        "함께 씁니다. 템플릿 메서드의 한 단계로 팩토리 메서드를 두어 만들 객체만 하위에서 정합니다. GoF는 팩토리 메서드를 템플릿 메서드가 자주 부른다고 적습니다.",
    },
  ],
};
