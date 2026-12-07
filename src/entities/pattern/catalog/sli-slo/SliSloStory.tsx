import { SliSloScene } from "@/entities/pattern/catalog/sli-slo/SliSloScene";
import { STORY } from "@/entities/pattern/catalog/sli-slo/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping a view of the recorded run or the 60-day model. */
export function SliSloStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <SliSloScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
