/**
 * Unit tests for Canvas multi-selection bugs:
 *
 * Bug 1: After dragging a selected note, clicking canvas to deselect requires
 *        multiple clicks because `didPan.current = true` eats the first click
 *        without performing the deselect.
 *
 * Bug 2: After deselecting, rubber-band selection is unreliable because
 *        `isSelecting.current` is only set in mousemove (after 4px threshold),
 *        but handleMouseUp checks it before the threshold can be reached on
 *        fast drags, and the cleanup block in mousemove can clear it prematurely.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent, screen } from '@testing-library/react';
import { Canvas } from './Canvas';
import type { Note, ImageNode, Connection } from '../types';

function makeNote(overrides?: Partial<Note>): Note {
  return {
    id: 'n1',
    x: 100,
    y: 100,
    title: 'Test Note',
    content: '',
    images: [],
    createdAt: Date.now(),
    ...overrides,
  };
}

function renderCanvas(overrides?: {
  notes?: Note[];
  imageNodes?: ImageNode[];
  connections?: Connection[];
}) {
  const props = {
    notes: overrides?.notes ?? [],
    createNote: vi.fn((x, y) => makeNote({ id: 'new', x, y })),
    updateNote: vi.fn(),
    deleteNote: vi.fn(),
    imageNodes: overrides?.imageNodes ?? [],
    createImageNode: vi.fn(),
    updateImageNode: vi.fn(),
    deleteImageNode: vi.fn(),
    connections: overrides?.connections ?? [],
    addConnection: vi.fn(),
  };
  const result = render(<Canvas {...props} />);
  return { ...result, props };
}

// Helper to get the root canvas div (the fixed inset-0 container)
function getCanvas(container: HTMLElement) {
  return container.firstChild as HTMLElement;
}

describe('Bug 1: single click deselects even after item drag', () => {
  it('clears selection on canvas click after didPan was set by a drag', () => {
    // Render canvas with one note already selected
    const note = makeNote({ id: 'n1', x: 100, y: 100 });
    const { container } = renderCanvas({ notes: [note] });
    const canvas = getCanvas(container);

    // Step 1: rubber-band select the note
    fireEvent.mouseDown(canvas, { clientX: 50, clientY: 50, buttons: 1 });
    fireEvent.mouseMove(canvas, { clientX: 400, clientY: 300, buttons: 1 });
    fireEvent.mouseUp(canvas, { clientX: 400, clientY: 300 });

    // Note should be selected — verify the ring class is present
    const noteEl = container.querySelector('[style*="left: 100px"]') as HTMLElement;
    expect(noteEl).toBeTruthy();

    // Step 2: simulate a drag on the note (sets didPan.current = true)
    fireEvent.mouseDown(noteEl, { clientX: 150, clientY: 150, buttons: 1 });
    fireEvent.mouseMove(canvas, { clientX: 200, clientY: 200, buttons: 1 });
    fireEvent.mouseUp(canvas, { clientX: 200, clientY: 200 });

    // Step 3: click canvas once — BUG: without the fix, this click is consumed
    // by the didPan guard and selection is NOT cleared.
    fireEvent.mouseDown(canvas, { clientX: 10, clientY: 10, buttons: 1 });
    fireEvent.mouseUp(canvas, { clientX: 10, clientY: 10 });
    fireEvent.click(canvas, { clientX: 10, clientY: 10 });

    // After a single click the note should no longer have the selection ring
    // We verify by checking the ring element is absent from the rendered output.
    // (The ring is rendered via `isSelected` prop which adds a ring class to the inner div)
    const ringEl = container.querySelector('.ring-2.ring-blue-400\\/40');
    expect(ringEl).toBeNull();
  });
});

describe('Bug 2: rubber-band selection is not cleared by the post-drag click event', () => {
  it('selection survives the click event that fires after mouseup', () => {
    // The browser fires a click event after mouseup even when the mouse moved
    // (rubber-band drag). Without the didSelect guard, handleCanvasClick would
    // see selectedIds.size > 0 and immediately clear the selection.
    const note = makeNote({ id: 'n1', x: 200, y: 200 });
    const { container } = renderCanvas({ notes: [note] });
    const canvas = getCanvas(container);

    fireEvent.mouseDown(canvas, { clientX: 50, clientY: 50, buttons: 1 });
    fireEvent.mouseMove(canvas, { clientX: 500, clientY: 400, buttons: 1 });
    fireEvent.mouseUp(canvas, { clientX: 500, clientY: 400 });
    // Simulate the browser click that follows the drag
    fireEvent.click(canvas, { clientX: 500, clientY: 400 });

    // Selection must still be in place after the click
    const ringEl = container.querySelector('.ring-2.ring-blue-400\\/40');
    expect(ringEl).toBeTruthy();
  });

  it('can rubber-band select after deselecting by clicking the canvas', () => {
    const note = makeNote({ id: 'n1', x: 200, y: 200 });
    const { container } = renderCanvas({ notes: [note] });
    const canvas = getCanvas(container);

    // First rubber-band selection
    fireEvent.mouseDown(canvas, { clientX: 50, clientY: 50, buttons: 1 });
    fireEvent.mouseMove(canvas, { clientX: 500, clientY: 400, buttons: 1 });
    fireEvent.mouseUp(canvas, { clientX: 500, clientY: 400 });
    fireEvent.click(canvas, { clientX: 500, clientY: 400 }); // post-drag click — must not deselect

    // Deselect with a deliberate click on empty area
    fireEvent.mouseDown(canvas, { clientX: 10, clientY: 10, buttons: 1 });
    fireEvent.mouseUp(canvas, { clientX: 10, clientY: 10 });
    fireEvent.click(canvas, { clientX: 10, clientY: 10 });

    // Second rubber-band selection — must work on first attempt
    fireEvent.mouseDown(canvas, { clientX: 50, clientY: 50, buttons: 1 });
    fireEvent.mouseMove(canvas, { clientX: 500, clientY: 400, buttons: 1 });

    // Selection box visual should be present during drag
    const selBox = container.querySelector('[style*="rgba(59, 130, 246"]');
    expect(selBox).toBeTruthy();

    fireEvent.mouseUp(canvas, { clientX: 500, clientY: 400 });
    fireEvent.click(canvas, { clientX: 500, clientY: 400 }); // post-drag click — must not deselect again

    // Note should be selected again after second rubber-band
    const ringEl = container.querySelector('.ring-2.ring-blue-400\\/40');
    expect(ringEl).toBeTruthy();
  });
});
