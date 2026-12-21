/**
 * Content widths shared by the main screen (App.tsx) and its loading shell
 * (Skeletons.tsx), so nothing moves when data arrives. No fixed maximum: the
 * content fills the window at every size, with gutters that grow with it.
 */

/** Desktop centre column (between the rail and the panel). */
export const CENTRE = 'w-full px-4 pt-5 pb-12 xl:px-8 2xl:px-12';

/** Phone and tablet: the single column. Edge to edge on phones, wider gutters on tablets. */
export const COLUMN = 'w-full sm:px-4 md:px-8';

/** The phone header and the floating button row, lined up with COLUMN's content. */
export const COLUMN_EDGE = 'px-4 sm:px-8 md:px-12';
