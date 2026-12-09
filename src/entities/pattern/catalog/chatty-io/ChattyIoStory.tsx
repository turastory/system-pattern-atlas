import { ChattyScene } from "@/entities/pattern/catalog/chatty-io/ChattyScene";
import { STORY } from "@/entities/pattern/catalog/chatty-io/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: per-item calls in a fixed-latency model, then recorded local runs. */
export function ChattyIoStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ChattyScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
