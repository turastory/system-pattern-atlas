import { RowsScene } from "@/entities/pattern/catalog/coordinated-omission/RowsScene";
import { RunScene } from "@/entities/pattern/catalog/coordinated-omission/RunScene";
import { STORY } from "@/entities/pattern/catalog/coordinated-omission/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: runs of the load-generator model, and the recorded runs. */
export function CoordinatedOmissionStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: chapter.scene === "run" ? <RunScene /> : <RowsScene rows={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
