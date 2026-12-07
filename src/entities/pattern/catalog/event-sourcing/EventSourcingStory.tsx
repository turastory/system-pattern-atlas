import { EventSourcingScene } from "@/entities/pattern/catalog/event-sourcing/EventSourcingScene";
import { STORY } from "@/entities/pattern/catalog/event-sourcing/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: fixed runs of the event store model. */
export function EventSourcingStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <EventSourcingScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
