import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/test-pyramid.tsv
// 실행 기록: research/verify/test-pyramid (만든 예, Go 1.26.0, actionlint 1.7.7, Apple M4 Pro 한 대;
// evidence/verify/test-pyramid)
export const guide: PatternGuide = {
  origin:
    "Martin Fowler에 따르면 테스트 피라미드는 Mike Cohn이 2009년 책 Succeeding with Agile에서 Test Automation Pyramid라는 이름으로 설명하면서 널리 알려졌습니다. Cohn은 2003~4년 Lisa Crispin과 이야기하며 처음 그렸고, Jason Huggins도 2006년쯤 같은 생각에 따로 이르렀습니다. Google은 unit, integration 대신 한 프로세스(small), 한 머신(medium), 제한 없음(large)이라는 크기로 테스트를 나눕니다.",
  whenToUse: [
    "E2E 테스트가 늘어 스위트가 느리고 흔들릴 때. Fowler는 UI를 거치는 E2E 테스트가 깨지기 쉽고, 작성 비용이 크고, 실행이 오래 걸린다고 씁니다. Ham Vocke는 E2E 테스트가 불안정하기로 악명 높고 그 실패가 자주 거짓 양성이라고 적습니다. 이 항목의 만든 예를 한 머신에서 로컬로 돌린 기록에서 E2E 14개인 cone 스위트는 한 번 실행에 중앙값 13020µs, pyramid는 2280µs가 걸렸습니다. 이 lab의 E2E는 브라우저 없이 같은 프로세스의 HTTP 서버를 부르므로 실제 UI 테스트보다 훨씬 쌉니다.",
    "실패한 테스트가 원인 위치를 가리키지 못할 때. Fowler는 상위 테스트가 드러낸 버그를 고치기 전에 단위 테스트로 재현하라고 하고, Vocke는 하위 테스트가 오류 범위를 좁혀 준다고 설명합니다. 이 항목의 만든 예에서 pricing의 할인 상한을 빼자 cone은 httpapi의 E2E 테스트 3개가 실패했고 pricing 안의 실패는 0개였습니다. pyramid는 pricing의 단위 테스트 2개가 실패했습니다.",
    "단위 테스트만으로 부품 사이 연결을 확인할 수 없을 때. Fowler는 서비스 계층을 거치는 중간 계층 테스트를 권하고, Google Testing Blog는 두 단위의 협력을 작은 통합 테스트로 확인하라고 씁니다. 이 항목의 만든 예에서 단위 테스트 위주의 unit 스위트는 JSON 필드 이름 버그와 저장 순서 버그에 실패한 테스트가 0개였고, pyramid는 각각 2개가 실패했습니다.",
  ],
  whenNotToUse: [
    "상위 테스트가 이미 빠르고 믿을 만하고 고치기 쌀 때. Fowler는 피라미드가 broad-stack 테스트가 비싸고 느리고 깨지기 쉽다는 가정에 기댄다고 쓰고, 그렇지 않다면 하위 테스트가 필요 없다고 적습니다. LMAX는 약 50분에 끝나는 E2E 인수 테스트 1만 개를 품질 관리의 주된 수단으로 씁니다.",
    "단위 테스트가 내부 구조를 그대로 따라갈 때. 이때는 피라미드 모양을 갖춰도 리팩터링마다 테스트가 깨집니다. Vocke는 내부 코드 구조를 단위 테스트에 반영하지 말고 관찰 가능한 동작을 테스트하라고 씁니다. 이 항목의 만든 예에서 도우미 함수마다 테스트를 둔 unit 스위트는 동작을 지키는 리팩터링 뒤 pricing 패키지가 빌드되지 않아 테스트 12개가 돌지 못했습니다.",
    "층 이름과 비율을 규칙처럼 따를 때. Vocke는 원래 피라미드가 지금 보면 지나치게 단순하고 층 이름이 오해를 낳는다고 씁니다. Fowler는 통합 테스트를 더 두자는 주장과의 차이가 단위 테스트의 정의가 달라서 생기는 착시일 가능성이 크다고 봅니다. Google의 80/15/5도 대략적인 지침이고 팀마다 다르다고 적습니다.",
  ],
  cases: [
    {
      title: "Google: 단위 80%, 통합 15%, E2E 5%를 대략의 목표로",
      scenario:
        "Google은 테스트 케이스 수 기준으로 좁은 범위의 단위 테스트 약 80%, 통합 테스트 15%, E2E 테스트 5%를 대략의 목표로 둡니다. 피해야 할 모양으로 E2E가 많고 아래가 적은 아이스크림 콘과, 가운데 통합 테스트가 적은 모래시계를 듭니다.",
      sourceLabel: "Software Engineering at Google, Ch. 11 Testing Overview",
      sourceUrl: "https://abseil.io/resources/swe-book/html/ch11.html",
    },
    {
      title: "Google Testing Blog: 매일 밤 E2E 테스트에 기대던 팀",
      scenario:
        "Mike Wacker는 실제 경험을 모은 합성 사례로, 매일 밤 E2E 테스트에 기대던 팀이 마일스톤을 일주일 늦게 마친 과정을 그립니다. 실패한 E2E 테스트의 원인을 찾기 어려웠고, 수정이 통했는지 다음 날에야 알았습니다. 글은 첫 추정으로 단위 70%, 통합 20%, E2E 10%를 제안합니다.",
      sourceLabel: "Mike Wacker, Just Say No to More End-to-End Tests (2015)",
      sourceUrl: "https://testing.googleblog.com/2015/04/just-say-no-to-more-end-to-end-tests.html",
    },
    {
      title: "LMAX: E2E 인수 테스트 1만 개를 주된 품질 관리로",
      scenario:
        "LMAX의 E2E 인수 테스트 1만 개는 하루 종일 돌고, 서버 배포와 기동을 포함해 약 50분에 끝나며, 모두 통과해야 릴리스합니다. Adrian Sutton은 이 테스트 덕분에 단위 테스트를 많이 고쳐야 하는 구조 변경도 과감히 한다고 씁니다. Fowler의 TestPyramid 글이 이 경험을 함께 읽을 자료로 링크합니다.",
      sourceLabel: "Adrian Sutton, Making End-to-End Tests Work (2015)",
      sourceUrl: "https://www.symphonious.net/2015/04/30/making-end-to-end-tests-work/",
    },
  ],
  alternatives: [
    {
      name: "테스트 대역",
      slug: "test-double",
      reason:
        "함께 씁니다. Vocke는 단위 테스트가 대개 외부 협력자를 테스트 대역으로 바꾼다고 설명하고, 협력자를 모두 바꾸는 solitary와 실제 협력자를 쓰는 sociable 단위 테스트를 구분합니다.",
    },
    {
      name: "계약 테스트",
      slug: "contract-testing",
      reason:
        "함께 씁니다. Vocke는 소비자 주도 계약 테스트가 팀 사이 인터페이스가 언제나 동작하는지 확인하고, 인터페이스를 깨는 변경이 운영에 나가지 않게 막는다고 설명합니다.",
    },
    {
      name: "지속적 전달",
      slug: "continuous-delivery",
      reason:
        "함께 씁니다. Vocke는 빠른 테스트를 배포 파이프라인의 앞 단계에, 범위가 넓어 오래 걸리는 테스트를 뒤 단계에 두라고 하고, 단계는 테스트 종류가 아니라 속도와 범위로 정한다고 씁니다.",
    },
  ],
};
