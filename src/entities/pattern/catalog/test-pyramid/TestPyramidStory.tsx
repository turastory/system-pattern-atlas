import { STORY } from "@/entities/pattern/catalog/test-pyramid/story";
import { TestPyramidScene } from "@/entities/pattern/catalog/test-pyramid/TestPyramidScene";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying a recorded run of the constructed checkout lab. */
export function TestPyramidStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <TestPyramidScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
