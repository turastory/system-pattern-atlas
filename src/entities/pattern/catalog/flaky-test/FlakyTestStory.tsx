import { FlakyScene } from "@/entities/pattern/catalog/flaky-test/FlakyScene";
import { STORY } from "@/entities/pattern/catalog/flaky-test/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying recorded runs of the constructed flaky-test lab. */
export function FlakyTestStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <FlakyScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
