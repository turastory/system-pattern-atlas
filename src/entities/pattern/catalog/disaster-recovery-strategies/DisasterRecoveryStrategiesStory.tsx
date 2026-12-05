import { DisasterRecoveryStrategiesScene } from "@/entities/pattern/catalog/disaster-recovery-strategies/DisasterRecoveryStrategiesScene";
import { STORY } from "@/entities/pattern/catalog/disaster-recovery-strategies/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: four recovery strategies recorded on two emulated Regions. */
export function DisasterRecoveryStrategiesStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <DisasterRecoveryStrategiesScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
