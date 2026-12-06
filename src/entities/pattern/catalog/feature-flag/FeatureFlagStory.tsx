import { FeatureFlagScene } from "@/entities/pattern/catalog/feature-flag/FeatureFlagScene";
import { STORY } from "@/entities/pattern/catalog/feature-flag/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded run. */
export function FeatureFlagStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <FeatureFlagScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
