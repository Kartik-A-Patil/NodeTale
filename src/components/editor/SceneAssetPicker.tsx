import type { Project } from '../../models/story';
import { type CanvasNode, nodeAssetIds } from '../../adapters/reactFlow';
import { withAttachedAsset, withAssets } from '../../utils/nodeAssets';
import { AssetSelectorModal } from '../modals/AssetSelectorModal';

/** Attach an asset to a scene, from the node's menu. */
export function SceneAssetPicker({ project, node, setProject, updateNode, onClose }: {
  project: Project;
  node: CanvasNode;
  setProject: React.Dispatch<React.SetStateAction<Project>>;
  updateNode: (id: string, patch: Partial<CanvasNode>) => void;
  onClose: () => void;
}) {
  const current = nodeAssetIds(node.data);
  return (
    <AssetSelectorModal
      project={project}
      currentAssets={current}
      onUpload={(added) => setProject((p) => withAssets(p, added))}
      onSelect={(asset) => {
        const next = withAttachedAsset(current, asset, project.assets);
        // Height back to auto so the node grows to fit the new media.
        if (next !== current) updateNode(node.id, { style: { ...node.style, height: undefined }, data: { ...node.data, assets: next } });
        onClose();
      }}
      onClose={onClose}
    />
  );
}
