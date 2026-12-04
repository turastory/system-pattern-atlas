import { PartitionOrderingScene } from "@/entities/pattern/catalog/partition-ordering/PartitionOrderingScene";
import { STORY } from "@/entities/pattern/catalog/partition-ordering/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the ordering model. */
export function PartitionOrderingStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: (
      <PartitionOrderingScene
        params={chapter.scene.params}
        showWaiting={chapter.scene.showWaiting ?? false}
      />
    ),
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
