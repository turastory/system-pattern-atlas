import { FlpImpossibilityScene } from "@/entities/pattern/catalog/flp-impossibility/FlpImpossibilityScene";
import { STORY } from "@/entities/pattern/catalog/flp-impossibility/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying a recorded run of the three-process model. */
export function FlpImpossibilityStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <FlpImpossibilityScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
