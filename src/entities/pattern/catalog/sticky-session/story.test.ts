import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/sticky-session/recordedRuns";
import {
  callsBy,
  calls,
  existingUsersOn,
  outcomeOf,
  SCENES,
  simulate,
  unauthorized,
  usersWith401,
} from "@/entities/pattern/catalog/sticky-session/simulation";
import { STORY } from "@/entities/pattern/catalog/sticky-session/story";
import { chapterOfKeyword } from "@/entities/pattern/ui/StoryChapters";

const n = (value: number) => value.toLocaleString("en-US");

describe("sticky-session story", () => {
  it("quotes the model runs", () => {
    const [ch1, ch2, ch3, ch4, ch5, ch6] = STORY.ko.chapters;
    const none = simulate(SCENES.none);
    expect(ch1?.body[1]).toContain(`${calls(none).length}건 중 ${unauthorized(none)}건이 401`);
    expect(unauthorized(simulate(SCENES.cookie))).toBe(0);
    expect(ch2?.body[1]).toContain("401은 0건");
    const nat = simulate(SCENES.nat);
    expect(ch3?.body[1]).toContain(`${calls(nat).length}건 중 ${callsBy(nat).c}건이 c로`);
    const removed = simulate(SCENES.remove);
    expect(ch4?.body[1]).toContain(`c에 묶인 ${usersWith401(removed, 2)}명만`);
    const added = simulate(SCENES.add);
    expect(existingUsersOn(added, "d")).toBe(0);
    expect(ch5?.body[0]).toContain(`새 사용자의 요청 ${callsBy(added).d}건만`);
    expect(unauthorized(simulate(SCENES.store))).toBe(0);
    expect(ch6?.body[1]).toContain("401은 0건");
  });

  it("quotes the recorded runs", () => {
    const [ch1, ch2, ch3, ch4, ch5, ch6] = STORY.ko.chapters;
    const rows = RECORDED.rows;
    expect(ch1?.body[1]).toContain(
      `${n(rows["none-memory/1"].requests)}건 중 ${n(rows["none-memory/1"].unauthorized)}건이 401`,
    );
    expect(ch1?.body[1]).toContain(`${rows["none-memory/1"].users401}명 모두`);
    const cookie = rows["cookie-memory/1"].byBackend;
    expect(ch2?.body[1]).toContain(`${n(cookie.a)}건, ${n(cookie.b)}건, ${n(cookie.c)}건`);
    const distinct = rows["ip-distinct/1"].byBackend;
    expect(ch3?.body[1]).toContain(`${distinct.a}건, ${n(distinct.b)}건, ${n(distinct.c)}건`);
    expect(ch3?.body[1]).toContain(`${n(rows["ip-nat/1"].byBackend.a)}건이 한 서버로`);
    const heavy = rows["cookie-heavy/1"].byBackend;
    expect(ch3?.body[1]).toContain(`${n(heavy.a)}건, ${n(heavy.b)}건, ${n(heavy.c)}건`);
    expect(ch4?.body[1]).toContain(`${RECORDED.cookieRemoveUsersOnC}명이 정확히 401`);
    expect(ch5?.body[0]).toContain(
      `${n(rows["cookie-add/2"].requests)}건 중 ${rows["cookie-add/2"].byBackend.d}건만`,
    );
    expect(ch5?.body[1]).toContain(`d가 ${rows["envoy-add/2"].byBackend.d}건`);
    expect(ch5?.body[1]).toContain(`기존 사용자 ${rows["envoy-add/2"].users401}명`);
    const store = rows["none-store/1"].byBackend;
    expect(ch6?.body[1]).toContain(`${n(store.a)}건, ${store.b}건, ${n(store.c)}건`);
    const storeHeavy = rows["none-store-heavy/1"].byBackend;
    expect(ch6?.body[1]).toContain(
      `${n(storeHeavy.a)}건, ${n(storeHeavy.b)}건, ${n(storeHeavy.c)}건`,
    );
    expect(rows["store-remove/2"].unauthorized).toBe(0);
    expect(ch6?.note?.text).toContain(`${rows["cookie-memory/1"].p50Ms}ms`);
    expect(ch6?.note?.text).toContain(`${rows["none-store/1"].p50Ms}ms`);
  });

  it("ends every scene in the outcome its chapter describes", () => {
    for (const chapter of STORY.ko.chapters)
      expect(outcomeOf(chapter.scene), chapter.scene).not.toBe("unexpected");
  });

  it("introduces every key term in a chapter", () => {
    for (const story of [STORY.ko, STORY.en])
      for (const keyword of story.keywords)
        expect(chapterOfKeyword(story.chapters, keyword.term)).toBeGreaterThanOrEqual(0);
  });

  it("runs the same scenes in both languages", () => {
    expect(STORY.en.chapters.map((chapter) => chapter.scene)).toEqual(
      STORY.ko.chapters.map((chapter) => chapter.scene),
    );
  });
});
