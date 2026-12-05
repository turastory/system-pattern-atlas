import { HeartbeatScene } from "@/entities/pattern/catalog/heartbeat/HeartbeatScene";
import { STORY } from "@/entities/pattern/catalog/heartbeat/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: recorded heartbeat traces replayed through a timeout and a φ detector. */
export function HeartbeatStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <HeartbeatScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
