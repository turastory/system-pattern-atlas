import { CodeReviewScene } from "@/entities/pattern/catalog/code-review/CodeReviewScene";
import { STORY } from "@/entities/pattern/catalog/code-review/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying a recorded run of the constructed refund feature. */
export function CodeReviewStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <CodeReviewScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
