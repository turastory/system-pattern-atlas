import { useLayoutEffect, useState, type RefObject } from "react";

/**
 * The rendered width of `ref`'s element, updated on resize. Stages use it to switch between a
 * wide and a narrow diagram layout instead of shrinking the text. 0 before the first layout.
 */
export function useStageWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setWidth(element.getBoundingClientRect().width);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}
