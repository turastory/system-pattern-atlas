import type { Locale } from "@/shared/i18n/locale";

/** Words on the command scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "툴바, 명령줄, 작업 실행기가 카탈로그를 직접 부를 때와 커맨드 객체를 실행할 때",
    thumbTitle:
      "할인 동작을 더하자 직접 부르는 쪽은 호출하는 쪽 3곳이, 커맨드를 쓰는 쪽은 커맨드 하나만 늘어나는 모습",
    invokers: "호출하는 쪽",
    catalog: "catalog",
    commands: "commands",
    counts: (calls: number, cases: number) => `호출 ${calls}, case ${cases}`,
    directSummary: (calls: number, cases: number) =>
      `catalog 호출 ${calls}곳, action case ${cases}개`,
    newAction: "ApplyDiscount 추가",
    test: "테스트",
    diff: (added: number, removed: number) => `+${added} -${removed}`,
    changeSummary: (files: number, added: number, removed: number) =>
      `호출하는 쪽 파일 ${files}개, +${added} -${removed}줄`,
    commandSummary: (invokers: number, files: number, added: number, removed: number) =>
      `호출하는 쪽 ${invokers}개, commands 파일 ${files}개, +${added} -${removed}`,
    registry: "registry.go",
    history: "History",
    executed: "실행",
    undone: "Undo",
    undoSummary: (undone: number) => `기록 ${undone}개를 모두 되돌려 시작 상태`,
    drift: (cycles: number, stored: number, inverse: number) =>
      `할인 ${cycles}번 되돌림: 저장 ${stored}, 역산 ${inverse}`,
    queue: "job queue",
    worker: "worker",
    ackLost: "ack 유실",
    noKey: "키 없음",
    withKey: "멱등 키",
    stock: (n: number) => `재고 ${n}`,
    retrySummary: (deliveries: number, without: number, withKey: number) =>
      `전달 ${deliveries}번: 키 없음 +${without}, 키 +${withKey}`,
    deadLetter: (attempts: number) => `없는 sku: ${attempts}번 시도 후 DLQ`,
  },
  en: {
    title: "A toolbar, a CLI and a job runner calling the catalog, and running command objects",
    thumbTitle:
      "Adding a discount changes three invokers on the direct side and adds one command on the other",
    invokers: "invokers",
    catalog: "catalog",
    commands: "commands",
    counts: (calls: number, cases: number) => `${calls} calls, ${cases} cases`,
    directSummary: (calls: number, cases: number) =>
      `${calls} catalog calls, ${cases} action cases`,
    newAction: "ApplyDiscount added",
    test: "test",
    diff: (added: number, removed: number) => `+${added} -${removed}`,
    changeSummary: (files: number, added: number, removed: number) =>
      `${files} invoker files, +${added} -${removed} lines`,
    commandSummary: (invokers: number, files: number, added: number, removed: number) =>
      `${invokers} invoker files, ${files} command files, +${added} -${removed}`,
    registry: "registry.go",
    history: "History",
    executed: "run",
    undone: "undo",
    undoSummary: (undone: number) => `${undone} commands undone, start restored`,
    drift: (cycles: number, stored: number, inverse: number) =>
      `${cycles} discount undos: stored ${stored}, inverse ${inverse}`,
    queue: "job queue",
    worker: "worker",
    ackLost: "ack lost",
    noKey: "no key",
    withKey: "idempotency key",
    stock: (n: number) => `stock ${n}`,
    retrySummary: (deliveries: number, without: number, withKey: number) =>
      `${deliveries} deliveries: no key +${without}, key +${withKey}`,
    deadLetter: (attempts: number) => `unknown sku: DLQ after ${attempts} tries`,
  },
} as const satisfies Record<Locale, unknown>;
