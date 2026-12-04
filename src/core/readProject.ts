// A story from outside the app (an imported file, a share link) is checked
// before anything uses or saves it. The rules live in core-rs/src/read.rs.
import type { Project } from '../models/story';
import { readProjectJson } from './rust';

/** `value` as a complete Project. Throws with a readable reason. */
export function readProject(value: unknown): Project {
  const json = JSON.stringify(value);
  if (json === undefined) throw new Error('This isn’t a NodeTale project that can be opened: the file is damaged.');
  return readProjectJson(json) as Project;
}
