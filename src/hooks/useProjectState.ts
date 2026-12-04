import { useState, useEffect, useRef, useCallback } from 'react';
import { NodeData, Project } from '../models/story';
import { CanvasNode, CanvasEdge } from '../adapters/reactFlow';
import { INITIAL_PROJECT } from '../constants';
import { saveProject, loadProject } from '../services/storageService';
import { upgradeToPortals } from '../services/backups';
import { liveSession } from '../services/liveSession';
import { withDefaultZIndex } from '../core/nodes/nodeRegistry';
import { computeBoardHash, hashString } from '../utils/contentHash';
import { toCanvasEdge, toCanvasNode, toStoryEdge, toStoryNode } from '../adapters/reactFlow';

const isDev = import.meta.env.DEV;

// Logic nodes have no resize grip: they always fit their rows, so a size they
// carry is a stale measurement (which left edges pointing inside the node).
const FITS_CONTENT = new Set(['conditionNode', 'setNode', 'jumpNode']);

const normalizeNodeDimensions = (node: CanvasNode): CanvasNode => {
  if (FITS_CONTENT.has(node.type ?? '')) {
    const { width: _w, height: _h, ...style } = node.style ?? {};
    return { ...node, width: undefined, height: undefined, style };
  }
  const style: Record<string, unknown> = { ...node.style };
  const hasWidth = typeof node.width === 'number';
  const hasHeight = typeof node.height === 'number';
  const styleHasWidth = typeof style.width === 'number';
  const styleHasHeight = typeof style.height === 'number';

  if (hasWidth && !styleHasWidth) style.width = node.width;
  // A scene fits its text: only a height set with the resize grip (kept in
  // style.height) holds it, never one measured on a past save.
  if (hasHeight && !styleHasHeight && node.type !== 'elementNode') style.height = node.height;

  const z = node.zIndex ?? style.zIndex;
  if (typeof z === 'number') style.zIndex = z;

  return { ...node, ...(Object.keys(style).length ? { style } : {}) };
};

// Saves from before EditorContext copied the project's variables/assets into
// every node's data; drop those copies when such a board is loaded.
const stripContext = (nodes: CanvasNode[]): CanvasNode[] =>
  nodes.map(n => {
    if (!n.data || !('variables' in n.data || 'projectAssets' in n.data)) return n;
    const { variables: _v, projectAssets: _a, ...data } = n.data as NodeData & { variables?: unknown; projectAssets?: unknown };
    return { ...n, data };
  });

// Labels used to be opt-in (data.labelEnabled) and always custom text. Every
// edge now always shows a label, computed automatically unless a custom one
// was set — carry forward any custom text a saved edge already had as
// 'manual', so older projects don't lose it; an edge that never had a label
// just starts on 'auto' like a fresh one.
export const migrateEdgeLabel = (e: CanvasEdge): CanvasEdge => {
  if (e.data?.labelEnabled === undefined) return e;
  const keepCustom = e.data.labelEnabled && !!e.label;
  const { labelEnabled: _labelEnabled, ...restData } = e.data;
  return { ...e, label: keepCustom ? e.label : '', data: { ...restData, manualLabel: keepCustom } };
};

// Brings a stored board up to what the editor expects, once at load (these used
// to be enforced by per-node mount effects and a forever-running edge effect).
const normalizeBoard = (nodes: Project['boards'][number]['nodes'], edges: Project['boards'][number]['edges']): { nodes: CanvasNode[]; edges: CanvasEdge[] } => ({
  nodes: stripContext(nodes.map(toCanvasNode)).map(n => normalizeNodeDimensions(withDefaultZIndex(n))),
  edges: edges.map(toCanvasEdge).map(migrateEdgeLabel),
});

const projectMetaHash = (project: Project): string =>
  hashString(JSON.stringify({
    name: project.name,
    variables: project.variables,
    assets: project.assets,
    folders: project.folders,
    coverImage: project.coverImage,
    simulationPresets: project.simulationPresets,
    // Board names, order and folders, and nodes arriving on a board that isn't
    // open (the open one is hashed from the canvas).
    boards: project.boards.map((b) => [b.id, b.name, b.folder, b.id === project.activeBoardId ? 0 : `${b.nodes.length}:${b.edges.length}`]),
  }));

const computeDirtyHash = (nodes: CanvasNode[], edges: CanvasEdge[], project: Project): string =>
  `${computeBoardHash(nodes, edges)}::${projectMetaHash(project)}`;

export function useProjectState(
    nodes: CanvasNode[],
    edges: CanvasEdge[],
    setNodes: (nodes: CanvasNode[] | ((nds: CanvasNode[]) => CanvasNode[])) => void,
    setEdges: (edges: CanvasEdge[] | ((eds: CanvasEdge[]) => CanvasEdge[])) => void,
    projectIdOrName?: string
) {
  const [project, setProject] = useState<Project>(INITIAL_PROJECT);
  const [isInitializing, setIsInitializing] = useState(true);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);

  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  const prevActiveBoardIdRef = useRef<string | null>(null);
  const hasLoadedInitialDataRef = useRef(false);
  const [notFound, setNotFound] = useState(false);
  const lastSavedHashRef = useRef<string>('');
  /** What loading converted, to tell the author once. */
  const [upgraded, setUpgraded] = useState<string | null>(null);

  useEffect(() => { nodesRef.current = nodes; }, [nodes]);
  useEffect(() => { edgesRef.current = edges; }, [edges]);

  useEffect(() => {
    const load = async () => {
      if (!projectIdOrName) {
          setIsInitializing(false);
          return;
      }

      try {
        if (isDev) console.log('[useProjectState] Loading project:', projectIdOrName);
        let savedProject = await loadProject(projectIdOrName);
        // A guest's copy mirrors the host's story; only its owner converts it.
        const session = liveSession.get();
        if (savedProject && !(session?.role === 'guest' && session.projectId === savedProject.id)) {
          try {
            const upgrade = await upgradeToPortals(savedProject);
            if (upgrade) {
              savedProject = upgrade.project;
              setUpgraded(`${upgrade.converted === 1 ? '1 Jump node is now a portal' : `${upgrade.converted} Jump nodes are now portals`}. The story as it was is saved as “${upgrade.backupName}”.`);
            }
          } catch (error) {
            console.error('[useProjectState] ✗ Could not back up, so jumps were left as they are:', error);
          }
        }
        if (savedProject) {
          if (isDev) console.log('[useProjectState] ✓ Project loaded:', savedProject.name);
          setProject(savedProject);

          const activeBoard = savedProject.boards.find(b => b.id === savedProject.activeBoardId) || savedProject.boards[0];
          if (activeBoard) {
            const board = normalizeBoard(activeBoard.nodes, activeBoard.edges);
            setNodes(board.nodes);
            setEdges(board.edges);
            hasLoadedInitialDataRef.current = true;
            lastSavedHashRef.current = computeDirtyHash(board.nodes, board.edges, savedProject);
          }
          prevActiveBoardIdRef.current = savedProject.activeBoardId;
        } else {
            // A link to a story that isn't here (wrong, or deleted): the
            // editor shows "not found" rather than an empty starter story.
            setNotFound(true);
        }
      } catch (error) {
        console.error('[useProjectState] ✗ Failed to load project:', error);
      } finally {
        setIsInitializing(false);
      }
    };
    void load();
  }, [projectIdOrName, setNodes, setEdges]);

  useEffect(() => {
    if (isInitializing) return;

    if (prevActiveBoardIdRef.current === null) {
      return;
    }

    if (prevActiveBoardIdRef.current !== project.activeBoardId) {
        const oldBoardId = prevActiveBoardIdRef.current;
        const nodesToSave = nodesRef.current;
        const edgesToSave = edgesRef.current;

        setProject(prev => {
            const boardIndex = prev.boards.findIndex(b => b.id === oldBoardId);
            // The board being left was deleted: nothing to carry over, but the deletion must be saved.
            if (boardIndex === -1) {
              void saveProject(prev);
              return prev;
            }

            const newBoards = [...prev.boards];
            newBoards[boardIndex] = {
                ...newBoards[boardIndex],
                nodes: nodesToSave.map(n => toStoryNode(n)),
                edges: edgesToSave.map(toStoryEdge)
            };

            const newProject = { ...prev, boards: newBoards };
            void saveProject(newProject);
            return newProject;
        });

        const activeBoard = project.boards.find(b => b.id === project.activeBoardId) || project.boards[0];
        if (activeBoard) {
          const board = normalizeBoard(activeBoard.nodes, activeBoard.edges);
          setNodes(board.nodes);
          setEdges(board.edges);
          lastSavedHashRef.current = computeDirtyHash(board.nodes, board.edges, project);
        }

        prevActiveBoardIdRef.current = project.activeBoardId;
    }

  }, [project, isInitializing, setNodes, setEdges]);

  useEffect(() => {
    if (isInitializing) return;
    if (!hasLoadedInitialDataRef.current) return;

    // Dirty check lives inside the debounce: hashing the board on every drag
    // frame / keystroke was measurable, and only the settled state matters.
    const timeoutId = setTimeout(() => {
      const nodesToSave = nodesRef.current;
      const edgesToSave = edgesRef.current;
      if (computeDirtyHash(nodesToSave, edgesToSave, project) === lastSavedHashRef.current) return;

      setProject(prev => {
          const boardIndex = prev.boards.findIndex(b => b.id === prev.activeBoardId);
          if (boardIndex === -1) return prev;

          const newBoards = [...prev.boards];
          newBoards[boardIndex] = {
              ...newBoards[boardIndex],
              nodes: nodesToSave.map(n => toStoryNode(n)),
              edges: edgesToSave.map(toStoryEdge)
          };

          const newProject = { ...prev, boards: newBoards };

          // Set before the async save resolves, or this effect re-runs (its
          // own setProject call changes the `project` dependency) against a
          // still-stale ref and schedules a redundant duplicate save.
          lastSavedHashRef.current = computeDirtyHash(nodesToSave, edgesToSave, newProject);

          saveProject(newProject).then(() => {
            setLastSaved(new Date());
          }).catch((err: unknown) => {
            console.error('[useProjectState] ✗ Auto-save failed:', err);
          });

          return newProject;
      });
    }, 2500);

    return () => clearTimeout(timeoutId);
  }, [nodes, edges, project, isInitializing]);

  const saveNow = useCallback(() => {
    if (isInitializing) return;
    const nodesToSave = nodesRef.current;
    const edgesToSave = edgesRef.current;

    setProject(prev => {
        const boardIndex = prev.boards.findIndex(b => b.id === prev.activeBoardId);
        if (boardIndex === -1) return prev;

        const newBoards = [...prev.boards];
        newBoards[boardIndex] = {
            ...newBoards[boardIndex],
            nodes: nodesToSave.map(n => toStoryNode(n)),
            edges: edgesToSave.map(toStoryEdge)
        };

        const newProject = { ...prev, boards: newBoards };
        lastSavedHashRef.current = computeDirtyHash(nodesToSave, edgesToSave, newProject);
        saveProject(newProject).then(() => {
          setLastSaved(new Date());
        }).catch((e: unknown) => console.error('[useProjectState] ✗ Manual save failed:', e));
        return newProject;
    });
  }, [isInitializing]);
  // The project with the active board replaced by the live canvas. `project`
  // itself only picks up canvas edits on autosave (2.5s later), so anything
  // reading it on demand (Play, Export) must use this instead.
  const projectRef = useRef(project);
  projectRef.current = project;
  const getLiveProject = useCallback((): Project => {
    const current = projectRef.current;
    return {
      ...current,
      boards: current.boards.map(b =>
        b.id === current.activeBoardId ? {
          ...b,
          nodes: nodesRef.current.map(n => toStoryNode(n)),
          edges: edgesRef.current.map(toStoryEdge),
        } : b
      ),
    };
  }, []);

  return { project, setProject, isInitializing, notFound, lastSaved, saveNow, getLiveProject, upgraded };
}
