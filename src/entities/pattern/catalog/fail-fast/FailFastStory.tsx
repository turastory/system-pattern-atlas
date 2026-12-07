import { FailFastScene } from "@/entities/pattern/catalog/fail-fast/FailFastScene";
import { STORY } from "@/entities/pattern/catalog/fail-fast/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying a recorded run of the fail-fast lab. */
export function FailFastStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <FailFastScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
