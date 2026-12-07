import { RECORDED } from "@/entities/pattern/catalog/template-method/recordedRuns";
import type {
  Outcome,
  RowId,
  RowValue,
  SceneId,
} from "@/entities/pattern/catalog/template-method/simulation";
import type { Locale } from "@/shared/i18n/locale";

const { dup, fix, fragile, goShapes } = RECORDED;

/** Words on the template method scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "템플릿 메서드 시뮬레이션",
    setup: {
      copied: "가져오기 작업 3개를 함수째 복사함",
      fix: "버그: parse가 실패하면 source를 닫지 않음",
      fragile: "기반 클래스의 run()이 saveAll()을 부르게 바뀜",
      go: "같은 TSV 4줄을 Go의 세 가지 모양으로 가져오기",
    } satisfies Record<SceneId, string>,
    captions: {
      copied: [
        "open: 세 파일 모두 같음",
        "parse: 형식마다 다름",
        "validate: 규칙마다 다름",
        "save: 같은 루프와 카운터",
        "close, report: 같은 마무리",
      ],
      fix: [
        "users 테스트 4개",
        "orders 테스트 4개",
        "products 테스트 4개",
        "finally에서 source.close()로 고침",
        "users 다시 실행",
        "orders 다시 실행",
        "products 다시 실행",
      ],
      fragile: ["주문 1 저장", "주문 2 저장", "주문 3 저장"],
      go: ["1번째 줄", "2번째 줄", "3번째 줄(잘못된 SKU)", "4번째 줄"],
    } satisfies Record<SceneId, readonly string[]>,
    row: {
      users: "users.csv",
      orders: "orders.json",
      products: "products.tsv",
      copiedShape: "복사본 3개",
      templateShape: "골격 1개 + 단계",
      inheritBefore: "상속, 바꾸기 전",
      inheritAfter: "상속, 바꾼 뒤",
      hookBefore: "훅, 바꾸기 전",
      hookAfter: "훅, 바꾼 뒤",
      funcs: "함수 필드 struct",
      iface: "Steps 인터페이스",
      embed: "BaseJob 임베딩",
    } satisfies Record<RowId, string>,
    legend: {
      copied: "주황: 세 복사본에 똑같이 적힌 단계",
      fix: "빨강: 실패, 파랑: 고친 뒤 통과",
      fragile: "칸 하나가 감사 기록 하나, 빨강은 saveAll 재정의가 더 센 것",
      go: "주황: 건너뛴 줄, 빨강: 오류",
    } satisfies Record<SceneId, string>,
    value: (scene: SceneId, v: RowValue): string =>
      v.kind === "ratio"
        ? `${v.n}/${v.total}`
        : v.kind === "files"
          ? `파일 ${v.n}개`
          : scene === "fragile"
            ? `감사 ${v.n}`
            : `${v.n}행`,
    outcome: {
      repeated: `같은 줄 ${dup.copiedLinesInAll}줄씩, ${dup.copiedLines}줄 중 ${dup.copiedDuplicatedLines}줄`,
      "one-place": `고친 파일 ${fix.copiedFilesEdited.length}개 대 ${fix.templateFilesEdited.length}개`,
      "double-counted": `주문 ${fragile.rowsAfter}건에 감사 기록 ${fragile.auditedAfter}건`,
      "not-dispatched": `임베딩: 바깥 Parse 호출 ${goShapes.embedOuterParseCalls}번`,
    } satisfies Record<Outcome, string>,
    thumb: { copied: "복사본", template: "골격" },
  },
  en: {
    title: "Template method simulation",
    setup: {
      copied: "Three import jobs, each a full copy",
      fix: "Bug: the source stays open when parse throws",
      fragile: "The base class's run() now calls saveAll()",
      go: "The same four TSV lines through three Go shapes",
    } satisfies Record<SceneId, string>,
    captions: {
      copied: [
        "open: the same in all three",
        "parse: differs per format",
        "validate: differs per rule",
        "save: the same loop and counters",
        "close, report: the same ending",
      ],
      fix: [
        "users: 4 tests",
        "orders: 4 tests",
        "products: 4 tests",
        "Fix: source.close() in a finally",
        "users again",
        "orders again",
        "products again",
      ],
      fragile: ["Order 1 saved", "Order 2 saved", "Order 3 saved"],
      go: ["Line 1", "Line 2", "Line 3 (bad SKU)", "Line 4"],
    } satisfies Record<SceneId, readonly string[]>,
    row: {
      users: "users.csv",
      orders: "orders.json",
      products: "products.tsv",
      copiedShape: "three copies",
      templateShape: "skeleton + steps",
      inheritBefore: "subclass, before",
      inheritAfter: "subclass, after",
      hookBefore: "hook, before",
      hookAfter: "hook, after",
      funcs: "struct of funcs",
      iface: "Steps interface",
      embed: "embedded BaseJob",
    } satisfies Record<RowId, string>,
    legend: {
      copied: "Orange: a step written the same in all three copies",
      fix: "Red: failed, blue: passes after the fix",
      fragile: "One cell per audit entry; red ones come from the saveAll override",
      go: "Orange: skipped line, red: error",
    } satisfies Record<SceneId, string>,
    value: (scene: SceneId, v: RowValue): string =>
      v.kind === "ratio"
        ? `${v.n}/${v.total}`
        : v.kind === "files"
          ? `${v.n} ${v.n === 1 ? "file" : "files"}`
          : scene === "fragile"
            ? `audit ${v.n}`
            : `${v.n} rows`,
    outcome: {
      repeated: `${dup.copiedLinesInAll} same lines each, ${dup.copiedDuplicatedLines} of ${dup.copiedLines}`,
      "one-place": `${fix.copiedFilesEdited.length} files fixed against ${fix.templateFilesEdited.length}`,
      "double-counted": `${fragile.rowsAfter} orders, ${fragile.auditedAfter} audit entries`,
      "not-dispatched": `Embedding: outer Parse called ${goShapes.embedOuterParseCalls} times`,
    } satisfies Record<Outcome, string>,
    thumb: { copied: "copies", template: "skeleton" },
  },
} as const satisfies Record<Locale, unknown>;
