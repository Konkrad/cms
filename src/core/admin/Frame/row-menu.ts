/**
 * Classes of a row's ⋯ menu, in a plain module so the React menu editor uses the same
 * look as the Qwik `RowMenu` (`Frame.tsx`).
 */

/** The ⋯ button. */
export const ROW_MENU_SUMMARY =
	"cursor-pointer list-none rounded-md px-2 py-1 text-gray-500 hover:bg-gray-100";
/** The panel under it. */
export const ROW_MENU_PANEL =
	"absolute right-0 z-10 mt-1 rounded-lg border border-gray-200 bg-white p-1 shadow-lg";
/** One entry (a button, or a `ConfirmButton` for removals). */
export const ROW_MENU_ITEM =
	"block w-full rounded-md px-3 py-2 text-left text-sm text-gray-800 hover:bg-gray-100";
/** The same for an entry that removes something. */
export const ROW_MENU_DANGER =
	"block w-full rounded-md px-3 py-2 text-left text-sm text-red-700 hover:bg-red-50";
