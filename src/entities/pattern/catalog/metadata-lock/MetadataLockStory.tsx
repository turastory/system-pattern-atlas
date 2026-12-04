import { MetadataLockScene } from "@/entities/pattern/catalog/metadata-lock/MetadataLockScene";
import { STORY } from "@/entities/pattern/catalog/metadata-lock/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one recorded run. */
export function MetadataLockStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <MetadataLockScene params={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
