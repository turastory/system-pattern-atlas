import { ContinuousIntegrationScene } from "@/entities/pattern/catalog/continuous-integration/ContinuousIntegrationScene";
import { STORY } from "@/entities/pattern/catalog/continuous-integration/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying the recorded git histories of the constructed shop. */
export function ContinuousIntegrationStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ContinuousIntegrationScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
