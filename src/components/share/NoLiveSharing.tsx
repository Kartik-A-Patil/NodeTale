import { Dialog } from '../ui/NativeDialog';
import { buttonPrimary } from '../ui/styles';

/** Said instead of a share dialog that could only fail. */
export function NoLiveSharing({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Sharing isn’t available here"
      description="This desktop app can’t connect to another person yet. To send a story, export it with its media; the other person can import it. To edit together, use NodeTale in a web browser."
      actions={<button type="button" className={buttonPrimary} onClick={onClose}>Close</button>}>
      {null}
    </Dialog>
  );
}
