import type { Locale } from "@/shared/i18n/locale";

/** Words on the abstract-factory scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "제품마다 백엔드를 고르는 설정과 제품군 하나를 고르는 추상 팩토리",
    thumbTitle:
      "로컬 블롭 저장소와 공유 큐를 섞으면 작업 20개 중 10개가 실패하고, 제품군 하나로 만들면 모두 성공하는 모식도",
    blob: "blob",
    queue: "queue",
    oneFamily: "한 제품군",
    mixed: "섞임",
    combos: (combos: number, mixed: number) => `설정 조합 ${combos}개, 섞인 조합 ${mixed}개`,
    pair: (blob: string, queue: string) => `${blob} / ${queue}`,
    pairHeader: "blob / queue",
    done: (ok: number, all: number) => `${ok}/${all}`,
    mixSummary: (failed: number, all: number) =>
      `섞인 설정 하나에서 작업 ${all}개 중 ${failed}개 실패`,
    factory: "infra.Factory",
    blobOp: "BlobStore()",
    queueOp: "Queue()",
    family: (name: string) => `family ${name}`,
    factorySummary: (configs: number, failed: number) =>
      `제품군 설정 ${configs}개, 실패한 작업 ${failed}개`,
    perproduct: "제품마다 설정",
    viaFactory: "추상 팩토리",
    diff: (added: number, removed: number) => (removed > 0 ? `+${added} -${removed}` : `+${added}`),
    modifiedSummary: (perproduct: number, factory: number) =>
      `기존 파일 수정: ${perproduct}개 / ${factory}개`,
    combosSummary: (perproduct: number, factory: number) =>
      `설정 조합: ${perproduct}개 / ${factory}개`,
    legendFactory: "구체 팩토리 수정",
    legendModified: "다른 파일 수정",
    legendCreated: "새 파일",
    factoriesSummary: (perproduct: number, factory: number) =>
      `구체 팩토리 수정: ${perproduct}개 / ${factory}개`,
    probeSummary: "메서드 하나를 빠뜨리면 go build 실패",
    familyConfigs: "제품군 설정",
    perproductConfigs: "제품마다 설정",
    probeConfigs: "시험 설정",
    schemaSummary: (valid: number, invalid: number) =>
      `제품군 설정 통과 ${valid}개, 제품마다 설정 거부 ${invalid}개`,
  },
  en: {
    title: "A setting per product, and an abstract factory that picks one family",
    thumbTitle:
      "Mixing a local blob store with the shared queue fails 10 of 20 jobs, and building from one family completes all of them",
    blob: "blob",
    queue: "queue",
    oneFamily: "one family",
    mixed: "mixed",
    combos: (combos: number, mixed: number) => `${combos} combinations, ${mixed} mixed`,
    pair: (blob: string, queue: string) => `${blob} / ${queue}`,
    pairHeader: "blob / queue",
    done: (ok: number, all: number) => `${ok}/${all}`,
    mixSummary: (failed: number, all: number) =>
      `one mixed config: ${failed} of ${all} jobs failed`,
    factory: "infra.Factory",
    blobOp: "BlobStore()",
    queueOp: "Queue()",
    family: (name: string) => `family ${name}`,
    factorySummary: (configs: number, failed: number) =>
      `${configs} family configs, ${failed} jobs failed`,
    perproduct: "setting per product",
    viaFactory: "abstract factory",
    diff: (added: number, removed: number) => (removed > 0 ? `+${added} -${removed}` : `+${added}`),
    modifiedSummary: (perproduct: number, factory: number) =>
      `existing files edited: ${perproduct} / ${factory}`,
    combosSummary: (perproduct: number, factory: number) =>
      `combinations: ${perproduct} / ${factory}`,
    legendFactory: "factory edited",
    legendModified: "other edit",
    legendCreated: "new file",
    factoriesSummary: (perproduct: number, factory: number) =>
      `concrete factories edited: ${perproduct} / ${factory}`,
    probeSummary: "leave one method out: go build fails",
    familyConfigs: "family configs",
    perproductConfigs: "per-product configs",
    probeConfigs: "probe configs",
    schemaSummary: (valid: number, invalid: number) =>
      `${valid} family configs pass, ${invalid} per-product configs rejected`,
  },
} as const satisfies Record<Locale, unknown>;
