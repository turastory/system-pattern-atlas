import type { Locale } from "@/shared/i18n/locale";

/** Words on the strategy scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "백오프 정책을 switch로 고를 때와 전략 타입으로 고를 때",
    thumbTitle:
      "exponential 정책이 들어오자 switch 쪽은 세 함수가 모두, 전략 쪽은 새 타입 하나와 레지스트리 한 줄만 바뀌는 모습",
    config: "cfg.Policy",
    switchSummary: (switches: number, cases: number) => `switch ${switches}곳, case ${cases}개`,
    added: "exponential 추가",
    newFile: "새 파일",
    diff: (added: number, removed: number) => `+${added} -${removed}`,
    switchChange: (files: number, code: number, tests: number) =>
      `기존 파일 ${files}개 수정 (코드 ${code}, 테스트 ${tests})`,
    strategyChange: (files: number, fresh: number) =>
      `기존 파일 ${files}개 수정, 새 파일 ${fresh}개`,
    lines: (added: number, removed: number) => `+${added} -${removed}줄`,
    context: "retry.Do",
    iface: "Policy",
    registry: "레지스트리",
    lab: "lab: FromConfig",
    grpc: "grpc-go 1.83.2",
    notRegistered: "미등록, 건너뜀",
    picked: "선택",
    accepted: "설정 통과",
    rejected: "설정 거부",
    registrySummary: "이름으로 고르고, 모르는 이름은 시작할 때 실패",
    perCall: "호출 한 번, 중앙값 (10회)",
    allocs: (n: number) => `할당 ${n}`,
    benchSummary: "Apple M4 Pro 한 대의 로컬 측정",
    names: { switch: "switch", interface: "interface", func: "func 값" },
  },
  en: {
    title: "Picking a backoff policy with a switch, and with strategy types",
    thumbTitle:
      "When the exponential policy arrives, all three switch functions change on the left, and one new type plus one registry line on the right",
    config: "cfg.Policy",
    switchSummary: (switches: number, cases: number) => `${switches} switches, ${cases} cases`,
    added: "exponential added",
    newFile: "new file",
    diff: (added: number, removed: number) => `+${added} -${removed}`,
    switchChange: (files: number, code: number, tests: number) =>
      `${files} existing files changed (${code} code, ${tests} test)`,
    strategyChange: (files: number, fresh: number) =>
      `${files} existing file changed, ${fresh} new files`,
    lines: (added: number, removed: number) => `+${added} -${removed} lines`,
    context: "retry.Do",
    iface: "Policy",
    registry: "registry",
    lab: "lab: FromConfig",
    grpc: "grpc-go 1.83.2",
    notRegistered: "not registered, skipped",
    picked: "picked",
    accepted: "config accepted",
    rejected: "config rejected",
    registrySummary: "picked by name; an unknown name fails at startup",
    perCall: "per call, median of 10 runs",
    allocs: (n: number) => `${n} allocs`,
    benchSummary: "local runs on one Apple M4 Pro",
    names: { switch: "switch", interface: "interface", func: "func value" },
  },
} as const satisfies Record<Locale, unknown>;
