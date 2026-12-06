import { GoldenSignalsScene } from "@/entities/pattern/catalog/golden-signals/GoldenSignalsScene";
import { STORY } from "@/entities/pattern/catalog/golden-signals/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping a view of one recorded run with four incidents. */
export function GoldenSignalsStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <GoldenSignalsScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
