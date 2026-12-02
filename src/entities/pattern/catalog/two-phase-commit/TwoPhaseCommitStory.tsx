import { STORY } from "@/entities/pattern/catalog/two-phase-commit/story";
import { TwoPhaseCommitScene } from "@/entities/pattern/catalog/two-phase-commit/TwoPhaseCommitScene";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the two-phase commit model. */
export function TwoPhaseCommitStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <TwoPhaseCommitScene params={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
