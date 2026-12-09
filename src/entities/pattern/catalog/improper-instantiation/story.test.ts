import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/improper-instantiation/recordedRuns";
import { acceptedRange } from "@/entities/pattern/catalog/improper-instantiation/simulation";
import { grouped, nsLabel } from "@/entities/pattern/catalog/improper-instantiation/stage";
import { STORY } from "@/entities/pattern/catalog/improper-instantiation/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const text = (index: number, locale: "ko" | "en" = "ko") => {
  const chapter = STORY[locale].chapters[index]!;
  return [...chapter.body, chapter.note?.text ?? ""].join(" ");
};
/** "1.52 ms" as the Korean text writes it, "1.52ms"; µs likewise. */
const ko = (ns: number) => nsLabel(ns).replace(" ", "");
const { sequential: seq, bench, concurrent } = RECORDED;

describe("improper-instantiation story", () => {
  it("plays the scenes in order", () => {
    expect(STORY.ko.chapters.map((chapter) => chapter.scene)).toEqual([
      "perRequest",
      "closed",
      "tls",
      "shared",
      "concurrent",
    ]);
  });

  it("quotes the recorded runs", () => {
    expect(text(0)).toContain("기록한 로컬 실행");
    expect(text(0)).toContain(`새 연결 ${grouped(seq.perRequest.accepted)}개`);
    expect(text(0)).toContain(`${grouped(seq.perRequest.openAfter)}개가 모두 열려`);
    expect(text(0)).toContain(`고루틴은 ${grouped(seq.perRequest.goroutinesAdded)}개`);
    expect(text(1)).toContain(`열린 연결은 ${seq.perRequestClosed.openAfter}개`);
    expect(text(1)).toContain(`새 연결은 여전히 ${grouped(seq.perRequestClosed.accepted)}개`);
    expect(text(1)).toContain(`소켓 ${grouped(seq.perRequestClosed.clientTimeWait)}개`);
    expect(text(2)).toContain(
      `요청마다 새 클라이언트가 ${ko(bench.httpPerRequest.ns)}, 공유 클라이언트가 ${ko(bench.httpShared.ns)}`,
    );
    expect(text(2)).toContain(
      `요청마다 새 클라이언트는 ${ko(bench.tlsPerRequest.ns)}, 공유 클라이언트는 ${ko(bench.tlsShared.ns)}`,
    );
    expect(text(2)).toContain(`${bench.tlsPerRequest.allocs}번과 ${bench.tlsShared.allocs}번`);
    expect(text(2)).toContain(
      `${grouped(bench.tlsPerRequest.bytes)}바이트와 ${grouped(bench.tlsShared.bytes)}바이트`,
    );
    expect(text(3)).toContain(`새 연결은 ${seq.shared.accepted}개`);
    expect(text(3)).toContain(`늘어난 고루틴은 ${seq.shared.goroutinesAdded}개`);
    const [lo, hi] = acceptedRange("default");
    expect(text(4)).toContain(`새 연결은 ${lo}개에서 ${hi}개`);
    expect(text(4)).toContain(`${concurrent.tuned.idlePerHost}로 늘리자`);
    expect(text(4)).toContain(
      `5번 중 4번이 ${concurrent.tuned.accepted[0]}개, 한 번은 ${acceptedRange("tuned")[1]}개`,
    );
  });

  it("says the same numbers in English", () => {
    expect(text(0, "en")).toContain(`accepted ${grouped(seq.perRequest.accepted)} new connections`);
    expect(text(1, "en")).toContain(`${grouped(seq.perRequestClosed.clientTimeWait)} client-side`);
    expect(text(2, "en")).toContain(`took ${nsLabel(bench.tlsPerRequest.ns)}`);
    expect(text(4, "en")).toContain(
      `${acceptedRange("default")[0]} to ${acceptedRange("default")[1]}`,
    );
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term), keyword.term).toBeGreaterThanOrEqual(
          0,
        );
  });

  it("runs the same scenes and links in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
    expect(STORY.en.keywords.map((keyword) => keyword.slug)).toEqual(
      STORY.ko.keywords.map((keyword) => keyword.slug),
    );
  });
});
