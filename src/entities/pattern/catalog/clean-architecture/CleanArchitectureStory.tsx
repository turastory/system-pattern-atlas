import { CleanArchitectureScene } from "@/entities/pattern/catalog/clean-architecture/CleanArchitectureScene";
import { STORY } from "@/entities/pattern/catalog/clean-architecture/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded run. */
export function CleanArchitectureStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <CleanArchitectureScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
