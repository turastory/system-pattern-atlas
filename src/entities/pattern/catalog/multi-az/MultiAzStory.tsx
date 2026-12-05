import { MultiAzScene } from "@/entities/pattern/catalog/multi-az/MultiAzScene";
import { STORY } from "@/entities/pattern/catalog/multi-az/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: three emulated Availability Zones recorded on k3s. */
export function MultiAzStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <MultiAzScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
