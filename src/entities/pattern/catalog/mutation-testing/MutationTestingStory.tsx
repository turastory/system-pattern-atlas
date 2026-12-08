import { MutationScene } from "@/entities/pattern/catalog/mutation-testing/MutationScene";
import { STORY } from "@/entities/pattern/catalog/mutation-testing/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying a recorded StrykerJS run on the constructed cart lab. */
export function MutationTestingStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <MutationScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
