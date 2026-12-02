/**
 * Temporary URLs for stored media, shared by everyone showing the same file and
 * counted, so one component letting go doesn't blank another's picture.
 */
export class BlobUrls {
  private urls = new Map<string, string>();
  private refs = new Map<string, number>();
  // Unused URLs live a little longer: the canvas unmounts nodes that scroll
  // out of view, and panning back would otherwise re-create and re-decode
  // every image (a visible flash).
  private revoking = new Map<string, ReturnType<typeof setTimeout>>();
  private static readonly GRACE_MS = 30_000;

  peek(id: string): string | null {
    return this.urls.get(id) ?? null;
  }

  /** The URL for `id`, loading it if needed; the caller must release() it. */
  async take(id: string, load: () => Promise<Blob>): Promise<string> {
    if (!this.urls.has(id)) {
      const blob = await load();
      // Another call may have filled it while we waited.
      if (!this.urls.has(id)) this.urls.set(id, URL.createObjectURL(blob));
    }
    this.refs.set(id, (this.refs.get(id) || 0) + 1);
    clearTimeout(this.revoking.get(id));
    this.revoking.delete(id);
    return this.urls.get(id)!;
  }

  release(url: string): void {
    for (const [id, cached] of this.urls) {
      if (cached !== url) continue;
      const count = (this.refs.get(id) || 1) - 1;
      this.refs.set(id, Math.max(0, count));
      // Last reference: revoke after a grace period, unless taken again.
      if (count <= 0 && !this.revoking.has(id)) {
        this.revoking.set(id, setTimeout(() => {
          this.revoking.delete(id);
          if (!this.refs.get(id)) this.drop(id);
        }, BlobUrls.GRACE_MS));
      }
      return;
    }
    // Not one of ours (any longer): revoke directly.
    URL.revokeObjectURL(url);
  }

  /** The file itself is gone. */
  drop(id: string): void {
    const url = this.urls.get(id);
    if (!url) return;
    URL.revokeObjectURL(url);
    this.urls.delete(id);
    this.refs.delete(id);
  }
}
