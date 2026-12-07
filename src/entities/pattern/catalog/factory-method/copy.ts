import type { Locale } from "@/shared/i18n/locale";

/** Words on the factory-method scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "서비스 파일 다섯 개가 메일 객체를 직접 만들 때와 팩토리 메서드에 맡길 때",
    thumbTitle:
      "필수 필드를 더하자 직접 만드는 쪽은 서비스 파일 5개가, 팩토리 메서드를 둔 쪽은 팩토리만 바뀌는 모식도",
    product: "smtp.Mailer",
    services: "services",
    factory: "mail.New",
    factoryFile: "mail.go",
    sites: (sites: number, files: number) => `smtp.Mailer를 만드는 곳 ${sites}곳, 파일 ${files}개`,
    addTimeout: "Timeout 필드 추가",
    allUpdated: "모두 고친 경우",
    oneMissed: "invoice.go를 빠뜨린 경우",
    zeroTimeout: "Timeout 0",
    diff: (added: number, removed: number) => `+${added} -${removed}`,
    summary: (code: number, services: number) => `바뀐 코드 파일 ${code}개, 서비스 ${services}개`,
    missedSummary: (test: string) => `go build 통과, ${test} 실패`,
    addProduct: "sendapi.Mailer 추가",
    direct: "직접 생성",
    viaFactory: "팩토리 메서드",
    productSummary: (direct: number, factory: number) =>
      `바뀐 서비스 파일: 직접 ${direct}개 / 팩토리 ${factory}개`,
    listener: "TCP 리스너",
    fake: "가짜 Mailer",
    testSummary: (direct: number, directAll: number, factory: number, factoryAll: number) =>
      `리스너가 필요한 테스트: ${direct}/${directAll} / ${factory}/${factoryAll}`,
    literal: "리터럴",
    factoryCall: "팩토리 함수 호출",
    factoryField: "필드에 둔 팩토리",
    ns: (ns: number) => `${ns} ns`,
    allocs: (allocs: number, bytes: number) => `할당 ${allocs}회, ${bytes} B`,
    benchSummary: (allocs: number, bytes: number) =>
      `필드로 부르면 호출마다 할당 ${allocs}회, ${bytes} B`,
  },
  en: {
    title: "Five service files building the mail object themselves, and asking a factory method",
    thumbTitle:
      "Adding a required field changes all five service files that build the object themselves, and only the factory when there is one",
    product: "smtp.Mailer",
    services: "services",
    factory: "mail.New",
    factoryFile: "mail.go",
    sites: (sites: number, files: number) => `${sites} places build smtp.Mailer, in ${files} files`,
    addTimeout: "add a Timeout field",
    allUpdated: "every site updated",
    oneMissed: "invoice.go missed",
    zeroTimeout: "Timeout 0",
    diff: (added: number, removed: number) => `+${added} -${removed}`,
    summary: (code: number, services: number) => `${code} code files changed, ${services} services`,
    missedSummary: (test: string) => `go build passes, ${test} fails`,
    addProduct: "add sendapi.Mailer",
    direct: "built directly",
    viaFactory: "factory method",
    productSummary: (direct: number, factory: number) =>
      `service files changed: direct ${direct} / factory ${factory}`,
    listener: "TCP listener",
    fake: "fake Mailer",
    testSummary: (direct: number, directAll: number, factory: number, factoryAll: number) =>
      `tests that need a listener: ${direct}/${directAll} / ${factory}/${factoryAll}`,
    literal: "literal",
    factoryCall: "factory call",
    factoryField: "factory in a field",
    ns: (ns: number) => `${ns} ns`,
    allocs: (allocs: number, bytes: number) => `${allocs} alloc, ${bytes} B`,
    benchSummary: (allocs: number, bytes: number) =>
      `through the field: ${allocs} alloc, ${bytes} B per call`,
  },
} as const satisfies Record<Locale, unknown>;
