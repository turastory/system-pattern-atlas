import { LeakyScene } from "@/entities/pattern/catalog/leaky-abstractions/LeakyScene";
import { STORY } from "@/entities/pattern/catalog/leaky-abstractions/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: a reliable stream over a lossy link, then two recorded local runs. */
export function LeakyAbstractionsStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <LeakyScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
