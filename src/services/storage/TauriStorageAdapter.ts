// The desktop app: stories and media are files, read and written by the Rust
// side (src-tauri/src/store.rs). Media reaches the page as temporary URLs, as on
// the web: the webview can't play audio or video from a custom address on Linux.
import { invoke } from '@tauri-apps/api/core';
import { Project, ProjectSummary } from '../../models/story';
import { buildProjectSummary } from '../../utils/projectSummary';
import { BlobUrls } from './blobUrls';
import { FileOrBlob, StorageAdapter } from './StorageAdapter';

const EXTENSIONS: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime',
};

// ponytail: trusts the shape of what the app itself wrote.
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
const parse = <T>(text: string): T | null => {
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
};

export class TauriStorageAdapter implements StorageAdapter {
  private urls = new BlobUrls();
  /** Changes to the dashboard list run one after another, none overwriting another. */
  private listing: Promise<unknown> = Promise.resolve();

  constructor(private call: typeof invoke = invoke) {}

  async saveAsset(file: FileOrBlob, preferredId?: string): Promise<string> {
    const id = preferredId || crypto.randomUUID();
    const name = file instanceof File ? file.name : '';
    const mime = file.type || EXTENSIONS[name.split('.').pop()?.toLowerCase() ?? ''] || 'application/octet-stream';
    await this.call('save_asset', new Uint8Array(await file.arrayBuffer()), {
      headers: { id: encodeURIComponent(id), mime: encodeURIComponent(mime) },
    });
    return id;
  }

  async getAssetData(id: string): Promise<Blob> {
    const [bytes, type] = await Promise.all([this.call<ArrayBuffer>('read_asset', { id }), this.call<string>('asset_type', { id })]);
    return new Blob([bytes], { type });
  }

  loadAsset(id: string): Promise<string> {
    return this.urls.take(id, () => this.getAssetData(id));
  }

  peekAssetUrl(id: string): string | null {
    return this.urls.peek(id);
  }

  releaseAssetUrl(url: string): void {
    this.urls.release(url);
  }

  async deleteAsset(id: string): Promise<void> {
    await this.call('delete_asset', { id });
    this.urls.drop(id);
  }

  async saveProject(project: Project): Promise<void> {
    // Stamped here, so every save path gets a consistent modifiedAt.
    const stamped: Project = { ...project, modifiedAt: Date.now() };
    await this.call('save_project', { id: stamped.id, json: JSON.stringify(stamped) });
    // The story is saved; the list is only a convenience, so its failing mustn't
    // look like the save failing.
    await this.relist((all) => [...all.filter((s) => s.id !== stamped.id), buildProjectSummary(stamped)])
      .catch((err: unknown) => console.error('Failed to update the story list', err));
  }

  async loadProject(idOrName: string): Promise<Project | null> {
    const text = await this.call<string | null>('load_project', { id: idOrName });
    return text ? parse<Project>(text) : null;
  }

  async getAllProjects(): Promise<Project[]> {
    return (await this.call<string[]>('all_projects')).flatMap((text) => parse<Project>(text) ?? []);
  }

  async getProjectSummaries(): Promise<ProjectSummary[]> {
    await this.listing;
    const listed = await this.summaries();
    if (listed.length && listed.every((s) => s.stats)) return listed;
    // No list yet, or one from before it held statistics: build it from the stories.
    const rebuilt = (await this.getAllProjects()).map((p) => buildProjectSummary(p));
    if (rebuilt.length) await this.relist(() => rebuilt).catch(() => {});
    return rebuilt;
  }

  async deleteProject(id: string): Promise<void> {
    await this.call('delete_project', { id });
    await this.relist((all) => all.filter((s) => s.id !== id));
  }

  async migrate(): Promise<void> {
    // The files are already in their current shape.
  }

  private async summaries(): Promise<ProjectSummary[]> {
    return parse<ProjectSummary[]>(await this.call<string>('load_summaries')) ?? [];
  }

  private relist(change: (all: ProjectSummary[]) => ProjectSummary[]): Promise<void> {
    const next = this.listing.then(async () => this.call<undefined>('save_summaries', { json: JSON.stringify(change(await this.summaries())) }));
    this.listing = next.catch(() => {});
    return next;
  }
}
