import type { Locale } from "@/shared/i18n/locale";

/** Words on the vector clock scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "벡터 시계 시뮬레이션",
    read: "읽기",
    stored: "저장된 버전",
    lagging: "뒤처진 복제본의 버전",
    nothing: "없음",
    time: (ms: number) => `t=${(ms / 1000).toFixed(1)}s`,
    outcome: {
      replaced: "읽은 버전을 덮어씀",
      siblings: (count: number) => `동시 쓰기 ${count}개를 함께 보관`,
      merged: "합친 쓰기가 형제를 모두 대체",
      lost: "늦은 쓰기만 남고 eggs가 사라짐",
      falseConflict: "v3가 v1의 후손인데 동시로 판정",
      kept: "v3가 v1을 대체",
    },
    riak: {
      title: "Riak KV 실행 기록",
      header: "Riak KV 2.2.3, allow_mult=true, dvv_enabled=false",
      steps: {
        "2": "GET",
        "3": "Alice PUT milk,eggs",
        "4": "Bob PUT milk,bread",
        "5": "Carol GET",
        "6": "Carol PUT milk,eggs,bread",
        "7": "Carol GET",
        "13": "allow_mult=false, GET",
      } as Record<string, string>,
      outcome: "300으로 두 버전을 돌려주고, 합친 쓰기로 하나가 됨",
    },
  },
  en: {
    title: "Vector clock simulation",
    read: "reads",
    stored: "stored versions",
    lagging: "versions on the lagging replica",
    nothing: "nothing",
    time: (ms: number) => `t=${(ms / 1000).toFixed(1)}s`,
    outcome: {
      replaced: "The version read is replaced",
      siblings: (count: number) => `${count} concurrent writes kept`,
      merged: "The merged write replaces both siblings",
      lost: "Only the later write stays; eggs is lost",
      falseConflict: "v3 descends from v1, yet looks concurrent",
      kept: "v3 replaces v1",
    },
    riak: {
      title: "Riak KV run",
      header: "Riak KV 2.2.3, allow_mult=true, dvv_enabled=false",
      steps: {
        "2": "GET",
        "3": "Alice PUT milk,eggs",
        "4": "Bob PUT milk,bread",
        "5": "Carol GET",
        "6": "Carol PUT milk,eggs,bread",
        "7": "Carol GET",
        "13": "allow_mult=false, GET",
      } as Record<string, string>,
      outcome: "300 returns both versions; the merged write leaves one",
    },
  },
} as const satisfies Record<Locale, unknown>;
