import type { MouseEvent } from 'react'

/** For a row of a list which opens beneath the pointer: lit once the pointer is really moved over it.
 * The browser says the pointer has entered a row that has only appeared under it, and a row lit that way
 * would be the one Enter then picks. */
export const onMoved = (light: () => void) => (e: MouseEvent) => {
  if (e.movementX !== 0 || e.movementY !== 0) light()
}
