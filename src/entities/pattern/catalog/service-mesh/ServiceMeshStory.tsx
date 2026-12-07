import {
  MeshRunScene,
  ServiceMeshScene,
} from "@/entities/pattern/catalog/service-mesh/ServiceMeshScene";
import { STORY } from "@/entities/pattern/catalog/service-mesh/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: fixed runs of the retry model, and the recorded cost. */
export function ServiceMeshStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: chapter.scene === "run" ? <MeshRunScene /> : <ServiceMeshScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
