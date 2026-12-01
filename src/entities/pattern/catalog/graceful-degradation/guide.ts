import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/graceful-degradation.tsv
export const guide: PatternGuide = {
  whenToUse: [
    "한 응답을 여러 의존성의 결과로 만듭니다. AWS Well-Architected는 추천 서비스를 잃은 상품 페이지도 상품, 가격, 구매 버튼은 보여 줘야 한다고 예를 듭니다. 부분 결과가 쓸모 있으면 오류 페이지 대신 가장 중요한 데이터를 돌려주라고 합니다. 이 시뮬레이션에서 모든 부분을 필수로 두고 타임아웃 2초 하나만 주면, recommendations가 느린 동안 모든 페이지가 2초를 기다린 뒤 실패합니다.",
    "핵심 기능과 부가 기능을 나눌 수 있습니다. Shopify는 세션 저장소를 쓰는 곳이 로그인뿐이라, 세션 저장소를 쓸 수 없어도 고객이 비회원으로 구매할 수 있어야 한다고 봤습니다. 다른 동작은 컴포넌트 사이의 바람직하지 않은 결합이라고 했습니다.",
    "용량이 갑자기 모자랄 수 있습니다. 부가 기능을 끄거나 결과 품질을 낮추면 요청마다 하는 일이 줄어듭니다. Google SRE 책은 과부하 때 메모리 캐시에 있는 일부 데이터만 검색하거나, 덜 정확하지만 빠른 랭킹 알고리즘을 쓰는 예를 듭니다. 요청 자체를 거절하는 방법은 부하 차단(load-shedding)이 다룹니다.",
  ],
  whenNotToUse: [
    "일부만 처리된 결과가 틀린 결과가 됩니다. AWS Well-Architected는 결제 시스템이 대개 가용성보다 일관성을 택한다고 합니다. 트랜잭션이 일부만 실패해 시스템이 일관되지 않은 상태로 남는 것을 흔한 안티패턴으로 꼽습니다. 여러 시스템에 걸친 트랜잭션은 사가 패턴으로 완료된 작업을 되돌려 일관성을 지키라고 합니다.",
    "대체 경로를 평소에 돌려 볼 수 없습니다. Amazon Builders' Library는 대체 로직이 테스트하기 어렵고, 운영에서 거의 실행되지 않게 만들기 쉽다고 합니다. Amazon은 대체 전략을 거의 쓰지 않고, 주 경로를 더 견고하게 만드는 데 투자한다고 밝힙니다.",
    "대체 경로가 다른 시스템에 더 큰 부하를 줍니다. Amazon.com 웹 서버는 캐시가 실패하면 공급망 DB를 직접 조회했습니다. 캐시가 한꺼번에 실패하자 모든 웹 서버가 DB로 몰려 DB가 멈췄습니다. 일부 페이지 장애가 사이트 전체 장애가 됐고, 같은 DB를 쓰는 전 세계 풀필먼트 센터도 멈췄습니다.",
  ],
  tradeoffs: [
    "무엇을 줄일지는 사업과 함께 정합니다. AWS Well-Architected는 핵심과 비핵심 기능을 나누는 일을 사업과 기술이 함께 내리는 결정이라고 합니다. 각 기술 컴포넌트를 사업 기능에 연결하고 핵심과 비핵심으로 나누라고 권합니다. Meta는 핵심 기능은 그대로 두고, 비핵심 기능마다 절약되는 자원과 사용자 영향을 A/B 테스트로 재서 끌 기능을 고릅니다.",
    "부가 기능에는 짧은 타임아웃을 따로 줍니다. 그러지 않으면 가장 느린 부가 기능이 응답 시간을 정합니다. 이 시뮬레이션에서 recommendations에 proxy_read_timeout 300ms를 주면 느려진 동안에도 페이지가 300ms 안에 답합니다. nginx의 proxy_read_timeout은 응답 전체가 아니라 연속된 두 읽기 사이의 시간에 걸립니다. 타임아웃을 정하는 법은 타임아웃(timeout)과 데드라인 전파(deadline-propagation)에서 다룹니다.",
    "대체 응답은 오래된 값, 고정값, 빈 값 중에서 고릅니다. Hystrix 문서는 빈 응답이나 기능 제거(fail silent), 코드에 넣은 기본값(static), 원격 캐시의 오래된 값 같은 방식을 나눕니다. 원격 캐시도 실패할 수 있으므로 별도 명령으로 감싸고 다른 스레드 풀에서 돌리라고 합니다. nginx는 proxy_cache_use_stale에 error, timeout을 주면 오류와 타임아웃 때 오래된 캐시를 돌려줍니다. AWS는 캐시 갱신에 실패했다고 로컬 상태를 비워, 계속 내줄 수 있던 데이터까지 잃는 것을 흔한 안티패턴으로 꼽습니다.",
    "킬 스위치는 호출 자체를 멈춥니다. Pete Hodgson은 부하가 클 때 운영자가 비핵심 기능을 끄는 장기 Ops 토글을 킬 스위치라 부르고, 홈 화면 추천 패널을 예로 듭니다. 수동으로 다루는 서킷 브레이커로 볼 수 있다고도 합니다. 이 시뮬레이션에서 킬 스위치를 켜면 recommendations 호출이 0이 되고 페이지가 타임아웃을 기다리지 않습니다. Google SRE 책은 설정을 Chubby 같은 일관된 저장소에 두면 빨리 퍼지지만, 모든 서버가 함께 실패할 위험도 생긴다고 합니다.",
    "축소 모드는 자주 돌려 봐야 동작합니다. Google SRE 책은 쓰지 않는 코드 경로는 대개 동작하지 않는다고 합니다. 일부 서버를 과부하 가까이에서 정기적으로 돌리고, 축소 모드에 들어간 서버가 많으면 알리라고 합니다. 사람 없이 축소 모드에서 빠져나오는지도 확인하라고 합니다. Amazon은 대체 경로가 꼭 필요하면 운영에서 가능한 한 자주 실행한다고 합니다.",
  ],
  cases: [
    {
      title: "Meta Defcon: 기능 노브와 4단계 레벨",
      scenario:
        "과부하 때 덜 중요한 기능을 노브로 단계적으로 끕니다. 예시 노브 Feed/DisableCommentsRanking을 켜면 댓글을 모델 대신 시간순으로 정렬합니다. 레벨 3은 새해 전야 같은 급증용으로 제품 수요의 5%, 레벨 2는 리전 장애용으로 10%, 레벨 1은 전 세계 장애용으로 20% 절감을 목표로 합니다. 사용자 0.01~2%에 대한 소규모 A/B 테스트를 자주 돌리고, 분기마다 전체 사용자 대상 테스트를 합니다.",
      sourceLabel: "OSDI 2023: Defcon: Preventing Overload with Graceful Feature Degradation",
      sourceUrl: "https://www.usenix.org/conference/osdi23/presentation/meza",
    },
    {
      title: "Amazon.com 검색: 비상 레버",
      scenario:
        "비상 레버를 당기면 비핵심 서비스를 모두 끕니다. 아낀 자원으로 핵심 서비스를 지킵니다. 검색 결과에는 제목, 이미지, 가격 같은 핵심 정보만 남습니다. 결과를 하나도 못 주는 것보다 낫다고 봅니다. 합성 부하를 건 뒤 레버를 당기는 카오스 실험으로 오류와 지연이 허용 범위에 머무는지 확인합니다.",
      sourceLabel:
        "AWS Builder Center: Any Day Can Be Prime Day: How Amazon.com Search Uses Chaos Engineering to Handle Over 84K Requests Per Second",
      sourceUrl: "https://builder.aws.com/content/2dvVG1dk8rSnrDHekhjk09CjXVP",
    },
    {
      title: "Shopify: 회복력 매트릭스와 Toxiproxy",
      scenario:
        "외부 서비스 장애가 각 영역에 주는 영향을 표로 정리합니다. 외부 서비스가 일부 저하될 때와 완전히 멈출 때의 표를 따로 만듭니다. 행은 외부 서비스, 열은 애플리케이션 영역입니다. 데이터 저장소를 데코레이터로 감싸 대체 동작을 넣고, 네트워크 장애를 흉내 내는 TCP 프록시 Toxiproxy로 회복력 통합 테스트를 씁니다.",
      sourceLabel: "Shopify Engineering: Building and Testing Resilient Ruby on Rails Applications",
      sourceUrl:
        "https://shopify.engineering/building-and-testing-resilient-ruby-on-rails-applications",
    },
  ],
  alternatives: [
    {
      name: "서킷 브레이커",
      slug: "circuit-breaker",
      reason:
        "실패가 이어지는 의존성을 자동으로 끊고 싶을 때. 브레이커가 열린 동안 그 의존성에 묶인 기능만 대체 응답으로 바꿉니다. 함께 씁니다.",
    },
    {
      name: "대체 응답",
      reason:
        "호출 하나의 실패만 다룰 때. 대체 응답은 호출 단위의 처리이고, 기능 축소는 서비스가 어떤 기능을 줄여 운영할지 정한 상태입니다.",
    },
    {
      name: "피처 플래그",
      reason:
        "사람이 기능을 직접 끄고 켜야 할 때. 킬 스위치로 무거운 부가 기능을 꺼서 핵심 기능만 남깁니다.",
    },
    {
      name: "부하 차단",
      slug: "load-shedding",
      reason:
        "기능이 아니라 요청 수를 줄여야 할 때. 덜 중요한 요청부터 버려 핵심 기능의 용량을 지킵니다.",
    },
  ],
};
