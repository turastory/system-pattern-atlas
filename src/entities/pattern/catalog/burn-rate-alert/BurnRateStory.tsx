import { BurnRateScene } from "@/entities/pattern/catalog/burn-rate-alert/BurnRateScene";
import { STORY } from "@/entities/pattern/catalog/burn-rate-alert/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping a view of one recorded run of four alert strategies. */
export function BurnRateStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <BurnRateScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
