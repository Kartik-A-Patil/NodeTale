import type { Asset } from '../models/story';
import { getStorageAdapter } from './storage';

/** Saves files to storage and returns them as assets (not yet in the project). */
export async function uploadAssets(files: Iterable<File>): Promise<Asset[]> {
  const adapter = getStorageAdapter();
  const assets: Asset[] = [];
  for (const file of files) {
    try {
      const id = await adapter.saveAsset(file);
      const type = file.type.startsWith('audio/') ? 'audio' : file.type.startsWith('video/') ? 'video' : 'image';
      assets.push({ id, name: file.name || `Pasted ${type}`, type, url: '', parentId: null });
    } catch (error) {
      console.error(`Failed to save ${file.name}`, error);
    }
  }
  return assets;
}
