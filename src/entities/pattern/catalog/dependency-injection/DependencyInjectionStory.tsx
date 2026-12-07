import { DependencyInjectionScene } from "@/entities/pattern/catalog/dependency-injection/DependencyInjectionScene";
import { STORY } from "@/entities/pattern/catalog/dependency-injection/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: replays of the recorded signup runs. */
export function DependencyInjectionStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <DependencyInjectionScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
