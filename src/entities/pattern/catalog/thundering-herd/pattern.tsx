import type { Pattern } from "@/entities/pattern/model/pattern";

export const thunderingHerdPattern: Pattern = {
  slug: "thundering-herd",
  name: "Thundering Herd",
  nameKo: "썬더링 허드",
  aliases: [
    "herd effect",
    "썬더링 허드 문제",
    "reconnect storm",
    "재연결 폭주",
    "RandomizedDelaySec",
    "EPOLLEXCLUSIVE",
    "accept_mutex",
  ],
  kind: "failure",
  category: "overload",
  summary: "기다리던 많은 클라이언트가 한 사건에 동시에 깨어나 같은 자원에 몰립니다",
  description:
    "많은 클라이언트나 프로세스가 같은 계기를 기다립니다. 정각의 타이머, 장애 뒤의 재연결, 소켓에 들어온 연결 하나가 그 계기입니다. 계기가 오면 모두 같은 순간에 깨어나 같은 자원으로 갑니다. 요청 수는 평소와 같아도 한순간에 몰려 거절과 지연이 생기고, 깨어난 대부분은 헛일을 합니다.",
  tags: ["systemd", "Linux epoll", "nginx", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/thundering-herd/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/thundering-herd/ThunderingHerdDemo").then(
      (m) => m.ThunderingHerdDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/thundering-herd/ThunderingHerdStory").then(
      (m) => m.ThunderingHerdStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/thundering-herd/ThunderingHerdThumbnail").then(
      (m) => m.ThunderingHerdThumbnail,
    ),
  sources: [
    {
      fileName: "timer.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/thundering-herd/timer.ts?raw"),
    },
    {
      fileName: "timer.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/thundering-herd/timer.go?raw"),
    },
    {
      fileName: "report-upload.timer",
      role: "systemd timer",
      language: "config",
      load: () => import("@/snippets/thundering-herd/report-upload.timer?raw"),
    },
  ],
};
