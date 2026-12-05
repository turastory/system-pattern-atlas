import type { Outcome } from "@/entities/pattern/catalog/cell-based-architecture/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the cell-based architecture scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "셀 기반 아키텍처 실행 기록",
    router: "Envoy",
    fleet: "공유 플릿",
    sharedHeader: "호스트 6개를 모든 테넌트가 함께 씀, Envoy 재시도 2번",
    cellsHeader: "셀 3개, 셀마다 호스트 2개, 재시도는 셀 안에서만",
    poison: (n: number) => `t07 독 요청 ${n}번`,
    affected: (n: number, of: number) => `영향받은 테넌트 ${n}/${of}`,
    failed: (n: number) => `실패 ${n}건`,
    poisonSteps: {
      steady: "모든 테넌트의 요청 성공",
      poisoned: "t07의 요청이 받은 호스트를 죽임",
    },
    routerPanels: { modulo: "hash(tenant) % 셀 수", table: "매핑 테이블" },
    moved: (n: number, of: number) => `이동 ${n}/${of}`,
    routerSteps: { before: "셀 3개, 테넌트 12개", after: "cell-4 추가, 새 테넌트 4개" },
    deployRow: (wave: boolean) => (wave ? "셀 하나씩, bake 2초" : "모든 셀에 한 번에, bake 2초"),
    deployStep: { push: "배포", ok: "통과", rollback: "롤백", halt: "중단", done: "완료" },
    outcome: {
      "all-affected": "모든 테넌트가 영향받음",
      contained: "cell-2 안에 갇힘",
      "keys-stay": "테이블은 아무도 옮기지 않음",
      "one-cell": "한 셀만 영향받음",
    } satisfies Record<Outcome, string>,
  },
  en: {
    title: "Recorded cell-based architecture runs",
    router: "Envoy",
    fleet: "shared fleet",
    sharedHeader: "Every tenant shares six hosts; Envoy retries twice",
    cellsHeader: "Three cells of two hosts; retries stay in the cell",
    poison: (n: number) => `t07 poison sent ${n}`,
    affected: (n: number, of: number) => `tenants affected ${n}/${of}`,
    failed: (n: number) => `${n} failed`,
    poisonSteps: {
      steady: "Every tenant's requests succeed",
      poisoned: "t07's request kills the host that takes it",
    },
    routerPanels: { modulo: "hash(tenant) % cells", table: "mapping table" },
    moved: (n: number, of: number) => `moved ${n}/${of}`,
    routerSteps: { before: "3 cells, 12 tenants", after: "cell-4 added, 4 new tenants" },
    deployRow: (wave: boolean) =>
      wave ? "one cell at a time, 2 s bake" : "every cell at once, 2 s bake",
    deployStep: { push: "push", ok: "ok", rollback: "rollback", halt: "halt", done: "done" },
    outcome: {
      "all-affected": "Every tenant is affected",
      contained: "Contained in cell-2",
      "keys-stay": "The table moves nobody",
      "one-cell": "Only one cell is affected",
    } satisfies Record<Outcome, string>,
  },
} as const satisfies Record<Locale, unknown>;
