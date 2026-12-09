import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/fail-fast.tsv
// 실행 기록: research/verify/fail-fast (Go 1.26.0, golangci-lint 2.15.0, Apple M4 Pro 한 대;
// evidence/verify/fail-fast)
export const guide: PatternGuide = {
  origin:
    "Jim Shore가 IEEE Software 2004년 9/10월호의 디자인 칼럼(편집 Martin Fowler)에 쓴 글 Fail Fast가 정리했습니다. 문제가 생기면 즉시, 눈에 띄게 실패하게 만들어 결함을 찾기 쉽게 하는 것이 요지입니다. Shore는 이 기법이 버그 수를 줄이지는 않아도 대부분의 결함을 훨씬 찾기 쉽게 만든다고 씁니다.",
  whenToUse: [
    "잘못되면 서비스 전체가 틀리게 도는 설정을 읽을 때. Shore의 예에서 설정 파일 오타를 기본값으로 덮으면 고객이 쓸 때 원인 모를 느려짐이 되고, 빠르게 실패하면 속성 이름과 파일 경로를 적은 오류로 바로 멈춥니다. 이 항목의 기록에서 스킴이 빠진 웹훅 URL을 그대로 쓴 서비스는 52번째 요청에서 처음 실패했고, 시작할 때 검사한 서비스는 요청을 받기 전에 종료 코드 1로 끝났습니다.",
    "값이 모듈이나 층의 경계를 넘어 저장될 때. Shore는 어서션이 시스템의 이음매에서 빛난다고 보고, 매개변수를 인스턴스 변수에 저장할 때 null이 아닌지 확인합니다. 이 항목의 기록에서 15로 잘못 들어온 할인율은 세 층을 지나 tax에서 panic했고, 그때 스택에는 값을 읽은 config가 없었습니다.",
    "재현하기 어려운 현장 오류를 줄이고 싶을 때. Shore는 현장에서 어서션을 끄지 말라고 합니다. 고객 쪽에서 난 오류는 테스트를 통과해 왔으므로 재현하기 어렵고, 잘 둔 어서션의 설명이 며칠의 수고를 덜어 준다는 이유입니다. 메시지에는 조건을 되풀이하지 말고 키와 설정 파일 같은 맥락을 넣습니다.",
  ],
  whenNotToUse: [
    "없어도 요청을 처리할 수 있는 의존성이 실패했을 때. Shore는 배포한 소프트웨어에서 크래시는 결코 적절하지 않다고 보고, 전역 예외 처리기로 개발자에게 알린 뒤 계속 돌게 합니다. 이 항목의 기록에서 지표 exporter가 180초 동안 닫혔을 때, 이를 필수로 둔 서비스는 이 시뮬레이션에서 600개 요청 중 420개에만 응답했고 선택으로 둔 서비스는 600개 모두에 응답했습니다.",
    "메서드 하나의 정확성을 확인하려 할 때. Shore는 메서드 자체의 문제에 어서션을 쓰지 말라고 합니다. 개별 메서드의 정확성은 테스트, 특히 테스트 주도 개발이 더 나은 방법이라고 봅니다.",
    "모든 대입마다 검사를 넣고 싶어질 때. Shore는 모든 변수 대입 뒤에 null 검사를 넣으면 코드가 쓸모없는 어서션에 묻힌다고 경고합니다. 어떤 결함이 생길 수 있고 어떻게 생기는지 따져 원인 가까운 곳에만 둡니다.",
  ],
  cases: [
    {
      title: "Go regexp와 text/template: 초기화할 때 panic하는 Must 함수",
      scenario:
        "regexp.MustCompile은 Compile과 같지만 식을 파싱하지 못하면 panic합니다. 문서는 컴파일한 정규식을 담는 전역 변수를 안전하게 초기화하는 데 쓴다고 적고, template.Must도 변수 초기화에 쓰도록 만들어졌습니다.",
      sourceLabel: "Go standard library: regexp.MustCompile, text/template.Must",
      sourceUrl: "https://pkg.go.dev/regexp#MustCompile",
    },
    {
      title: "Kubernetes Deployment: 준비되지 않는 새 파드에서 멈추는 롤아웃",
      scenario:
        "새 ReplicaSet의 파드가 준비되지 않으면 롤아웃이 진행하지 못합니다. progressDeadlineSeconds를 넘기면 Progressing 조건에 ProgressDeadlineExceeded가 붙고, kubectl rollout status는 0이 아닌 종료 코드를 돌려줍니다. 문서는 원인으로 레디니스 프로브 실패와 애플리케이션 실행 설정 오류를 듭니다.",
      sourceLabel: "Kubernetes docs: Deployments, Failed Deployment",
      sourceUrl:
        "https://kubernetes.io/docs/concepts/workloads/controllers/deployment/#failed-deployment",
    },
    {
      title: "Node.js: 잡히지 않은 예외에서 종료 코드 1로 끝나기",
      scenario:
        "Node.js는 기본으로 잡히지 않은 예외의 스택 트레이스를 stderr에 쓰고 종료 코드 1로 끝납니다. 문서는 uncaughtException 뒤에 정상 동작을 이어 가는 것은 안전하지 않다고 적고, process.exit 대신 process.exitCode를 정해 남은 출력이 나가게 하라고 권합니다.",
      sourceLabel: "Node.js docs: Process, 'uncaughtException' and process.exit()",
      sourceUrl: "https://nodejs.org/api/process.html#event-uncaughtexception",
    },
  ],
  alternatives: [
    {
      name: "대체 응답",
      slug: "fallback",
      reason:
        "실패를 미리 정한 응답으로 바꿔 가용성을 지킵니다. 지표처럼 없어도 되는 의존성에는 맞고, 설정 오류나 깨진 전제를 기본값으로 덮으면 Shore가 말한 느린 실패가 됩니다.",
    },
    {
      name: "견고성 원칙",
      slug: "postels-law",
      reason:
        "받을 때 너그럽게 처리하라는 반대 방향의 원칙입니다. RFC 9413은 이 원칙의 어떤 해석은 시간이 지나며 상호 운용성을 해칠 수 있다고 보고, 명세에 없는 조건에 오류 복구 대신 치명적 오류를 내면 결함이 주목받는다고 씁니다.",
    },
    {
      name: "서킷 브레이커",
      slug: "circuit-breaker",
      reason:
        "실패가 이어지는 원격 대상의 호출을 바로 실패시킵니다. 원인을 드러내는 이 항목과 달리, 성공할 가능성이 낮은 호출을 기다리지 않게 하는 것이 목적입니다.",
    },
  ],
};
