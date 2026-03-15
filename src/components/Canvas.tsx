import { useRef, useState, useEffect, useCallback } from 'react';
import { nanoid } from 'nanoid';
import { ImagePlus } from 'lucide-react';
import type { Note, ImageNode, Connection, Side, CanvasTransform } from '../types';
import { NoteNode, NOTE_W, NOTE_H } from './NoteNode';
import { ImageNodeCard } from './ImageNodeCard';
import { NoteEditor } from './NoteEditor';

// ─── Geometry helpers ─────────────────────────────────────────────────────────

type Bounds = { x: number; y: number; width: number; height: number };

const SIDE_VEC: Record<Side, { x: number; y: number }> = {
  top:    { x: 0, y: -1 },
  right:  { x: 1,  y: 0 },
  bottom: { x: 0,  y: 1 },
  left:   { x: -1, y: 0 },
};

function getAnchorPoint(b: Bounds, side: Side) {
  return {
    x: side === 'left' ? b.x : side === 'right' ? b.x + b.width  : b.x + b.width  / 2,
    y: side === 'top'  ? b.y : side === 'bottom' ? b.y + b.height : b.y + b.height / 2,
  };
}

function getOpposingSides(a: Bounds, b: Bounds): { fromSide: Side; toSide: Side } {
  const dx = (b.x + b.width  / 2) - (a.x + a.width  / 2);
  const dy = (b.y + b.height / 2) - (a.y + a.height / 2);
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0
      ? { fromSide: 'right', toSide: 'left' }
      : { fromSide: 'left',  toSide: 'right' };
  }
  return dy >= 0
    ? { fromSide: 'bottom', toSide: 'top'    }
    : { fromSide: 'top',    toSide: 'bottom' };
}

function bezierPath(
  from: { x: number; y: number },
  fromSide: Side,
  to: { x: number; y: number },
  toSide: Side | null,
  strength = 72,
): string {
  const f = SIDE_VEC[fromSide];
  const cp1 = { x: from.x + f.x * strength, y: from.y + f.y * strength };
  let cp2: { x: number; y: number };
  if (toSide) {
    const t = SIDE_VEC[toSide];
    cp2 = { x: to.x + t.x * strength, y: to.y + t.y * strength };
  } else {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const s = Math.min(strength, len * 0.4);
    cp2 = { x: to.x - (dx / len) * s, y: to.y - (dy / len) * s };
  }
  return `M ${from.x} ${from.y} C ${cp1.x} ${cp1.y} ${cp2.x} ${cp2.y} ${to.x} ${to.y}`;
}

function noteBounds(note: Note): Bounds {
  return { x: note.x, y: note.y, width: NOTE_W, height: NOTE_H };
}

function findItemBounds(
  id: string,
  notes: Note[],
  imageNodes: ImageNode[],
): Bounds | null {
  const note = notes.find((n) => n.id === id);
  if (note) return noteBounds(note);
  const img = imageNodes.find((n) => n.id === id);
  if (img) return { x: img.x, y: img.y, width: img.width, height: img.height };
  return null;
}

const IMG_MAX_W = 480;
const IMG_MAX_H = 360;

// ─── Types ────────────────────────────────────────────────────────────────────

interface ConnectionDraft {
  fromId: string;
  fromSide: Side;
  anchorX: number;
  anchorY: number;
  cursorX: number;
  cursorY: number;
}

interface CanvasProps {
  notes: Note[];
  createNote: (x: number, y: number) => Note;
  updateNote: (id: string, updates: Partial<Note>) => void;
  deleteNote: (id: string) => void;
  imageNodes: ImageNode[];
  createImageNode: (x: number, y: number, url: string, w: number, h: number) => ImageNode;
  updateImageNode: (id: string, updates: Partial<ImageNode>) => void;
  deleteImageNode: (id: string) => void;
  connections: Connection[];
  addConnection: (fromId: string, toId: string) => void;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function Canvas({
  notes,
  createNote,
  updateNote,
  deleteNote,
  imageNodes,
  createImageNode,
  updateImageNode,
  deleteImageNode,
  connections,
  addConnection,
}: CanvasProps) {
  const canvasRef = useRef<HTMLDivElement>(null);

  const [transform, setTransform] = useState<CanvasTransform>({ x: 0, y: 0, zoom: 1 });
  const transformRef = useRef(transform);
  transformRef.current = transform;

  const notesRef = useRef(notes);
  notesRef.current = notes;
  const imageNodesRef = useRef(imageNodes);
  imageNodesRef.current = imageNodes;

  // Keep stable refs to update fns for group drag (avoids stale closures)
  const updateNoteRef = useRef(updateNote);
  updateNoteRef.current = updateNote;
  const updateImageNodeRef = useRef(updateImageNode);
  updateImageNodeRef.current = updateImageNode;

  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [spaceHeld, setSpaceHeld] = useState(false);

  // Canvas pan
  const isSpaceHeld = useRef(false);
  const isPanning = useRef(false);
  const didPan = useRef(false);
  const lastMouse = useRef({ x: 0, y: 0 });

  // Unified item drag (notes + image nodes)
  const draggingItemId = useRef<string | null>(null);
  const draggingItemPos = useRef({ x: 0, y: 0 });
  const draggingUpdateFn = useRef<((id: string, pos: { x: number; y: number }) => void) | null>(null);
  const draggingOnTap = useRef<(() => void) | null>(null);
  const dragMoved = useRef(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  // Group drag
  const isGroupDrag = useRef(false);
  const groupDragPositions = useRef(new Map<string, { x: number; y: number }>());

  // Multi-selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const selectedIdsRef = useRef<Set<string>>(new Set());
  selectedIdsRef.current = selectedIds;

  // Rubber-band selection box (screen coords)
  const isSelecting = useRef(false);
  const didSelect = useRef(false); // true after rubber-band mouseup so the click event doesn't immediately deselect
  const selectionStart = useRef({ x: 0, y: 0 });
  const selectionRectRef = useRef<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [selectionBox, setSelectionBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  // Connection draft
  const connectionDraftRef = useRef<ConnectionDraft | null>(null);
  const [connectionDraft, setConnectionDraft] = useState<ConnectionDraft | null>(null);

  // Canvas centering animation (when opening a note)
  // const [isAnimatingCenter, setIsAnimatingCenter] = useState(false);
  // const animatingCenterTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Canvas image drop
  const [isCanvasDragOver, setIsCanvasDragOver] = useState(false);
  const ghostRef = useRef<HTMLDivElement>(null);

  // ── Keyboard ──────────────────────────────────────────────────────────────

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === 'Space' &&
        !e.repeat &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        e.preventDefault();
        isSpaceHeld.current = true;
        setSpaceHeld(true);
      }
      if (e.code === 'Escape') {
        setActiveNoteId(null);
        setSelectedIds(new Set());
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        isSpaceHeld.current = false;
        isPanning.current = false;
        setSpaceHeld(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // ── Wheel zoom ────────────────────────────────────────────────────────────

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const t = transformRef.current;

      if (e.ctrlKey) {
        // Pinch-to-zoom (trackpad) or Ctrl+scroll (mouse wheel)
        const factor = Math.exp(-e.deltaY * 0.01);
        const newZoom = Math.min(4, Math.max(0.1, t.zoom * factor));
        const ratio = newZoom / t.zoom;
        setTransform({
          x: e.clientX - (e.clientX - t.x) * ratio,
          y: e.clientY - (e.clientY - t.y) * ratio,
          zoom: newZoom,
        });
      } else {
        // Two-finger scroll → pan (deltaX + deltaY both available on trackpad)
        setTransform((prev) => ({
          ...prev,
          x: prev.x - e.deltaX,
          y: prev.y - e.deltaY,
        }));
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // ── Mouse handlers ────────────────────────────────────────────────────────

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    // Any interaction cancels the centering transition so panning is instant
    // if (animatingCenterTimer.current) {
    //   clearTimeout(animatingCenterTimer.current);
    //   animatingCenterTimer.current = null;
    // }
    // setIsAnimatingCenter(false);

    if (isSpaceHeld.current) {
      isPanning.current = true;
      didPan.current = false;
      lastMouse.current = { x: e.clientX, y: e.clientY };
      e.preventDefault();
      return;
    }
    // Record where the mouse went down on empty canvas (selection start)
    selectionStart.current = { x: e.clientX, y: e.clientY };
    selectionRectRef.current = null;
    isSelecting.current = true;
    didSelect.current = false; // new interaction — any pending guard is stale
  }, []);

  // Unified drag start for any canvas item
  const handleItemMouseDown = useCallback(
    (
      e: React.MouseEvent,
      id: string,
      pos: { x: number; y: number },
      updateFn: (id: string, pos: { x: number; y: number }) => void,
      onTap: (() => void) | null = null,
    ) => {
      if (isSpaceHeld.current) return;
      // Item mousedown stops propagation so canvas handleMouseDown won't run;
      // clear isSelecting/didSelect so stale values don't affect the next interaction.
      isSelecting.current = false;
      didSelect.current = false;
      selectionRectRef.current = null;
      setSelectionBox(null);
      draggingItemId.current = id;
      draggingItemPos.current = pos;
      draggingUpdateFn.current = updateFn;
      draggingOnTap.current = onTap;
      dragMoved.current = false;
      lastMouse.current = { x: e.clientX, y: e.clientY };

      // Group drag: if this item is selected and multiple items are selected
      const sel = selectedIdsRef.current;
      if (sel.has(id) && sel.size > 1) {
        isGroupDrag.current = true;
        const positions = new Map<string, { x: number; y: number }>();
        for (const sid of sel) {
          const note = notesRef.current.find((n) => n.id === sid);
          if (note) { positions.set(sid, { x: note.x, y: note.y }); continue; }
          const img = imageNodesRef.current.find((n) => n.id === sid);
          if (img) { positions.set(sid, { x: img.x, y: img.y }); }
        }
        groupDragPositions.current = positions;
      } else {
        isGroupDrag.current = false;
        groupDragPositions.current.clear();
      }
    },
    [],
  );

  const handleAnchorMouseDown = useCallback(
    (e: React.MouseEvent, item: Bounds & { id: string }, side: Side) => {
      e.stopPropagation();
      const anchor = getAnchorPoint(item, side);
      const draft: ConnectionDraft = {
        fromId: item.id,
        fromSide: side,
        anchorX: anchor.x,
        anchorY: anchor.y,
        cursorX: anchor.x,
        cursorY: anchor.y,
      };
      connectionDraftRef.current = draft;
      setConnectionDraft(draft);
    },
    [],
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (connectionDraftRef.current) {
        const t = transformRef.current;
        const updated: ConnectionDraft = {
          ...connectionDraftRef.current,
          cursorX: (e.clientX - t.x) / t.zoom,
          cursorY: (e.clientY - t.y) / t.zoom,
        };
        connectionDraftRef.current = updated;
        setConnectionDraft(updated);
        return;
      }

      if (draggingItemId.current) {
        const dx = e.clientX - lastMouse.current.x;
        const dy = e.clientY - lastMouse.current.y;
        lastMouse.current = { x: e.clientX, y: e.clientY };

        if (!dragMoved.current && (Math.abs(dx) > 3 || Math.abs(dy) > 3)) {
          dragMoved.current = true;
          setDraggingId(draggingItemId.current);
          document.body.style.cursor = 'grabbing';
        }

        if (dragMoved.current) {
          const zoom = transformRef.current.zoom;
          const dx_c = dx / zoom;
          const dy_c = dy / zoom;
          if (isGroupDrag.current) {
            for (const [sid, pos] of groupDragPositions.current) {
              const newPos = { x: pos.x + dx_c, y: pos.y + dy_c };
              groupDragPositions.current.set(sid, newPos);
              if (notesRef.current.some((n) => n.id === sid)) {
                updateNoteRef.current(sid, newPos);
              } else {
                updateImageNodeRef.current(sid, newPos);
              }
            }
          } else {
            draggingItemPos.current = {
              x: draggingItemPos.current.x + dx_c,
              y: draggingItemPos.current.y + dy_c,
            };
            draggingUpdateFn.current?.(draggingItemId.current, draggingItemPos.current);
          }
        }
        return;
      }

      // Rubber-band selection
      if (isSelecting.current) {
        const sx = selectionStart.current.x;
        const sy = selectionStart.current.y;
        const dx = e.clientX - sx;
        const dy = e.clientY - sy;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
          selectionRectRef.current = { x1: sx, y1: sy, x2: e.clientX, y2: e.clientY };
          setSelectionBox({
            x: Math.min(sx, e.clientX),
            y: Math.min(sy, e.clientY),
            w: Math.abs(dx),
            h: Math.abs(dy),
          });
        }
        return;
      }

      if (!isPanning.current) return;
      const dx = e.clientX - lastMouse.current.x;
      const dy = e.clientY - lastMouse.current.y;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) didPan.current = true;
      lastMouse.current = { x: e.clientX, y: e.clientY };
      setTransform((prev) => ({ ...prev, x: prev.x + dx, y: prev.y + dy }));
    },
    [],
  );

  const handleMouseUp = useCallback(
    (e: React.MouseEvent) => {
      if (connectionDraftRef.current) {
        const draft = connectionDraftRef.current;
        const t = transformRef.current;
        const cx = (e.clientX - t.x) / t.zoom;
        const cy = (e.clientY - t.y) / t.zoom;

        const targetId =
          notesRef.current.find(
            (n) =>
              n.id !== draft.fromId &&
              cx >= n.x && cx <= n.x + NOTE_W &&
              cy >= n.y && cy <= n.y + NOTE_H,
          )?.id ??
          imageNodesRef.current.find(
            (n) =>
              n.id !== draft.fromId &&
              cx >= n.x && cx <= n.x + n.width &&
              cy >= n.y && cy <= n.y + n.height,
          )?.id ??
          null;

        if (targetId) {
          addConnection(draft.fromId, targetId);
        } else {
          const newNote = createNote(cx - NOTE_W / 2, cy - NOTE_H / 2);
          addConnection(draft.fromId, newNote.id);
          setActiveNoteId(newNote.id);
        }

        connectionDraftRef.current = null;
        setConnectionDraft(null);
        didPan.current = true;
        return;
      }

      if (draggingItemId.current) {
        if (!dragMoved.current) {
          draggingOnTap.current?.();
        } else {
          didPan.current = true;
        }
        draggingItemId.current = null;
        dragMoved.current = false;
        draggingUpdateFn.current = null;
        draggingOnTap.current = null;
        isGroupDrag.current = false;
        groupDragPositions.current.clear();
        setDraggingId(null);
        document.body.style.cursor = '';
        return;
      }

      if (isSelecting.current) {
        isSelecting.current = false;
        const rect = selectionRectRef.current;
        selectionRectRef.current = null;
        setSelectionBox(null);

        if (rect) {
          const t = transformRef.current;
          const cx1 = (Math.min(rect.x1, rect.x2) - t.x) / t.zoom;
          const cy1 = (Math.min(rect.y1, rect.y2) - t.y) / t.zoom;
          const cx2 = (Math.max(rect.x1, rect.x2) - t.x) / t.zoom;
          const cy2 = (Math.max(rect.y1, rect.y2) - t.y) / t.zoom;

          const newSelected = new Set<string>();
          for (const note of notesRef.current) {
            if (note.x < cx2 && note.x + NOTE_W > cx1 && note.y < cy2 && note.y + NOTE_H > cy1) {
              newSelected.add(note.id);
            }
          }
          for (const img of imageNodesRef.current) {
            if (img.x < cx2 && img.x + img.width > cx1 && img.y < cy2 && img.y + img.height > cy1) {
              newSelected.add(img.id);
            }
          }
          setSelectedIds(newSelected);
          // The browser fires a click event after mouseup on the same element
          // even after a drag. Guard against handleCanvasClick immediately
          // clearing the selection we just set.
          didSelect.current = true;
        }
        return;
      }

      isPanning.current = false;
    },
    [addConnection, createNote],
  );

  const handleCanvasClick = useCallback(
    (e: React.MouseEvent) => {
      if (didSelect.current) { didSelect.current = false; return; }
      if (didPan.current) {
        didPan.current = false;
        if (selectedIdsRef.current.size > 0) setSelectedIds(new Set());
        return;
      }
      if (isSpaceHeld.current) return;
      if (activeNoteId) return;
      // Plain click while items are selected → deselect, don't create note
      if (selectedIdsRef.current.size > 0) {
        setSelectedIds(new Set());
        return;
      }

      const t = transformRef.current;
      const newNote = createNote(
        (e.clientX - t.x) / t.zoom - NOTE_W / 2,
        (e.clientY - t.y) / t.zoom - NOTE_H / 2,
      );
      setActiveNoteId(newNote.id);
    },
    [activeNoteId, createNote],
  );

  // ── Canvas file drop ──────────────────────────────────────────────────────

  const handleCanvasDragOver = useCallback((e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (ghostRef.current) {
      ghostRef.current.style.transform =
        `translate(${e.clientX - (IMG_MAX_W * transform.zoom) / 2}px, ${e.clientY - (IMG_MAX_H * transform.zoom) / 2}px)`;
    }
    setIsCanvasDragOver(true);
  }, [transform.zoom]);

  const handleCanvasDragLeave = useCallback((e: React.DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsCanvasDragOver(false);
    }
  }, []);

  const handleCanvasDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsCanvasDragOver(false);

      const imageFiles = Array.from(e.dataTransfer.files).filter((f) =>
        f.type.startsWith('image/'),
      );
      if (!imageFiles.length) return;

      const t = transformRef.current;
      const dropX = (e.clientX - t.x) / t.zoom;
      const dropY = (e.clientY - t.y) / t.zoom;

      imageFiles.forEach((file, i) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          const ratio = Math.min(IMG_MAX_W / img.naturalWidth, IMG_MAX_H / img.naturalHeight, 1);
          const w = Math.round(img.naturalWidth * ratio);
          const h = Math.round(img.naturalHeight * ratio);
          // Offset multiple images slightly so they don't stack exactly
          createImageNode(dropX - w / 2 + i * 24, dropY - h / 2 + i * 24, url, w, h);
        };
        img.src = url;
      });
    },
    [createImageNode],
  );

  // ── Derived ───────────────────────────────────────────────────────────────

  const activeNote = notes.find((n) => n.id === activeNoteId) ?? null;

  const connectionTargetId = connectionDraft
    ? (notesRef.current.find(
        (n) =>
          n.id !== connectionDraft.fromId &&
          connectionDraft.cursorX >= n.x && connectionDraft.cursorX <= n.x + NOTE_W &&
          connectionDraft.cursorY >= n.y && connectionDraft.cursorY <= n.y + NOTE_H,
      )?.id ??
      imageNodesRef.current.find(
        (n) =>
          n.id !== connectionDraft.fromId &&
          connectionDraft.cursorX >= n.x && connectionDraft.cursorX <= n.x + n.width &&
          connectionDraft.cursorY >= n.y && connectionDraft.cursorY <= n.y + n.height,
      )?.id ??
      null)
    : null;

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div
      ref={canvasRef}
      className="fixed inset-0 overflow-hidden"
      style={{
        background: '#F5F5F5',
        cursor: spaceHeld ? (isPanning.current ? 'grabbing' : 'grab') : 'default',
        userSelect: 'none',
      }}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onClick={handleCanvasClick}
      onDragOver={handleCanvasDragOver}
      onDragLeave={handleCanvasDragLeave}
      onDrop={handleCanvasDrop}
    >
      {/* Canvas world */}
      <div
        style={{
          position: 'absolute',
          transformOrigin: '0 0',
          transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.zoom})`,
          willChange: 'transform',
          // transition: isAnimatingCenter
          //   ? 'transform 0.42s cubic-bezier(0.4, 0, 0.2, 1)'
          //   : undefined,
        }}
      >
        {/* Connection lines */}
        <svg
          style={{
            position: 'absolute',
            top: 0, left: 0,
            width: 0, height: 0,
            overflow: 'visible',
            pointerEvents: 'none',
          }}
        >
          {connections.map((conn) => {
            const from = findItemBounds(conn.fromId, notes, imageNodes);
            const to   = findItemBounds(conn.toId,   notes, imageNodes);
            if (!from || !to) return null;
            const { fromSide, toSide } = getOpposingSides(from, to);
            return (
              <path
                key={conn.id}
                d={bezierPath(getAnchorPoint(from, fromSide), fromSide, getAnchorPoint(to, toSide), toSide)}
                fill="none"
                stroke="#c8c3be"
                strokeWidth={1.5}
                strokeLinecap="round"
              />
            );
          })}

          {connectionDraft && (
            <path
              d={bezierPath(
                { x: connectionDraft.anchorX, y: connectionDraft.anchorY },
                connectionDraft.fromSide,
                { x: connectionDraft.cursorX, y: connectionDraft.cursorY },
                null,
              )}
              fill="none"
              stroke="#a8a29e"
              strokeWidth={1.5}
              strokeDasharray="5 4"
              strokeLinecap="round"
            />
          )}
        </svg>

        {/* Image nodes */}
        {imageNodes.map((node) => (
          <ImageNodeCard
            key={node.id}
            node={node}
            isDragging={node.id === draggingId}
            isSelected={selectedIds.has(node.id)}
            isConnectionTarget={node.id === connectionTargetId}
            onMouseDown={(e) =>
              handleItemMouseDown(e, node.id, { x: node.x, y: node.y }, updateImageNode)
            }
            onAnchorMouseDown={(e, side) =>
              handleAnchorMouseDown(e, { id: node.id, x: node.x, y: node.y, width: node.width, height: node.height }, side)
            }
            onDelete={() => deleteImageNode(node.id)}
          />
        ))}

        {/* Notes */}
        {notes.map((note) => (
          <NoteNode
            key={note.id}
            note={note}
            isActive={note.id === activeNoteId}
            isDragging={note.id === draggingId}
            isSelected={selectedIds.has(note.id)}
            isConnectionTarget={note.id === connectionTargetId}
            onMouseDown={(e) =>
              handleItemMouseDown(e, note.id, { x: note.x, y: note.y }, updateNote, () => {
                // Center the note in the viewport, then open the modal
                // const t = transformRef.current;
                // const vw = window.innerWidth;
                // const vh = window.innerHeight;
                // setTransform({
                //   x: vw / 2 - (note.x + NOTE_W / 2) * t.zoom,
                //   y: vh / 2 - (note.y + NOTE_H / 2) * t.zoom,
                //   zoom: t.zoom,
                // });
                // setIsAnimatingCenter(true);
                // if (animatingCenterTimer.current) clearTimeout(animatingCenterTimer.current);
                // animatingCenterTimer.current = setTimeout(() => setIsAnimatingCenter(false), 500);
                setActiveNoteId(note.id);
              })
            }
            onAnchorMouseDown={(e, side) =>
              handleAnchorMouseDown(e, { id: note.id, x: note.x, y: note.y, width: NOTE_W, height: NOTE_H }, side)
            }
          />
        ))}
      </div>

      {/* Note editor overlay */}
      <NoteEditor
        note={activeNote}
        onClose={() => setActiveNoteId(null)}
        onUpdate={updateNote}
        onDelete={(id) => { deleteNote(id); setActiveNoteId(null); }}
      />

      {/* Ghost note for canvas drop */}
      <div
        ref={ghostRef}
        className="fixed top-0 left-0 pointer-events-none z-30 rounded-xl border-2 border-dashed border-blue-300 bg-blue-50/70 flex flex-col items-center justify-center gap-2 transition-opacity duration-150"
        style={{
          width: IMG_MAX_W * transform.zoom,
          height: IMG_MAX_H * transform.zoom,
          opacity: isCanvasDragOver ? 1 : 0,
        }}
      >
        <ImagePlus
          size={Math.max(14, 24 * transform.zoom)}
          className="text-blue-300"
          strokeWidth={1.5}
        />
        <span className="text-blue-400 font-medium" style={{ fontSize: Math.max(9, 12 * transform.zoom) }}>
          Drop image
        </span>
      </div>

      {/* Top bar */}
      <header className="fixed top-0 left-0 right-0 z-30 flex items-center justify-between px-6 py-5 pointer-events-none">
        <span className="text-[13px] font-semibold tracking-tight text-stone-400 select-none">
          Hive Mind
        </span>
        <span className="text-[11px] text-stone-300 tabular-nums select-none">
          {Math.round(transform.zoom * 100)}%
        </span>
      </header>

      {/* Rubber-band selection box */}
      {selectionBox && (
        <div
          style={{
            position: 'fixed',
            left: selectionBox.x,
            top: selectionBox.y,
            width: selectionBox.w,
            height: selectionBox.h,
            background: 'rgba(59, 130, 246, 0.07)',
            border: '1.5px solid rgba(59, 130, 246, 0.4)',
            borderRadius: 3,
            pointerEvents: 'none',
            zIndex: 25,
          }}
        />
      )}

      {notes.length === 0 && imageNodes.length === 0 && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
          <p className="text-[12px] text-stone-300 text-center leading-6 select-none">
            Click to create a note · Drag an image onto the canvas · Hold <kbd className="font-sans">Space</kbd> + drag to pan
          </p>
        </div>
      )}
    </div>
  );
}
