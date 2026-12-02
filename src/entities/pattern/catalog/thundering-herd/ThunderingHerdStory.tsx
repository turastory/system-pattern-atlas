import { HerdScene } from "@/entities/pattern/catalog/thundering-herd/HerdScene";
import { STORY } from "@/entities/pattern/catalog/thundering-herd/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the thundering herd model. */
export function ThunderingHerdStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <HerdScene run={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
