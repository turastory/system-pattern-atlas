import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/connection-pooling/recordedRuns";
import {
  BOUNCER,
  INSTANCES,
  LITTLE,
  num,
  recorded,
  RUN,
  SEQUENTIAL,
} from "@/entities/pattern/catalog/connection-pooling/simulation";
import { durationLabel } from "@/entities/pattern/catalog/connection-pooling/stage";
import { STORY } from "@/entities/pattern/catalog/connection-pooling/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const ko = (ms: number) => {
  const label = durationLabel(ms);
  return `${label.value}${label.unit === "s" ? "초" : "ms"}`;
};
const one = (value: number) => value.toFixed(1);

describe("connection-pooling story", () => {
  it("plays every chapter's recorded runs in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "connect",
      "pool",
      "instances",
      "little",
      "bouncer",
    ]);
  });

  it("quotes the recorded runs", () => {
    expect(text(0)).toContain(`PostgreSQL ${RECORDED.images[0]!.version.split(" ")[0]}`);
    expect(text(0)).toContain(`연결 열기는 p50 ${ko(num(RUN.connect, "connect_p50_ms"))}`);
    expect(text(0)).toContain(`SELECT 1은 p50 ${ko(num(RUN.connect, "query_p50_ms"))}`);
    expect(text(0)).toContain(`200개에 ${ko(SEQUENTIAL.connect.elapsedMs)}가 걸렸습니다`);
    expect(text(1)).toContain(`${ko(SEQUENTIAL.pool.elapsedMs)}가 걸렸습니다`);
    expect(text(1)).toContain(`p50 ${ko(num(RUN.rttConnect, "connect_p50_ms"))}로`);
    expect(text(1)).toContain(`요청마다 연결하면 ${ko(num(RUN.rttConnect, "elapsed_ms"))}`);
    expect(text(1)).toContain(`풀로는 ${ko(num(RUN.rttPool, "elapsed_ms"))}`);
    expect(text(1)).toContain(`최대 ${num(RUN.burstConnect, "backends_max")}개`);
    expect(text(1)).toContain(`초당 ${num(RUN.burstConnect, "requests_per_s")}건`);
    expect(text(1)).toContain(`초당 ${num(RUN.burstPool, "requests_per_s")}건`);
    const opened = INSTANCES.reduce((sum, i) => sum + i.opened, 0);
    const refused = INSTANCES.reduce((sum, i) => sum + i.refused, 0);
    expect(text(2)).toContain(`${opened}개가 열렸고, 나머지 ${refused}개`);
    const [slow, fast] = LITTLE;
    expect(text(3)).toContain(
      `150 × ${one(slow.holdMs)}ms = ${one(slow.offered)}개가 필요하고, 측정한 평균 사용 수는 ${one(slow.inUseMean)}개`,
    );
    expect(text(3)).toContain(`${one(num(RUN.little220, "offered_connections"))}개가 필요해`);
    expect(text(3)).toContain(`대기 p50이 ${ko(num(RUN.little220, "wait_p50_ms"))}`);
    expect(text(3)).toContain(
      `${one(fast.offered)}개가 필요했고, ${fast.requests}건 중 ${fast.timeouts}건`,
    );
    expect(text(4)).toContain(
      `${BOUNCER.direct.connected}개만 연결되고 ${BOUNCER.direct.refused}개는 거절`,
    );
    expect(text(4)).toContain(`트랜잭션 ${BOUNCER.bouncer.transactions}개`);
    expect(text(4)).toContain(`백엔드는 ${BOUNCER.bouncer.backends}개`);
    expect(text(4)).toContain(`p50 ${ko(num(RUN.bouncer200, "tx_p50_ms"))}`);
    expect(recorded(RUN.connect, "version", "bouncer").value).toMatch(/^PgBouncer 1\.26\./);
    expect(text(4)).toContain("PgBouncer 1.26(");
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term), keyword.term).toBeGreaterThanOrEqual(
          0,
        );
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
    expect(STORY.en.keywords.map((keyword) => keyword.slug)).toEqual(
      STORY.ko.keywords.map((keyword) => keyword.slug),
    );
  });
});
