import { BoundedContextScene } from "@/entities/pattern/catalog/bounded-context/BoundedContextScene";
import { STORY } from "@/entities/pattern/catalog/bounded-context/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each replaying a recorded compiler run. */
export function BoundedContextStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <BoundedContextScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
