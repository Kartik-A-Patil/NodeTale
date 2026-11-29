// Shared look for everything that floats over the canvas. The rules:
// spacing 4/8/12/16/24px; controls h-8 (compact h-7); rounded-md controls and
// rounded-xl floating surfaces; text-sm body, text-xs secondary, nothing under
// 11px; colours from the nt-* tokens only.
export const island = 'rounded-xl border border-nt-line bg-nt-surface shadow-lg shadow-black/40';
export const menuItem = 'flex h-8 w-full items-center gap-2 px-3 text-left text-sm text-nt-ink-2 outline-none hover:bg-nt-raised hover:text-nt-ink focus-visible:bg-nt-raised focus-visible:text-nt-ink disabled:pointer-events-none disabled:opacity-40';
export const toolButton = 'inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-md px-2 text-nt-ink-2 transition-colors duration-150 hover:bg-nt-raised hover:text-nt-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-nt-focus disabled:pointer-events-none disabled:opacity-35';
export const toolButtonActive = 'bg-nt-raised text-nt-ink';
/** Menus that float over the text editor (selection toolbar, / and {{ menus). */
export const editorPopup = 'rounded-xl border border-nt-line bg-nt-surface shadow-xl shadow-black/50';
/** One look for every menu: top bar, bottom bar, panels and right-click. */
export const dropdownPanel = 'rounded-xl border-nt-line bg-nt-surface p-1 text-nt-ink shadow-2xl shadow-black/50';
export const dropdownItem = 'min-h-8 gap-2 rounded-md text-nt-ink-2 focus:bg-nt-raised focus:text-nt-ink';
export const dropdownSubTrigger = `${dropdownItem} data-[state=open]:bg-nt-raised data-[state=open]:text-nt-ink`;
export const dropdownDanger = 'min-h-8 gap-2 rounded-md text-nt-danger focus:bg-nt-danger/10 focus:text-nt-danger';
export const dropdownLabel = 'px-2 py-1 text-xs font-normal text-nt-ink-3';
