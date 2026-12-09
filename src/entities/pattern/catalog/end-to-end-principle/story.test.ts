import { describe, expect, it } from "vitest";

import {
  ACK,
  HOP_PREDICTED_CORRUPT,
  LENGTH,
  MODEL,
  SIZES,
  STRATEGIES,
} from "@/entities/pattern/catalog/end-to-end-principle/simulation";
import { twoDecimals } from "@/entities/pattern/catalog/end-to-end-principle/stage";
import { STORY } from "@/entities/pattern/catalog/end-to-end-principle/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const list = (values: readonly number[]) => values.map(twoDecimals).join(", ");
const { hop, e2e, both } = STRATEGIES;

describe("end-to-end-principle story", () => {
  it("plays every chapter's recorded run in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "hop",
      "e2e",
      "length",
      "both",
      "ack",
    ]);
  });

  it("says the runs are local model runs and quotes them", () => {
    expect(text(0)).toContain("로컬 실행");
    expect(text(0)).toContain(
      `${MODEL.packetBytes}바이트 패킷 ${MODEL.packets}개짜리 파일 ${MODEL.files}개`,
    );
    expect(text(0)).toContain(`링크 ${MODEL.hops}개와 게이트웨이 ${MODEL.gateways}개`);
    expect(text(0)).toContain(`${MODEL.pLink * 100}% 확률`);
    expect(text(0)).toContain(`${MODEL.pNode * 100}% 확률`);
    expect(text(0)).toContain(
      `${hop.hopResends}번 다시 보냈지만 파일 ${hop.corruptDelivered}개(예측 ${HOP_PREDICTED_CORRUPT.toFixed(1)}개)`,
    );
    expect(text(1)).toContain(
      `${e2e.attempts.toLocaleString("en-US")}번, 파일당 평균 ${twoDecimals(e2e.meanAttempts)}번`,
    );
    expect(text(1)).toContain(`최소의 ${twoDecimals(e2e.costRatio)}배`);
    expect(text(2)).toContain(`패킷 ${SIZES.join(", ")}개`);
    expect(text(2)).toContain(list(LENGTH.e2e.meanAttempts));
    expect(text(2)).toContain(list(LENGTH.e2e.predicted));
    expect(text(2)).toContain(`${Math.max(...LENGTH.e2e.errorPct).toFixed(1)}% 이하`);
    expect(text(2)).toContain(list(LENGTH.both.meanAttempts));
    expect(text(3)).toContain(
      `손상 ${hop.corruptDelivered}개에 링크 전송 ${twoDecimals(hop.costRatio)}배`,
    );
    expect(text(3)).toContain(`${twoDecimals(e2e.costRatio)}배`);
    expect(text(3)).toContain(`${twoDecimals(both.costRatio)}배`);
    expect(text(3)).toContain(
      `${both.attempts}번을 보냈고, 다시 보낸 ${both.attempts - MODEL.files}번`,
    );
    expect(text(4)).toContain(`${ACK.pCrash * 100}% 확률로 죽고`);
    expect(text(4)).toContain(`200개 중 ${ACK.deliveryAck.lost}개`);
    expect(text(4)).toContain(`${ACK.e2eAck.duplicates}개가 두 번`);
    expect(ACK.e2eAckDedup.duplicates).toBe(0);
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term), keyword.term).toBeGreaterThanOrEqual(
          0,
        );
  });

  it("runs the same scenes and numbers in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
    expect(STORY.en.keywords.map((keyword) => keyword.slug)).toEqual(
      STORY.ko.keywords.map((keyword) => keyword.slug),
    );
    expect(text(0, "en")).toContain("local run");
    expect(text(0, "en")).toContain(`${hop.hopResends} resends, yet ${hop.corruptDelivered} files`);
    expect(text(1, "en")).toContain(`${e2e.attempts.toLocaleString("en-US")} sends for 200 files`);
    expect(text(3, "en")).toContain(`${both.attempts} sends`);
    expect(text(4, "en")).toContain(`left ${ACK.deliveryAck.lost} of the 200`);
  });
});
