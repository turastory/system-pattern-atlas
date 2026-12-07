import { StickySessionScene } from "@/entities/pattern/catalog/sticky-session/StickySessionScene";
import { STORY } from "@/entities/pattern/catalog/sticky-session/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: fixed runs of the affinity model. */
export function StickySessionStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <StickySessionScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
