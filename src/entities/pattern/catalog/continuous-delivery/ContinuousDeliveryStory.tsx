import { ContinuousDeliveryScene } from "@/entities/pattern/catalog/continuous-delivery/ContinuousDeliveryScene";
import { STORY } from "@/entities/pattern/catalog/continuous-delivery/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping recorded runs of a local deployment pipeline. */
export function ContinuousDeliveryStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ContinuousDeliveryScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
