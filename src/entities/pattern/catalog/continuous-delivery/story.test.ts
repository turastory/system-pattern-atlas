import { describe, expect, it } from "vitest";

import {
  ARTIFACT,
  BATCH1,
  BATCH10,
  FLAKY,
  LEAD,
  RECORDED_SUMMARY,
} from "@/entities/pattern/catalog/continuous-delivery/simulation";
import { seconds, shortDigest } from "@/entities/pattern/catalog/continuous-delivery/stage";
import { STORY } from "@/entities/pattern/catalog/continuous-delivery/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const sorted = (values: number[]) => [...values].sort((a, b) => a - b);

describe("continuous-delivery story", () => {
  it("plays every chapter's recorded runs in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "batch",
      "pipeline",
      "small",
      "artifact",
      "flaky",
    ]);
  });

  it("says the runs are local and quotes them", () => {
    expect(text(0)).toContain("로컬 실행");
    const { bisect, fix } = BATCH10;
    expect(text(0)).toContain(
      `${bisect.tested.map((t) => t.change).join(", ")}을 시험한 ${bisect.steps}번 만에 ${bisect.culprit}`,
    );
    expect(text(0)).toContain(`${seconds(bisect.ms)}초`);
    expect(text(0)).toContain(
      `좋은 변경 ${fix.changes.length}개는 커밋에서 ${seconds(BATCH10.leadMs)}초`,
    );

    const leads = sorted(LEAD.map((run) => run.leadMs!));
    expect(text(1)).toContain(
      `${seconds(leads[0]!)}초에서 ${seconds(leads.at(-1)!)}초, 중앙값 ${seconds(leads[2]!)}초`,
    );

    expect(text(2)).toContain(`중앙값 ${seconds(RECORDED_SUMMARY.batch1.medianLeadTimeMs!)}초`);
    const oneEnd = BATCH1.at(-1)!.stages.at(-1)!.endMs;
    const tenEnd = fix.stages.at(-1)!.endMs;
    expect(text(2)).toContain(
      `하나씩 내보낸 쪽이 ${seconds(oneEnd)}초, 묶은 쪽이 ${seconds(tenEnd)}초`,
    );
    expect(BATCH1).toHaveLength(11);
    expect(text(2)).toContain("열한 번");

    const [once, same, stamp, path] = ARTIFACT.rows;
    expect(text(3)).toContain(`빌드와 같은 ${shortDigest(once.build!)}`);
    expect(text(3)).toContain(`두 번 모두 ${shortDigest(same.stage)}`);
    expect(stamp.stage).not.toBe(stamp.prod);
    expect(path.stage).not.toBe(path.prod);
    expect(ARTIFACT.promoteRebuilt).toBe("refused");

    const [sleep, poll] = FLAKY;
    const red = sleep.runs.filter((run) => !run.isOk).length;
    expect(text(4)).toContain(`변경 ${sleep.attempts.length}개에 실행 ${sleep.runs.length}번`);
    expect(text(4)).toContain(`빨간 실행 ${red}번`);
    expect(red).toBe(3);
    expect(text(4)).toContain(`${seconds(sleep.wallMs)}초에서 ${seconds(poll.wallMs)}초`);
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
    expect(text(0, "en")).toContain("local run");
    expect(text(0, "en")).toContain(`waited ${seconds(BATCH10.leadMs)} s`);
    expect(text(2, "en")).toContain(
      `${seconds(BATCH1.at(-1)!.stages.at(-1)!.endMs)} s one at a time and ${seconds(BATCH10.fix.stages.at(-1)!.endMs)} s as a batch`,
    );
  });
});
