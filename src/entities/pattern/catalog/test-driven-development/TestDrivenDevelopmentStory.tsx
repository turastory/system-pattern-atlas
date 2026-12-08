import { STORY } from "@/entities/pattern/catalog/test-driven-development/story";
import { TestDrivenDevelopmentScene } from "@/entities/pattern/catalog/test-driven-development/TestDrivenDevelopmentScene";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying recorded runs of the constructed bowling kata. */
export function TestDrivenDevelopmentStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <TestDrivenDevelopmentScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
