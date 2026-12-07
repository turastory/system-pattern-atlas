import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/yagni/recordedRuns";
import { carried, outcomeOf, summaryOf } from "@/entities/pattern/catalog/yagni/simulation";
import { STORY } from "@/entities/pattern/catalog/yagni/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

describe("yagni story", () => {
  it("quotes the recorded runs", () => {
    const [ch1, , ch3, ch4, ch5] = STORY.ko.chapters;
    const { simple, plugin, simpleJson, pluginJson } = RECORDED.shape;
    expect(ch1?.body[1]).toContain(
      `plugin은 코드 ${plugin.codeLines}줄, 테스트 ${plugin.testLines}줄, 테스트 ${plugin.tests}개, 공개 이름 ${plugin.exported}개`,
    );
    expect(ch1?.body[1]).toContain(
      `simple은 코드 ${simple.codeLines}줄, 테스트 ${simple.testLines}줄, 테스트 ${simple.tests}개, 공개 이름 ${simple.exported}개`,
    );
    const extra = carried();
    expect(ch1?.note?.text).toContain(`코드 ${extra.code}줄과 테스트 ${extra.test}줄`);
    const streamSimple = summaryOf("stream", "simple");
    const streamPlugin = summaryOf("stream", "plugin");
    expect(ch3?.body[0]).toContain(
      `simple은 파일 ${streamSimple.files}개를 고쳐 ${streamSimple.added}줄이 늘고 ${streamSimple.removed}줄이 줄었`,
    );
    expect(ch3?.body[0]).toContain(
      `plugin은 파일 ${streamPlugin.files}개를 고쳐 ${streamPlugin.added}줄이 늘고 ${streamPlugin.removed}줄이 줄었`,
    );
    expect(ch3?.body[1]).toContain(
      `simple이 ${streamSimple.touchedCodeLines}줄, plugin이 ${streamPlugin.touchedCodeLines}줄`,
    );
    const jsonSimple = summaryOf("json", "simple");
    const jsonPlugin = summaryOf("json", "plugin");
    expect(ch4?.body[0]).toContain(
      `새 파일 ${jsonPlugin.created}개와 등록된 형식 목록을 확인하던 테스트 1개를 고쳐 ${jsonPlugin.added}줄이 늘고 ${jsonPlugin.removed}줄이`,
    );
    expect(jsonPlugin.files).toBe(jsonPlugin.created + 1);
    expect(ch4?.body[0]).toContain(
      `파일 ${jsonSimple.files}개를 고쳐 ${jsonSimple.added}줄이 늘고 ${jsonSimple.removed}줄이`,
    );
    expect(ch4?.body[1]).toContain(
      `simple이 ${simpleJson.codeLines}줄, plugin이 ${pluginJson.codeLines}줄`,
    );
    expect(ch5?.body[2]).toContain(`simple에서 ${RECORDED.deadcode.simple.length}개`);
    expect(ch5?.body[2]).toContain(
      `${RECORDED.deadcode.plugin.join("와 ")} ${RECORDED.deadcode.plugin.length}개`,
    );
  });

  it("labels the lab as a constructed example in both languages", () => {
    expect(STORY.ko.chapters[0]?.body[0]).toContain("만든 예");
    expect(STORY.en.chapters[0]?.body[0]).toContain("constructed example");
  });

  it("ends every scene in the outcome its chapter describes", () => {
    for (const chapter of STORY.ko.chapters)
      expect(outcomeOf(chapter.scene), chapter.scene).toBe("expected");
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
  });
});
