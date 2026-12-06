export type AnchorRect = { top: number; left: number; right: number; bottom: number };
export type Viewport = { width: number; height: number };
export type PanelBox = { top: number; left: number; width: number; height: number };

export type PlacePanelOptions = {
  maxWidth: number;
  maxHeight: number;
  gap?: number;
  margin?: number;
  minHeight?: number;
  /**
   * Dock the panel's right edge to the viewport's right margin instead of
   * aligning it to the anchor's right edge. The AI chat trigger is the
   * first of three header icons, so anchor-alignment left the panel
   * floating mid-screen; docked, it hugs the right edge at any width.
   */
  alignRight?: boolean;
};

export function placePanel(
  anchor: AnchorRect,
  viewport: Viewport,
  options: PlacePanelOptions,
): PanelBox {
  const { maxWidth, maxHeight, gap = 8, margin = 12, minHeight = 280 } = options;

  const width = Math.min(maxWidth, viewport.width - margin * 2);
  const left = options.alignRight
    ? Math.max(viewport.width - width - margin, margin)
    : Math.min(
        Math.max(anchor.right - width, margin),
        Math.max(viewport.width - width - margin, margin),
      );
  const top = anchor.bottom + gap;
  const height = Math.max(
    minHeight,
    Math.min(maxHeight, viewport.height - top - margin),
  );

  return { top, left, width, height };
}