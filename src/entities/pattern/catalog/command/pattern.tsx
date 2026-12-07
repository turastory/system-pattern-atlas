import type { Pattern } from "@/entities/pattern/model/pattern";

export const commandPattern: Pattern = {
  slug: "command",
  name: "Command",
  nameKo: "커맨드",
  aliases: [
    "Command pattern",
    "Action",
    "Transaction",
    "undo",
    "command object",
    "커맨드 패턴",
    "명령 패턴",
    "되돌리기",
  ],
  kind: "pattern",
  category: "gof-behavioral",
  summary: "요청을 객체로 만들어 큐에 넣거나 되돌립니다",
  description:
    "GoF 행위 패턴입니다. 요청을 인자와, 필요하면 되돌릴 상태까지 담은 객체로 만듭니다. 툴바, 명령줄, 작업 실행기 같은 인보커는 커맨드를 실행만 하므로, 새 동작은 모든 인보커의 변경이 아니라 커맨드 타입 하나가 됩니다. 실행한 커맨드를 기록에 두면 되돌리기와 다시 하기가 되고, 메시지로 쓴 커맨드는 큐에 넣어 다른 프로세스에서 실행할 수 있으며 다시 전달될 때를 위해 멱등 키가 필요합니다. 작은 Go lab에서 새 동작이 바꾼 파일을 커맨드 없이, 그리고 커맨드로 세고, 커맨드 979개를 되돌리고, 값을 역산해 되돌릴 때의 오차와 큐에 넣은 커맨드가 다시 전달될 때를 잰 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["GoF", "Go", "TypeScript", "JSON Schema"],
  loadGuide: () => import("@/entities/pattern/catalog/command/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/command/CommandStory").then((m) => m.CommandStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/command/CommandThumbnail").then((m) => m.CommandThumbnail),
  sources: [
    {
      fileName: "catalogCommands.ts",
      role: "TypeScript (catalog commands that store their undo state, a History with undo and redo, JSON encode and decode, and a worker that skips a redelivered message id)",
      language: "typescript",
      load: () => import("@/snippets/command/catalogCommands.ts?raw"),
    },
    {
      fileName: "command.go",
      role: "Go (the Command interface, a History, a message registry and a worker with an idempotency key and a retry limit; the test checks undo, redo, redelivery and a function field that json.Marshal rejects)",
      language: "go",
      load: () => import("@/snippets/command/command.go?raw"),
    },
    {
      fileName: "command-message.schema.json",
      role: "JSON Schema (draft 2020-12) for a queued command: type, id and per-type arguments; verified by check-jsonschema 0.33.0 on the lab's messages",
      language: "config",
      load: () => import("@/snippets/command/command-message.schema.json?raw"),
    },
  ],
};
