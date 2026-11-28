export interface Box {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Extra room kept above, e.g. for a section's title. */
  headroom?: number;
}

export type Positions = Map<string, { x: number; y: number }>;

export interface Link {
  source: string;
  target: string;
  /** Room to leave for the connection's label. */
  labelWidth?: number;
  sourceType?: string;
}

export type Direction = 'LR' | 'TB';
export type Spacing = 'compact' | 'normal' | 'roomy';

export type ArrowDirection = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

/** A node on a board. x/y are relative to its parent section, as reactflow stores them. */
export interface Item extends Box {
  type: string;
  parentId?: string;
}

export interface LayoutResult {
  /** Only the items that move. */
  positions: Positions;
  /** Only the sections whose size changes. */
  sizes: Map<string, { width: number; height: number }>;
  /** Which corner each attached annotation's arrow belongs on. */
  arrows: Map<string, ArrowDirection>;
}

export interface BoardOptions {
  direction: Direction;
  spacing: Spacing;
  startId?: string | null;
  /** Tidy just these; everything else stays unless it would be covered. */
  only?: Set<string>;
}
