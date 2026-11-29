// The line you drag when connecting or reconnecting. The loose end follows the
// pointer with a little give; over a node it springs onto the exact spot, and
// the shape, the connection will have, so letting go changes nothing.
import { useLayoutEffect, useRef } from 'react';
import { ConnectionLineComponentProps, Position, useStore } from 'reactflow';
import gsap from 'gsap';
import { arrowPath, connectionCurve, Curve, linePath, split } from '../../core/canvas/curve';
import { getEdgeParams } from '../../utils/EdgeUtils';
import { dotCentre, hasDots, measuredDots } from './handleDots';

export function ConnectionLine({ fromNode, fromHandle, fromX: handleX, fromY: handleY, fromPosition, toX, toY, toPosition, connectionStatus }: ConnectionLineComponentProps) {
  // From the middle of a node's dot, as the finished line does.
  const dot = hasDots(fromNode?.type) ? dotCentre(fromNode && measuredDots(fromNode), fromHandle?.id, true) : undefined;
  const fromX = dot ? (fromNode!.positionAbsolute?.x ?? 0) + dot.x : handleX;
  const fromY = dot ? (fromNode!.positionAbsolute?.y ?? 0) + dot.y : handleY;
  const over = useStore((s) => (s.connectionEndHandle ? s.nodeInternals.get(s.connectionEndHandle.nodeId) : undefined));
  const snapped = connectionStatus === 'valid' && !!over && !!fromNode && over.id !== fromNode.id;

  const around = hasDots(fromNode?.type)
    ? { top: fromNode!.positionAbsolute?.y ?? 0, bottom: (fromNode!.positionAbsolute?.y ?? 0) + (fromNode!.height ?? 0) }
    : undefined;
  let goal: Curve;
  if (snapped) {
    const box = (n: NonNullable<typeof over>) => ({ x: n.positionAbsolute?.x ?? 0, y: n.positionAbsolute?.y ?? 0, width: n.width ?? 0, height: n.height ?? 0 });
    // A branch leaves from its own row; everything else floats to the side facing the target.
    const fixed = hasDots(fromNode!.type) ? { x: fromX, y: fromY, position: Position.Right } : undefined;
    const p = getEdgeParams(box(fromNode!), box(over!), fixed);
    goal = connectionCurve(p.sx, p.sy, p.sourcePos, p.tx, p.ty, p.targetPos, around);
  } else goal = connectionCurve(fromX, fromY, fromPosition, toX, toY, toPosition, around);

  const line = useRef<SVGPathElement>(null);
  const arrow = useRef<SVGPathElement>(null);
  const now = useRef<Record<number, number> | null>(null);
  const wasSnapped = useRef(false);
  // Always two curves while dragging, so it can ease between any two shapes.
  const points = split(goal);
  const key = points.join();

  useLayoutEffect(() => {
    const draw = () => {
      const c = points.map((_, i) => now.current![i]);
      line.current?.setAttribute('d', linePath(c));
      arrow.current?.setAttribute('d', arrowPath(c));
    };
    const level = document.documentElement.dataset.motion;
    const target = Object.fromEntries(points.map((v, i) => [i, v])) as Record<number, number>;
    const jumped = wasSnapped.current !== snapped;
    wasSnapped.current = snapped;
    if (!now.current || level !== 'full') {
      now.current = target;
      draw();
      return;
    }
    gsap.to(now.current, {
      ...target,
      duration: jumped ? 0.32 : 0.14,
      ease: jumped && snapped ? 'back.out(1.6)' : 'power2.out',
      overwrite: true,
      onUpdate: draw,
    });
    if (jumped && snapped && arrow.current) {
      gsap.fromTo(arrow.current, { scale: 1.9, transformOrigin: '50% 50%' }, { scale: 1, duration: 0.34, ease: 'back.out(2)', overwrite: 'auto' });
    }
    // `key` stands for the numbers of `points`.
  }, [key, snapped]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => () => { if (now.current) gsap.killTweensOf(now.current); }, []);

  const colour = snapped ? 'oklch(var(--nt-accent))' : connectionStatus === 'invalid' ? 'oklch(var(--nt-danger))' : 'oklch(var(--nt-ink-2))';
  return (
    <g className="nt-connection" data-snapped={snapped || undefined}>
      <path ref={line} fill="none" stroke={colour} strokeWidth={2} strokeLinecap="round" strokeDasharray={snapped ? undefined : '7 5'} className={snapped ? undefined : 'nt-connection-flow'} />
      <path ref={arrow} fill={colour} />
      <circle cx={fromX} cy={fromY} r={4} fill={colour} />
    </g>
  );
}
