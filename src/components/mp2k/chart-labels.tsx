/** Staggered SVG labels so nearby reference lines stay readable. */
export function staggeredRefLabel(
  value: string,
  fill: string,
  dy: number,
  anchor: "start" | "middle" | "end" = "middle",
) {
  return function RefLabel(props: { viewBox?: { x?: number; y?: number } }) {
    const x = (props.viewBox?.x ?? 0) + (anchor === "start" ? 6 : anchor === "end" ? -6 : 0);
    const y = (props.viewBox?.y ?? 0) + dy;
    return (
      <text x={x} y={y} textAnchor={anchor} fill={fill} fontSize={10} fontWeight={600}>
        {value}
      </text>
    );
  };
}

/** Horizontal reference labels parked away from the left axis. */
export function offsetHRefLabel(value: string, fill: string, xFrac = 0.72) {
  return function HRefLabel(props: { viewBox?: { x?: number; y?: number; width?: number } }) {
    const vb = props.viewBox ?? {};
    const x = (vb.x ?? 0) + (vb.width ?? 0) * xFrac;
    const y = (vb.y ?? 0) - 4;
    return (
      <text x={x} y={y} textAnchor="middle" fill={fill} fontSize={10} fontWeight={600}>
        {value}
      </text>
    );
  };
}
