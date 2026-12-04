import { STORY } from "@/entities/pattern/catalog/two-phase-locking/story";
import { TwoPhaseLockingScene } from "@/entities/pattern/catalog/two-phase-locking/TwoPhaseLockingScene";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the model. */
export function TwoPhaseLockingStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <TwoPhaseLockingScene params={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
