import type { SceneId } from "@/entities/pattern/catalog/snowflake-server/simulation";
import type { Locale } from "@/shared/i18n/locale";

/** Words on the snowflake-server scenes and thumbnail, in both page languages. */
export const COPY = {
  ko: {
    title: "같은 변경 48번을 받은 서버 8대",
    header: {
      hand: "변경을 서버마다 손으로 적용",
      rebuild: "죽은 서버를 변경 기록대로 다시 만들기",
      sync: "레시피를 4번째 변경마다 다시 적용",
      phoenix: "동기화에 더해 16번째 변경마다 서버를 처음부터 다시 만들기",
      immutable: "실행 중인 서버는 고치지 않고 정의에서 새로 만들어 교체",
    } satisfies Record<SceneId, string>,
    server: (s: number) => `s${s + 1}`,
    recipe: "레시피 키",
    image: "이미지 키",
    event: (t: number, n: number) => `변경 ${t}/${n}`,
    distinct: (n: number) => `구성 ${n}종류`,
    cells: (n: number) => `선언과 다른 키 ${n}개`,
    rebuilt: (n: number) => `다시 만든 서버 ${n}대`,
    chart: "다른 키",
    legend: { recipe: "레시피 키가 다름", image: "레시피 밖 키가 다름", rebuilt: "새로 만듦" },
    failed: (s: string) => `죽은 서버 ${s}`,
    replacement: "기록대로 새로 만든 서버",
    step: (k: number, n: number) => `수동 단계 ${k}/${n}`,
    differs: (n: number) => `키 ${n}개가 다름`,
    split: (unrecorded: number, missed: number) =>
      `기록 없는 핫픽스 ${unrecorded}개, 적용 때 빠뜨린 변경 ${missed}개`,
    thumb: { hand: "손으로", immutable: "교체" },
    thumbDistinct: (n: number) => `${n}종류`,
  },
  en: {
    title: "Eight servers that received the same 48 changes",
    header: {
      hand: "Every change typed into each server",
      rebuild: "Rebuild a dead server from the change record",
      sync: "Recipe re-applied after every 4th change",
      phoenix: "Sync, plus every server rebuilt from scratch every 16 changes",
      immutable: "No change to running servers; new ones built from the definition",
    } satisfies Record<SceneId, string>,
    server: (s: number) => `s${s + 1}`,
    recipe: "recipe keys",
    image: "image keys",
    event: (t: number, n: number) => `change ${t}/${n}`,
    distinct: (n: number) => `${n} configurations`,
    cells: (n: number) => `${n} keys drifted`,
    rebuilt: (n: number) => `${n} servers rebuilt`,
    chart: "keys off",
    legend: {
      recipe: "recipe key differs",
      image: "key outside recipe differs",
      rebuilt: "rebuilt",
    },
    failed: (s: string) => `dead server ${s}`,
    replacement: "rebuilt from the record",
    step: (k: number, n: number) => `manual step ${k}/${n}`,
    differs: (n: number) => `${n} keys differ`,
    split: (unrecorded: number, missed: number) =>
      `${unrecorded} unrecorded hotfixes, ${missed} changes missed by hand`,
    thumb: { hand: "by hand", immutable: "replaced" },
    thumbDistinct: (n: number) => `${n} kinds`,
  },
} as const satisfies Record<Locale, unknown>;
