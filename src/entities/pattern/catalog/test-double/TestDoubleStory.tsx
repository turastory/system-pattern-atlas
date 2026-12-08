import { TestDoubleScene } from "@/entities/pattern/catalog/test-double/TestDoubleScene";
import { STORY } from "@/entities/pattern/catalog/test-double/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying a recorded run of the constructed wallet lab. */
export function TestDoubleStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <TestDoubleScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
