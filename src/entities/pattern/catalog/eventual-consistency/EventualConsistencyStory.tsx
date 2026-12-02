import { EventualConsistencyScene } from "@/entities/pattern/catalog/eventual-consistency/EventualConsistencyScene";
import { STORY } from "@/entities/pattern/catalog/eventual-consistency/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the replication model. */
export function EventualConsistencyStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <EventualConsistencyScene params={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
