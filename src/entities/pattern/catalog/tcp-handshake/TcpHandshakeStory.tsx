import {
  HandshakeScene,
  QueueScene,
  ReuseScene,
  SynScene,
  TimeWaitScene,
} from "@/entities/pattern/catalog/tcp-handshake/TcpHandshakeScene";
import { STORY, type SceneId } from "@/entities/pattern/catalog/tcp-handshake/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

const SCENES: Record<SceneId, () => React.JSX.Element> = {
  handshake: HandshakeScene,
  reuse: ReuseScene,
  timeWait: TimeWaitScene,
  queue: QueueScene,
  syn: SynScene,
};

/** The entry as chapters: model timelines and the recorded run. */
export function TcpHandshakeStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => {
    const Scene = SCENES[chapter.scene];
    return { ...chapter, scene: <Scene /> };
  });
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
