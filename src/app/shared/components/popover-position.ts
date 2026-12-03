export interface Rectangle {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
export function popoverPosition(
  anchor: Rectangle,
  panel: { width: number; height: number },
  viewport: { width: number; height: number },
) {
  const edge = 8;
  const clamp = (value: number, size: number, available: number) =>
    Math.max(edge, Math.min(value, available - size - edge));
  const below = anchor.bottom + edge;
  const above = anchor.top - panel.height - edge;
  return {
    left: clamp(anchor.right - panel.width, panel.width, viewport.width),
    top: clamp(
      below + panel.height > viewport.height - edge && above >= edge ? above : below,
      panel.height,
      viewport.height,
    ),
  };
}
