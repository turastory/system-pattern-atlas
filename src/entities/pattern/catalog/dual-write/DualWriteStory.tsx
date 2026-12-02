import { DualWriteScene } from "@/entities/pattern/catalog/dual-write/DualWriteScene";
import { STORY } from "@/entities/pattern/catalog/dual-write/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the dual-write model. */
export function DualWriteStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <DualWriteScene params={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
