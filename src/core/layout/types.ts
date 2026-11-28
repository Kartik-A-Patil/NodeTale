export interface Box {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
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
