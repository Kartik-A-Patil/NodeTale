import type { ReactNode } from 'react';
import type { Asset } from '../../models/story';
import { AssetPreview } from '../AssetPreview';

interface ZoomedOutProps {
  title: string;
  /** Shown further out (mid zoom) only: far out is titles and lines. */
  status?: ReactNode;
  picture?: Asset;
}

/** What a node shows when zoomed out (see "Detail by zoom" in index.css). It
 *  lies over the card, which keeps its place, so a node's size never changes.
 *  Its parent needs the nt-lod-host class. */
export function ZoomedOut({ title, status, picture }: ZoomedOutProps) {
  return (
    <div className="nt-lod" aria-hidden>
      {picture && (
        <div className="nt-lod-picture">
          <AssetPreview asset={picture} className="h-full w-full" imgClassName="h-full w-full object-cover" />
        </div>
      )}
      <div className="nt-lod-title">{title}</div>
      {status && <div className="nt-lod-status">{status}</div>}
    </div>
  );
}
