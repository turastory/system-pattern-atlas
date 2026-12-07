import { MicroservicesScene } from "@/entities/pattern/catalog/microservices/MicroservicesScene";
import { STORY } from "@/entities/pattern/catalog/microservices/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: the order flow in one process, split into services, and the costs. */
export function MicroservicesStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <MicroservicesScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
