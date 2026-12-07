import { STORY } from "@/entities/pattern/catalog/tls-handshake/story";
import {
  RunScene,
  SequenceScene,
} from "@/entities/pattern/catalog/tls-handshake/TlsHandshakeScene";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: model sequence diagrams and the recorded run. */
export function TlsHandshakeStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: chapter.scene === "run" ? <RunScene /> : <SequenceScene id={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
