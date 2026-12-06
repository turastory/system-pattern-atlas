import { describe, expect, it } from "vitest";

import {
  FIT_SCALE,
  FIT_SHARED,
  HOST_CORES,
  SCALE,
  SESSIONS,
  SHARED,
  VERTICAL,
  VM_CPUS,
} from "@/entities/pattern/catalog/horizontal-scaling/simulation";
import { count, oneDecimal } from "@/entities/pattern/catalog/horizontal-scaling/stage";
import { STORY } from "@/entities/pattern/catalog/horizontal-scaling/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
const session = (name: string) => SESSIONS.find((run) => run.name === name)!;

describe("horizontal-scaling story", () => {
  it("plays every chapter's recorded runs in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "vertical",
      "scale",
      "shared",
      "usl",
      "session",
    ]);
  });

  it("says the runs are local and quotes them", () => {
    expect(text(0)).toContain("로컬 실행");
    expect(text(0)).toContain(`${HOST_CORES}코어 호스트의 colima VM(vCPU ${VM_CPUS}개)`);
    for (const run of VERTICAL) expect(text(0)).toContain(`${oneDecimal(run.rps)}건`);
    expect(text(0)).toContain(
      `${oneDecimal(VERTICAL[0]!.p50Ms)}ms에서 ${oneDecimal(VERTICAL[2]!.p50Ms)}ms`,
    );
    for (const run of SCALE) expect(text(1)).toContain(`${oneDecimal(run.rps)}건`);
    expect(text(1)).toContain(SCALE[2]!.byInstance.map((n) => `${count(n)}건`).join(", "));
    for (const run of SHARED) expect(text(2)).toContain(`${oneDecimal(run.rps)}건`);
    expect(text(2)).toContain(`1개일 때 ${count(SHARED[0]!.byInstance[0]!)}건`);
    expect(text(2)).toContain(`3개일 때 ${count(SHARED[2]!.byInstance[0]!)}건`);
    expect(text(3)).toContain(`β ${FIT_SCALE.beta.toFixed(4)}`);
    expect(text(3)).toContain(`α ${FIT_SHARED.alpha.toFixed(4)}, β ${FIT_SHARED.beta.toFixed(5)}`);
    expect(text(3)).toContain(`인스턴스 ${FIT_SHARED.peak.toFixed(1)}개`);
    expect(text(4)).toContain(`2개에서는 ${count(session("memory-2").unauthorized)}건`);
    expect(text(4)).toContain(`3개에서는 ${count(session("memory-3").unauthorized)}건`);
    expect(text(4)).toContain(
      session("pg-3")
        .okByInstance.map((n) => `${count(n)}건`)
        .join(", "),
    );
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
    expect(text(4, "en")).toContain(`three, ${count(session("memory-3").unauthorized)}`);
  });
});
