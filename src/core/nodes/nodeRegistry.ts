import { ComponentType } from 'react';
import { NodeProps } from 'reactflow';
import {
  BaseNodeData,
  ElementNodeData,
  ConditionNodeData,
  JumpNodeData,
  CommentNodeData,
  SectionNodeData,
  AnnotationNodeData,
  DEFAULT_Z_INDEX,
  SetNodeData,
} from '../../models/story';
import { CanvasNode } from '../../adapters/reactFlow';
import ElementNode from '../../components/nodes/ElementNode';
import ConditionNode from '../../components/nodes/ConditionNode';
import JumpNode from '../../components/nodes/JumpNode';
import SetNode from '../../components/nodes/SetNode';
import CommentNode from '../../components/nodes/CommentNode';
import SectionNode from '../../components/nodes/SectionNode';
import AnnotationNode from '../../components/nodes/AnnotationNode';

export interface NodeRegistryEntry<T extends BaseNodeData = BaseNodeData> {
  component: ComponentType<NodeProps<T>>;
  create: (extraFields?: Record<string, any>) => T;
  defaultZIndex?: number;
}

export type NodeTypeKey =
  | 'elementNode'
  | 'conditionNode'
  | 'jumpNode'
  | 'setNode'
  | 'commentNode'
  | 'sectionNode'
  | 'annotationNode';

export const nodeRegistry: Record<NodeTypeKey, NodeRegistryEntry<any>> = {
  elementNode: {
    component: ElementNode,
    create: (extraFields = {}): ElementNodeData => ({ label: 'New scene', content: '', ...extraFields }),
  } satisfies NodeRegistryEntry<ElementNodeData>,

  conditionNode: {
    component: ConditionNode,
    create: (extraFields = {}): ConditionNodeData => ({ label: 'Logic Check', ...extraFields }),
  } satisfies NodeRegistryEntry<ConditionNodeData>,

  jumpNode: {
    component: JumpNode,
    create: (extraFields = {}): JumpNodeData => ({ label: 'Jump', ...extraFields }),
  } satisfies NodeRegistryEntry<JumpNodeData>,

  setNode: {
    component: SetNode,
    create: (extraFields = {}): SetNodeData => ({ label: 'Set values', changes: [], ...extraFields }),
  } satisfies NodeRegistryEntry<SetNodeData>,

  commentNode: {
    component: CommentNode,
    create: (extraFields = {}): CommentNodeData => ({ label: '', text: '', ...extraFields }),
    defaultZIndex: DEFAULT_Z_INDEX.commentNode,
  } satisfies NodeRegistryEntry<CommentNodeData>,

  sectionNode: {
    component: SectionNode,
    create: (extraFields = {}): SectionNodeData => ({ label: 'New Section', ...extraFields }),
    defaultZIndex: DEFAULT_Z_INDEX.sectionNode,
  } satisfies NodeRegistryEntry<SectionNodeData>,

  annotationNode: {
    component: AnnotationNode,
    create: (extraFields = {}): AnnotationNodeData => ({
      label: 'Annotation',
      content: 'This is an annotation describing a part of the flow.',
      ...extraFields,
    }),
  } satisfies NodeRegistryEntry<AnnotationNodeData>,
};

// Sections sit furthest back, then comments (so a comment inside a section
// stays visible), then everything else, regardless of how they enter the editor.
export const withDefaultZIndex = (node: CanvasNode): CanvasNode => {
  const zIndex = nodeRegistry[node.type as NodeTypeKey]?.defaultZIndex;
  return zIndex === undefined || node.zIndex === zIndex ? node : { ...node, zIndex };
};
