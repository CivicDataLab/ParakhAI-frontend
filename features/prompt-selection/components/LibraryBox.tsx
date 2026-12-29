'use client';

import React, { createContext, useContext } from 'react';
import type { Library } from '../utils/library';

type LibraryTicks = {
  chosenIds: string[];
  /** The saved choice isn't known yet */
  isLocked: boolean;
  /** No more prompts fit, so no more libraries do */
  isFull: boolean;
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
  isFull: false,
  onToggle: () => {},
});

/** The box that adds a prompt library to the evaluation, or takes it out. */
export function LibraryBox({ library }: { library: Library }) {
  const { chosenIds, isLocked, isFull, onToggle } = useContext(LibraryTicksContext);
  const isChosen = chosenIds.includes(library.id);
  return (
    <input
      type="checkbox"
      name="promptLibrary"
      checked={isChosen}
      disabled={isLocked || (isFull && !isChosen)}
      aria-label={`Select ${library.title}`}
      onChange={() => onToggle(library)}
      onClick={(event) => event.stopPropagation()}
      className="text-primary-purple focus:ring-primary-purple h-4 w-4 cursor-pointer focus:ring-2"
    />
  );
}
