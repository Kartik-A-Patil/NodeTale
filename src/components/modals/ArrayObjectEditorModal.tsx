import React from 'react';
import { ArrayValue, ObjectValue } from '../../models/story';
import { CollectionEditor } from '../sidebar/variables/CollectionEditor';
import { Dialog } from '../ui/NativeDialog';
import { buttonPrimary } from '../ui/styles';

interface ArrayObjectEditorModalProps {
  onClose: () => void;
  variableName: string;
  value: ArrayValue | ObjectValue;
  onChange: (newValue: ArrayValue | ObjectValue) => void;
  readOnly: boolean;
}

/** The same list and object editor as in the panel, with more room. */
export const ArrayObjectEditorModal: React.FC<ArrayObjectEditorModalProps> = ({ onClose, variableName, value, onChange, readOnly }) => (
  <Dialog open wide onClose={onClose} title={variableName} description="The starting value, when the story begins."
    actions={<button type="button" className={buttonPrimary} onClick={onClose}>Done</button>}>
    <div className="max-h-[55vh] overflow-y-auto p-1">
      <CollectionEditor name={variableName} value={value} onChange={onChange} readOnly={readOnly} />
    </div>
  </Dialog>
);
