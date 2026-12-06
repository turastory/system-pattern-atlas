import { RedMethodScene } from "@/entities/pattern/catalog/red-method/RedMethodScene";
import { STORY } from "@/entities/pattern/catalog/red-method/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying one view of the recorded incident run. */
export function RedMethodStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <RedMethodScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
