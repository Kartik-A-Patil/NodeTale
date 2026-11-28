import React, { useState, useRef } from 'react';
import { getStorageAdapter } from '../../services/storage';
import { Project, Asset, Folder } from '../../models/story';
import { 
  Folder as FolderIcon,
  FolderOpen,
  Upload,
  FileVideo,
  FileAudio,
  Image as ImageIcon,
  ChevronRight,
  ChevronDown,
  Trash
} from 'lucide-react';
import { PanelBar, PanelEmpty } from '../ui/panel';
import { toolButton } from '../editor/editorStyles';

const row = 'group flex min-h-8 cursor-pointer items-center rounded-md pr-1 text-sm text-nt-ink-2 hover:bg-nt-raised/60 hover:text-nt-ink';
const nameInput = 'h-7 min-w-0 flex-1 rounded-md border border-nt-line-strong bg-nt-bg px-2 text-sm text-nt-ink outline-none focus-visible:border-nt-focus';
// Shown on hover or focus; always where there's no hovering to do.
const deleteButton = `${toolButton} h-7 min-w-7 opacity-0 hover:text-nt-danger focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100 max-[699px]:opacity-100`;

interface AssetsListProps {
  project: Project;
  setProject: React.Dispatch<React.SetStateAction<Project>>;
}

export const AssetsList: React.FC<AssetsListProps> = ({ project, setProject }) => {
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [draggedItem, setDraggedItem] = useState<{type: 'asset' | 'folder', id: string} | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleRename = (id: string, newName: string, type: 'folder' | 'asset') => {
    if (!newName.trim()) {
        setEditingId(null);
        return;
    }
    
    if (type === 'folder') {
      setProject(prev => ({
        ...prev,
        folders: prev.folders.map(f => f.id === id ? { ...f, name: newName } : f)
      }));
    } else if (type === 'asset') {
      setProject(prev => ({
        ...prev,
        assets: prev.assets.map(a => a.id === id ? { ...a, name: newName } : a)
      }));
    }
    setEditingId(null);
  };

  const handleDelete = (type: 'folder' | 'asset', id: string) => {
    if (type === 'asset') {
      setProject(prev => ({
        ...prev,
        assets: prev.assets.filter(a => a.id !== id)
      }));
    } else if (type === 'folder') {
      const getDescendants = (folderId: string): string[] => {
        const children = (project.folders || []).filter(f => f.parentId === folderId).map(f => f.id);
        const assets = project.assets.filter(a => a.parentId === folderId).map(a => a.id);
        const all = [...children, ...assets];
        children.forEach(child => all.push(...getDescendants(child)));
        return all;
      };
      const descendants = getDescendants(id);
      setProject(prev => ({
        ...prev,
        folders: (prev.folders || []).filter(f => f.id !== id && !descendants.includes(f.id)),
        assets: prev.assets.filter(a => !descendants.includes(a.id))
      }));
    }
    setEditingId(null); // Cancel editing if deleting
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (!files || files.length === 0) return;

      const newAssets: Asset[] = [];
      const adapter = getStorageAdapter();

      for (let i = 0; i < files.length; i++) {
          const file = files[i];
          
          try {
              // Save to storage adapter (returns ID)
              const assetId = await adapter.saveAsset(file);

              let type: 'image' | 'audio' | 'video' = 'image';
              if (file.type.startsWith('audio/')) type = 'audio';
              if (file.type.startsWith('video/')) type = 'video';

              const newAsset: Asset = {
                  id: assetId,
                  name: file.name,
                  type,
                  url: '', // URL is now loaded on demand or ephemeral. We keep it empty in the model.
                  parentId: null // Upload to root by default
              };
              
              newAssets.push(newAsset);
          } catch (error) {
              console.error(`Failed to process file ${file.name}`, error);
          }
      }

      if (newAssets.length > 0) {
          setProject(prev => ({
              ...prev,
              assets: [...prev.assets, ...newAssets]
          }));
          
          // Trigger save project to persist the new asset metadata
          await adapter.saveProject({
              ...project,
              assets: [...project.assets, ...newAssets]
          });
      }
      
      // Reset input
      if (e.target) {
          e.target.value = '';
      }
  };

  const addFolder = () => {
      const newFolder: Folder = {
          id: `folder-${Date.now()}`,
          name: 'New Folder',
          parentId: null
      };
      setProject(prev => ({
          ...prev,
          folders: [...(prev.folders || []), newFolder]
      }));
  };

  const toggleFolder = (folderId: string) => {
      setExpandedFolders(prev => {
          const next = new Set(prev);
          if (next.has(folderId)) next.delete(folderId);
          else next.add(folderId);
          return next;
      });
  };

  const handleDragStart = (e: React.DragEvent, type: 'asset' | 'folder', id: string) => {
      e.stopPropagation();
      setDraggedItem({ type, id });
      e.dataTransfer.setData('application/json', JSON.stringify({ type, id }));
      e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (e: React.DragEvent, targetFolderId: string | null) => {
      e.preventDefault();
      e.stopPropagation();
      
      if (!draggedItem) return;

      const { type, id } = draggedItem;

      if (type === 'folder') {
          if (id === targetFolderId) return; // Can't drop into self
          // Check for cycles (targetFolderId cannot be a descendant of id)
          let current = targetFolderId;
          while (current) {
              if (current === id) return; // Cycle detected
              const parent = project.folders.find(f => f.id === current)?.parentId;
              current = parent || null;
          }

          setProject(prev => ({
              ...prev,
              folders: prev.folders.map(f => f.id === id ? { ...f, parentId: targetFolderId } : f)
          }));
      } else {
          setProject(prev => ({
              ...prev,
              assets: prev.assets.map(a => a.id === id ? { ...a, parentId: targetFolderId } : a)
          }));
      }
      setDraggedItem(null);
  };

  const renderTree = (parentId: string | null, depth: number = 0) => {
      const folders = (project.folders || []).filter(f => f.parentId === parentId);
      const assets = project.assets.filter(a => a.parentId === parentId);

      return (
          <div className="flex flex-col gap-0.5">
              {folders.map(folder => {
                  const isExpanded = expandedFolders.has(folder.id);
                  return (
                      <div key={folder.id} className="select-none">
                          <div 
                              className={`${row} gap-1 ${draggedItem?.id === folder.id ? 'opacity-50' : ''}`}
                              style={{ paddingLeft: `${depth * 12 + 8}px` }}
                              onClick={() => toggleFolder(folder.id)}
                              onDoubleClick={(e) => {
                                  e.stopPropagation();
                                  setEditingId(folder.id);
                              }}
                              draggable
                              onDragStart={(e) => handleDragStart(e, 'folder', folder.id)}
                              onDragOver={handleDragOver}
                              onDrop={(e) => handleDrop(e, folder.id)}
                          >
                              {isExpanded ? <ChevronDown size={14} className="shrink-0" /> : <ChevronRight size={14} className="shrink-0" />}
                              {isExpanded ? <FolderOpen size={14} className="shrink-0 text-nt-accent" /> : <FolderIcon size={14} className="shrink-0 text-nt-accent" />}
                              
                              {editingId === folder.id ? (
                                   <input 
                                       autoFocus
                                       className={nameInput}
                                       defaultValue={folder.name}
                                       onClick={(e) => e.stopPropagation()}
                                       onBlur={(e) => handleRename(folder.id, e.target.value, 'folder')}
                                       onKeyDown={(e) => {
                                           if (e.key === 'Enter') handleRename(folder.id, e.currentTarget.value, 'folder');
                                           if (e.key === 'Escape') setEditingId(null);
                                       }}
                                   />
                               ) : (
                                   <span className="flex-1 truncate font-medium">{folder.name}</span>
                               )}
                              <button type="button" aria-label={`Delete ${folder.name}`} className={deleteButton} onClick={(e) => { e.stopPropagation(); handleDelete('folder', folder.id); }}><Trash size={14} /></button>
                          </div>
                          {isExpanded && renderTree(folder.id, depth + 1)}
                      </div>
                  );
              })}
              {assets.map(asset => (
                  <div 
                      key={asset.id} 
                      className={`${row} gap-2 ${draggedItem?.id === asset.id ? 'opacity-50' : ''}`}
                      style={{ paddingLeft: `${depth * 12 + 24}px` }}
                      draggable
                      onDragStart={(e) => handleDragStart(e, 'asset', asset.id)}
                      onDoubleClick={(e) => {
                          e.stopPropagation();
                          setEditingId(asset.id);
                      }}
                  >
                      {asset.type === 'video' && <FileVideo size={14} className="shrink-0 text-nt-ink-3" />}
                      {asset.type === 'audio' && <FileAudio size={14} className="shrink-0 text-nt-ink-3" />}
                      {asset.type === 'image' && <ImageIcon size={14} className="shrink-0 text-nt-ink-3" />}
                      
                      {editingId === asset.id ? (
                           <input 
                               autoFocus
                               className={nameInput}
                               defaultValue={asset.name}
                               onClick={(e) => e.stopPropagation()}
                               onBlur={(e) => handleRename(asset.id, e.target.value, 'asset')}
                               onKeyDown={(e) => {
                                   if (e.key === 'Enter') handleRename(asset.id, e.currentTarget.value, 'asset');
                                   if (e.key === 'Escape') setEditingId(null);
                               }}
                           />
                       ) : (
                           <span className="flex-1 truncate" title={asset.name}>{asset.name}</span>
                       )}
                      <button type="button" aria-label={`Delete ${asset.name}`} className={deleteButton} onClick={(e) => { e.stopPropagation(); handleDelete('asset', asset.id); }}><Trash size={14} /></button>
                  </div>
              ))}
          </div>
      );
  };

  return (
    <div className="flex h-full flex-col">
        <PanelBar caption={`${project.assets.length} ${project.assets.length === 1 ? 'file' : 'files'}, shared by every board`}>
            <button type="button" onClick={addFolder} className={toolButton} title="New folder" aria-label="New folder">
                <FolderIcon size={16} />
            </button>
            <button type="button" onClick={() => fileInputRef.current?.click()} className={toolButton} title="Upload files" aria-label="Upload files">
                <Upload size={16} />
            </button>
        </PanelBar>

        <input 
          type="file" 
          ref={fileInputRef} 
          onChange={handleFileUpload} 
          className="hidden" 
          accept="image/*,audio/*,video/*"
          multiple
        />

        <div
            className="min-h-0 flex-1 overflow-y-auto p-2"
            onDragOver={handleDragOver}
            onDrop={(e) => handleDrop(e, null)}
        >
            {renderTree(null)}

            {project.assets.length === 0 && (!project.folders || project.folders.length === 0) && (
                <PanelEmpty>No assets yet</PanelEmpty>
            )}
        </div>
    </div>
  );
};
