import type { Pattern } from "@/entities/pattern/model/pattern";

export const serviceMeshPattern: Pattern = {
  slug: "service-mesh",
  name: "Service Mesh",
  nameKo: "서비스 메시",
  aliases: [
    "sidecar",
    "sidecar proxy",
    "Envoy",
    "Istio",
    "Linkerd",
    "mTLS",
    "data plane",
    "control plane",
    "ambient mode",
    "사이드카",
    "사이드카 프록시",
    "데이터 플레인",
    "컨트롤 플레인",
  ],
  kind: "concept",
  category: "load-balancing",
  summary: "서비스 사이 통신을 사이드카 프록시가 맡아 재시도와 암호화를 처리합니다",
  description:
    "서비스마다 붙은 사이드카 프록시가 서비스 사이 요청을 대신 주고받아, 재시도, 타임아웃, 상호 TLS, 요청 단위 지표를 앱 코드 밖에서 처리합니다. 컨트롤 플레인이 사이드카들에 설정과 인증서를 나눠 줍니다. 앱을 고치지 않고 정책을 바꿀 수 있지만, 앱도 재시도하면 시도 수가 곱해지고, 모든 호출이 프록시 두 개를 더 지나며 사이드카마다 메모리를 씁니다. 컨트롤 플레인 없이 Envoy 1.36.4 사이드카로 기록한 로컬 실행을 함께 보여 줍니다.",
  tags: ["Envoy", "Istio", "Linkerd", "mTLS", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/service-mesh/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/service-mesh/ServiceMeshStory").then(
      (m) => m.ServiceMeshStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/service-mesh/ServiceMeshThumbnail").then(
      (m) => m.ServiceMeshThumbnail,
    ),
  sources: [
    {
      fileName: "meshRetry.ts",
      role: "TypeScript (retry policy layers and the attempts they multiply)",
      language: "typescript",
      load: () => import("@/snippets/service-mesh/meshRetry.ts?raw"),
    },
    {
      fileName: "sidecar.go",
      role: "Go (a tiny outbound sidecar with timeouts and retries)",
      language: "go",
      load: () => import("@/snippets/service-mesh/sidecar.go?raw"),
    },
    {
      fileName: "sidecar.yaml",
      role: "Envoy sidecar: outbound retries and timeout, inbound mTLS",
      language: "config",
      load: () => import("@/snippets/service-mesh/sidecar.yaml?raw"),
    },
  ],
};
