import type { Pattern } from "@/entities/pattern/model/pattern";

export const leasePattern: Pattern = {
  slug: "lease",
  name: "Lease",
  nameKo: "리스",
  aliases: [
    "lease renewal",
    "TTL lock",
    "임차권",
    "keepalive",
    "etcd lease",
    "Kubernetes Lease",
    "node lease",
    "Chubby session lease",
  ],
  kind: "pattern",
  category: "consensus",
  summary: "정해진 시간 동안만 유효한 권한을 주고 갱신하지 않으면 자동으로 만료시킵니다",
  description:
    "정해진 시간(TTL) 동안만 유효한 권한을 주고, 보유자가 갱신하지 않으면 자동으로 거두는 패턴입니다. 보유자가 말없이 사라져도 권한이 영원히 남지 않습니다. 보유자는 TTL보다 짧은 주기로 갱신해 갱신 한두 번이 늦어도 권한을 잃지 않게 합니다. 갱신이 끊기면 서버보다 먼저 스스로 물러나야 하므로, 만료 시각을 요청을 보낸 시각부터 세고 시계 빠르기 차이만큼 여유를 뺍니다. 멈춘 프로세스는 이 검사를 하지 못하므로 쓰기는 펜싱으로 따로 막습니다.",
  tags: ["etcd", "Kubernetes", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/lease/guide").then((m) => m.guide),
  loadStory: () => import("@/entities/pattern/catalog/lease/LeaseStory").then((m) => m.LeaseStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/lease/LeaseThumbnail").then((m) => m.LeaseThumbnail),
  sources: [
    {
      fileName: "leaseHolder.ts",
      role: "TypeScript (holder-side deadline from the send time)",
      language: "typescript",
      load: () => import("@/snippets/lease/leaseHolder.ts?raw"),
    },
    {
      fileName: "lease.go",
      role: "Go (holder-side deadline on the monotonic clock)",
      language: "go",
      load: () => import("@/snippets/lease/lease.go?raw"),
    },
    {
      fileName: "lease.yaml",
      role: "Kubernetes node Lease",
      language: "config",
      load: () => import("@/snippets/lease/lease.yaml?raw"),
    },
  ],
};
