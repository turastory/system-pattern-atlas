import { createElement, useEffect, useState, type ComponentType } from "react";

import type { PreviewLoader } from "@/entities/pattern/model/pattern";
import { useMessages } from "@/shared/i18n/messages";
import { SimStage } from "@/shared/sim/transport";

export type PatternPreviewProps =
  | { readonly Preview: ComponentType; readonly loadPreview?: never }
  | { readonly loadPreview: PreviewLoader; readonly Preview?: never };

/**
 * Components already loaded on this visit. Coming back to a page renders them on the first pass,
 * so the page has its full height when the router restores the scroll position.
 */
const loadedComponents = new Map<PreviewLoader, ComponentType>();

export function usePreviewComponent(
  Preview: ComponentType | undefined,
  loadPreview: PreviewLoader | undefined,
): ComponentType | null {
  const [loaded, setLoaded] = useState<{
    loadPreview: PreviewLoader;
    Component: ComponentType;
  } | null>(() => {
    const Component = loadPreview ? loadedComponents.get(loadPreview) : undefined;
    return loadPreview && Component ? { loadPreview, Component } : null;
  });

  useEffect(() => {
    if (!loadPreview || loadedComponents.has(loadPreview)) return;
    let cancelled = false;
    loadPreview().then((Component) => {
      loadedComponents.set(loadPreview, Component);
      if (!cancelled) setLoaded({ loadPreview, Component });
    });
    return () => {
      cancelled = true;
    };
  }, [loadPreview]);

  if (Preview) return Preview;
  if (loaded && loaded.loadPreview === loadPreview) return loaded.Component;
  return (loadPreview && loadedComponents.get(loadPreview)) ?? null;
}

/**
 * The simulation stage: one light surface across the full width, ruled top and bottom, with
 * the transport row (play, step, speed, clock, start over) on top and the demo under it. It
 * stays light in both site themes. Start over remounts the demo. The minimum height applies
 * only while the demo loads, so the page doesn't jump and a short demo leaves no empty band.
 */
export function PatternPreview({ Preview, loadPreview }: PatternPreviewProps) {
  const messages = useMessages();
  const [resetKey, setResetKey] = useState(0);
  const component = usePreviewComponent(Preview, loadPreview);

  return (
    <div
      className={`${component ? "" : "min-h-preview "}border-y border-rule bg-stage px-2 pt-1 pb-5 text-stage-ink sm:px-4`}
    >
      {messages.detail.demoLanguageNote ? (
        <p className="px-2 pt-2 text-caption text-stage-muted">
          {messages.detail.demoLanguageNote}
        </p>
      ) : null}
      <SimStage onReset={() => setResetKey((key) => key + 1)}>
        <div aria-busy={component === null} className="grid justify-items-center">
          {component ? createElement(component, { key: resetKey }) : null}
        </div>
      </SimStage>
    </div>
  );
}
