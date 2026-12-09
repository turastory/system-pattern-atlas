import { NoTimeoutScene } from "@/entities/pattern/catalog/no-timeout/NoTimeoutScene";
import { STORY } from "@/entities/pattern/catalog/no-timeout/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping callers or pool workers against a hung dependency. */
export function NoTimeoutStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <NoTimeoutScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
