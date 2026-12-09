import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/flaky-test.tsv
// 실행 기록: research/verify/flaky-test (만든 예, vitest 5.1.2, Go 1.26.0, Apple M4 Pro 한 대;
// evidence/verify/flaky-test)
export const guide: PatternGuide = {
  origin:
    "Google Testing Blog의 2016년 글은 같은 코드에서 통과와 실패를 모두 보이는 테스트 결과를 flaky라고 정의합니다. Luo 등(FSE 2014)은 51개 오픈 소스 프로젝트에서 flaky 테스트를 고친 것으로 보이는 커밋 201개를 분석한 첫 대규모 연구로, 원인 상위 셋을 비동기 대기(Async Wait), 동시성, 테스트 순서 의존으로 분류했습니다.",
  whenToUse: [
    "같은 커밋을 다시 돌리면 통과할 때. Google은 전체 테스트 실행의 약 1.5%가 flaky 결과를 내고, 테스트의 약 16%가 어느 정도 불안정하다고 보고합니다. 이 항목의 만든 예에서 코드를 바꾸지 않고 vitest를 200번 돌리자 200번 중 84번은 어떤 테스트가 실패했습니다.",
    "순서를 섞거나 반복하면 실패할 때. 테스트 사이에 공유 상태가 남는 순서 의존입니다. Luo 등이 분석한 이런 테스트의 74%는 공유 상태를 정리해 고친 것이었습니다. 이 항목의 기록에서 모듈 수준 레지스트리를 쓰는 테스트는 기본 순서로 200번 모두 통과했고, --sequence.shuffle로 200번 중 104번 실패했습니다.",
    "sleep으로 비동기 작업을 기다릴 때. Luo 등의 분류에서 비동기 대기가 45%로 가장 많았고, 그 34%가 시간 지연 호출로 순서를 맞췄습니다. 이 항목의 기록에서 25ms에서 52.5ms 걸리는 작업을 50ms 기다린 테스트가 200번 중 11번 실패했습니다.",
    "고정 포트나 외부 네트워크를 쓸 때. Luo 등은 네트워크 원인을 원격 연결 실패(60%)와 로컬 소켓 관리 문제(40%)로 나눕니다. 이 항목의 기록에서 같은 포트 4318을 여는 두 테스트 파일이 병렬로 돌아 200번 중 33번과 34번 EADDRINUSE로 실패했습니다.",
  ],
  whenNotToUse: [
    "흔들리는 실패가 코드의 버그를 가리킬 때. Luo 등의 표본에서 flaky 테스트 수정의 24%가 테스트 대상 코드를 고쳤고, 그중 94%가 버그 수정이었습니다. 이 항목의 기록에서 무작위 id 테스트(200번 중 5번)와 replica 고르기 테스트(200번 중 10번)의 실패는 둘 다 코드 버그였습니다.",
    "재시도 설정으로 문제를 끝내려 할 때. Google은 세 번 연속 실패할 때만 실패로 보고하는 표시가 오탐을 줄이지만 개발자가 자기 테스트의 불안정성을 무시하게 만든다고 씁니다. 이 항목의 기록에서 retry: 2를 둔 테스트는 21번에 1번꼴로 undefined를 돌려주는 버그가 있어도 200번 모두 통과했습니다.",
  ],
  cases: [
    {
      title: "Google: 통과에서 실패로 바뀐 전환의 84%가 flaky",
      scenario:
        "Google은 CI에서 통과에서 실패로 바뀐 전환의 약 84%에 불안정한 테스트가 끼어 있다고 보고합니다. 테스트 1,000개짜리 프로젝트라면 약 15개가 실패해 조사가 필요하고, 오탐이 많아 실제 실패를 무시하는 일이 흔하다고 씁니다. 재실행, 세 번 연속 실패할 때만 보고하는 표시, 불안정성이 높은 테스트의 자동 격리를 쓰지만, 격리는 실제 경쟁 조건을 가릴 수 있다고 적습니다.",
      sourceLabel: "Google Testing Blog, Flaky Tests at Google and How We Mitigate Them (2016)",
      sourceUrl: "https://testing.googleblog.com/2016/05/flaky-tests-at-google-and-how-we.html",
    },
    {
      title: "GitHub: 불안정한 빌드를 18배 줄이기",
      scenario:
        "GitHub 모놀리스에서는 커밋 11개 중 1개가 불안정한 테스트 때문에 빨간 빌드를 겪었습니다. 실패한 테스트를 같은 코드로 다시 돌려 불안정성을 자동으로 감지하고, 그 실패는 테스트 작성자만 신경 쓰도록 가두고, 영향이 큰 테스트는 최근에 바꾼 사람에게 이슈로 배정했습니다. 불안정한 빌드 비율은 약 9%에서 0.5% 미만으로 줄었습니다.",
      sourceLabel: "GitHub Blog, Reducing flaky builds by 18x (2020)",
      sourceUrl:
        "https://blog.github.com/engineering/engineering-principles/reducing-flaky-builds-by-18x/",
    },
  ],
  alternatives: [
    {
      name: "싱글턴",
      slug: "singleton",
      reason:
        "원인이 됩니다. 전역 상태가 테스트 사이에 남아 실행 순서에 따라 결과가 달라집니다. 이 항목의 lab에서 모듈 수준 레지스트리가 그 예였습니다.",
    },
    {
      name: "테스트 대역",
      slug: "test-double",
      reason: "막아 줍니다. 네트워크와 시간 같은 비결정적 의존을 대역으로 바꿔 결과를 고정합니다.",
    },
    {
      name: "테스트 피라미드",
      slug: "test-pyramid",
      reason:
        "막아 줍니다. Google의 2017년 분석에서 테스트가 클수록 불안정할 가능성이 높았고, 피라미드는 큰 E2E 테스트의 비중을 줄입니다.",
    },
  ],
};
