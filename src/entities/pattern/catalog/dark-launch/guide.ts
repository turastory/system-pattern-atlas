import type { PatternGuide } from "@/entities/pattern/model/pattern";

// 사실 주장의 출처: research/claims/dark-launch.tsv
// 수치는 research/verify/dark-launch에서 한 머신의 Docker로 기록한 로컬 실행입니다
// (이 페이지의 Go Shadow를 쓰는 애플리케이션, Go 백엔드 v1/v2, nginx 1.30.7, Envoy 1.36.4).
export const guide: PatternGuide = {
  origin:
    "Martin Fowler는 2020년 글에서 다크 런칭을 새로 만들거나 바꾼 백엔드 동작을 기존 사용자의 요청에서 부르되 사용자는 보지 못하게 하는 것으로 설명합니다. 같은 글은 이 용어의 쓰임이 의미 확산(semantic diffusion)을 겪어, 카나리 배포나 다른 부분 공개 방식을 다크 런치라 부르는 사람도 있다고 적습니다.",
  whenToUse: [
    "새 백엔드가 실제 트래픽의 부하를 견디는지 공개 전에 봐야 할 때. Fowler는 다크 런칭의 목적을 공개 전에 늘어난 부하와 성능 영향을 가늠하는 것으로 설명합니다. 기록한 로컬 실행에서 v2는 실제 요청 150개의 사본을 모두 받았고, 사용자 응답 시간의 중앙값은 24.9ms로, v1만 답하던 컷오버 전 구간의 22.7ms와 2.2ms 차이였습니다.",
    "다시 쓴 코드가 옛 코드와 같은 답을 내는지 확인할 때. GitHub은 Scientist로 옛 merge 구현과 libgit2 구현을 운영에서 함께 돌려 수천만 건의 merge 커밋을 비교했습니다. 기록한 로컬 실행에서 사본 비교는 v2의 가격 오류 5건을 찾았고, 사용자가 받은 틀린 가격은 0건이었습니다.",
    "애플리케이션 코드를 바꾸지 않고 프록시에서 복제하고 싶을 때. nginx의 mirror는 원래 요청마다 백그라운드 하위 요청을 만들고 그 응답을 무시합니다. Envoy와 Istio의 미러링은 응답을 기다리지 않는 fire and forget 방식입니다.",
  ],
  whenNotToUse: [
    "쓰기 요청을 복제해야 할 때. GitHub Scientist의 README는 데이터를 바꾸지 않는 메서드를 감쌀 때만 안전하다고 적습니다. 기록한 로컬 실행에서 nginx가 모든 메서드를 미러링하자 결제 요청 50개가 원장에 행 100개를 남겼습니다.",
    "결과가 사용자의 선택에 달린 기능일 때. Fowler는 기존 상호작용을 개선할 때 다크 런칭이 맞고, 사용자의 선택에 달린 기능에는 카나리 배포를 권합니다. 사용자가 결과를 보지 않으면 그 선택도 일어나지 않습니다.",
    "새 경로가 사용자 요청 안에서 동기로 돌 때. Scientist의 블록은 무작위 순서로 차례로 실행됩니다. 기록한 로컬 실행에서 v1 다음에 v2를 같은 요청 안에서 부르자 응답 중앙값이 146.8ms였고, 비동기 사본은 24.9ms였습니다. nginx 개발자는 같은 연결의 다음 요청이 미러 하위 요청이 모두 끝날 때까지 처리되지 않는 것을 nginx 미러링 구현의 알려진 부작용이라고 밝혔습니다. 기록한 로컬 실행에서 keep-alive 연결 하나로 nginx는 3초에 요청 11개만 답했고, Envoy는 120개를 답했습니다.",
  ],
  cases: [
    {
      title: "GitHub merge 재작성 (2015)",
      scenario:
        "Merge 버튼 뒤의 merge 코드를 libgit2로 다시 쓰며 옛 경로와 새 경로를 운영에서 함께 돌렸습니다. 옛 경로가 control, 새 경로가 candidate였고 사용자는 늘 옛 코드의 결과를 받았습니다. 요청의 1%로 시작해 넓혔고, 100%로 24시간 동안 불일치와 느린 경우가 없었습니다. 이 과정에서 옛 구현의 버그 2개와 새 구현의 성능 문제 3개를 고쳤습니다.",
      sourceLabel: "GitHub Blog: Move Fast and Fix Things",
      sourceUrl: "https://blog.github.com/engineering/engineering-principles/move-fast/",
    },
    {
      title: "GitHub Scientist",
      scenario:
        "옛 동작을 use 블록, 새 동작을 try 블록으로 감싸고 늘 use 블록의 결과를 돌려줍니다. 두 블록은 무작위 순서로 차례로 실행되고, 결과는 기본으로 ==로 비교하며, try 블록의 예외는 잡아서 기록합니다.",
      sourceLabel: "github/scientist README",
      sourceUrl: "https://github.com/github/scientist",
    },
    {
      title: "Diffy",
      scenario:
        "새 코드의 candidate, 마지막으로 정상이던 코드의 primary와 secondary 인스턴스에 같은 요청을 보냅니다. primary와 secondary가 서로 다른 비율과 primary와 candidate가 다른 비율을 견줘, 비슷하면 회귀가 아니라 비결정적 노이즈로 봅니다.",
      sourceLabel: "opendiffy/diffy README",
      sourceUrl: "https://github.com/opendiffy/diffy",
    },
    {
      title: "Istio 트래픽 미러링",
      scenario:
        "모든 트래픽을 v1으로 보내면서 그 사본을 v2로 보냅니다. 미러링한 요청은 fire and forget이라 응답을 버리고, Host/Authority 헤더 뒤에 -shadow가 붙습니다. mirrorPercentage로 일부만 미러링할 수 있습니다.",
      sourceLabel: "Istio docs: Mirroring",
      sourceUrl: "https://istio.io/latest/docs/tasks/traffic-management/mirroring/",
    },
    {
      title: "Envoy request_mirror_policies",
      scenario:
        "라우트의 요청을 다른 클러스터로 미러링합니다. Envoy는 섀도 클러스터의 응답을 기다리지 않고 기본 클러스터의 응답을 돌려줍니다. runtime_fraction으로 비율을 정하지 않으면 모든 요청을 미러링합니다.",
      sourceLabel: "Envoy docs: RouteAction.RequestMirrorPolicy",
      sourceUrl:
        "https://www.envoyproxy.io/docs/envoy/latest/api-v3/config/route/v3/route_components.proto",
    },
  ],
  alternatives: [
    {
      name: "카나리 배포",
      slug: "canary-release",
      reason:
        "새 버전의 결과를 일부 사용자에게 실제로 보여줍니다. 사용자의 선택에 달린 기능도 확인할 수 있지만, 문제가 있으면 그 사용자들이 겪습니다.",
    },
    {
      name: "피처 플래그",
      slug: "feature-flag",
      reason:
        "새 경로를 켜고 끄는 스위치입니다. 다크 런치의 복제를 켜거나 줄이는 데 쓰고, 검증이 끝나면 같은 플래그로 사용자에게 공개합니다.",
    },
  ],
};
