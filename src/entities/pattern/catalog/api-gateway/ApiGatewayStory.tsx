import { ApiGatewayScene } from "@/entities/pattern/catalog/api-gateway/ApiGatewayScene";
import { STORY } from "@/entities/pattern/catalog/api-gateway/story";
import { StoryChapters } from "@/entities/pattern/ui/StoryChapters";
import { useLocale } from "@/shared/i18n/locale";

/** The entry as chapters: fixed runs of the gateway model. */
export function ApiGatewayStory() {
  const story = STORY[useLocale()];
  const chapters = story.chapters.map((chapter) => ({
    ...chapter,
    scene: <ApiGatewayScene scene={chapter.scene} />,
  }));
  return <StoryChapters chapters={chapters} keywords={story.keywords} />;
}
