import { SsiScene } from "@/entities/pattern/catalog/serializable-snapshot-isolation/SsiScene";
import { STORY } from "@/entities/pattern/catalog/serializable-snapshot-isolation/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded run. */
export function SsiStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <SsiScene params={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
