import { QueueBacklogScene } from "@/entities/pattern/catalog/queue-backlog/QueueBacklogScene";
import { STORY } from "@/entities/pattern/catalog/queue-backlog/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters, each looping one fixed run of the queue backlog model. */
export function QueueBacklogStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <QueueBacklogScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
