'use client';

import React, { createContext, useContext } from 'react';
import type { Library } from '../utils/library-files';

type LibraryTicks = {
  chosenIds: string[];
  isLocked: boolean;
  onToggle: (library: Library) => void;
};

/**
 * Which libraries are ticked, for the boxes in the page's table of libraries. The boxes read it
 * themselves so the table's columns never change: a changed column makes the table replace its
 * cells, and the keyboard would lose its place at every tick.
 */
export const LibraryTicksContext = createContext<LibraryTicks>({
  chosenIds: [],
  isLocked: true,
  onToggle: () => {},
});

/** The box that adds a prompt library to the evaluation, or takes it out. */
export function LibraryBox({ library }: { library: Library }) {
  const { chosenIds, isLocked, onToggle } = useContext(LibraryTicksContext);
  return (
    <input
      type="checkbox"
      name="promptLibrary"
      checked={chosenIds.includes(library.id)}
      disabled={isLocked}
      aria-label={`Select ${library.title}`}
      onChange={() => onToggle(library)}
      onClick={(event) => event.stopPropagation()}
      className="text-primary-purple focus:ring-primary-purple h-4 w-4 cursor-pointer focus:ring-2"
    />
  );
}
