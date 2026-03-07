import { useRef, useState, useEffect, useCallback } from 'react';
import type { Note, Connection, Side, CanvasTransform } from '../types';
import { NoteNode, NOTE_W, NOTE_H } from './NoteNode';
import { NoteEditor } from './NoteEditor';

// ─── Connection geometry helpers ─────────────────────────────────────────────

const SIDE_VEC: Record<Side, { x: number; y: number }> = {
  top:    { x: 0, y: -1 },
  right:  { x: 1,  y: 0 },
  bottom: { x: 0,  y: 1 },
  left:   { x: -1, y: 0 },
};

function getAnchorPoint(note: Note, side: Side) {
  return {
    x: side === 'left' ? note.x : side === 'right' ? note.x + NOTE_W : note.x + NOTE_W / 2,
    y: side === 'top'  ? note.y : side === 'bottom' ? note.y + NOTE_H : note.y + NOTE_H / 2,
  };
}

function getOpposingSides(a: Note, b: Note): { fromSide: Side; toSide: Side } {
  const dx = (b.x + NOTE_W / 2) - (a.x + NOTE_W / 2);
  const dy = (b.y + NOTE_H / 2) - (a.y + NOTE_H / 2);
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? { fromSide: 'right', toSide: 'left' } : { fromSide: 'left', toSide: 'right' };
  }
  return dy >= 0 ? { fromSide: 'bottom', toSide: 'top' } : { fromSide: 'top', toSide: 'bottom' };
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
    // Draft line: pull cp back from cursor toward origin
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const s = Math.min(strength, len * 0.4);
    cp2 = { x: to.x - (dx / len) * s, y: to.y - (dy / len) * s };
  }

  return `M ${from.x} ${from.y} C ${cp1.x} ${cp1.y} ${cp2.x} ${cp2.y} ${to.x} ${to.y}`;
}

// ─── Types ───────────────────────────────────────────────────────────────────

interface ConnectionDraft {
  fromNoteId: string;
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
  connections: Connection[];
  addConnection: (fromNoteId: string, toNoteId: string) => void;
}

// ─── Component ───────────────────────────────────────────────────────────────

export function Canvas({
  notes,
  createNote,
  updateNote,
  deleteNote,
  connections,
  addConnection,
}: CanvasProps) {
  const canvasRef = useRef<HTMLDivElement>(null);

  const [transform, setTransform] = useState<CanvasTransform>({ x: 0, y: 0, zoom: 1 });
  const transformRef = useRef(transform);
  transformRef.current = transform;

  const notesRef = useRef(notes);
  notesRef.current = notes;

  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [spaceHeld, setSpaceHeld] = useState(false);

  // Canvas pan refs
  const isSpaceHeld = useRef(false);
  const isPanning = useRef(false);
  const didPan = useRef(false);
  const lastMouse = useRef({ x: 0, y: 0 });

  // Note drag refs
  const draggingNoteId = useRef<string | null>(null);
  const draggingNotePos = useRef({ x: 0, y: 0 });
  const dragMoved = useRef(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  // Connection draft
  const connectionDraftRef = useRef<ConnectionDraft | null>(null);
  const [connectionDraft, setConnectionDraft] = useState<ConnectionDraft | null>(null);

  // ── Keyboard ────────────────────────────────────────────────────────────────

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
      if (e.code === 'Escape') setActiveNoteId(null);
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

  // ── Wheel zoom ──────────────────────────────────────────────────────────────

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const t = transformRef.current;
      const delta = e.ctrlKey ? e.deltaY * 0.01 : e.deltaY * 0.001;
      const factor = Math.exp(-delta);
      const newZoom = Math.min(4, Math.max(0.1, t.zoom * factor));
      const ratio = newZoom / t.zoom;
      setTransform({
        x: e.clientX - (e.clientX - t.x) * ratio,
        y: e.clientY - (e.clientY - t.y) * ratio,
        zoom: newZoom,
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // ── Mouse handlers ──────────────────────────────────────────────────────────

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (isSpaceHeld.current) {
      isPanning.current = true;
      didPan.current = false;
      lastMouse.current = { x: e.clientX, y: e.clientY };
      e.preventDefault();
    }
  }, []);

  const handleNoteMouseDown = useCallback((e: React.MouseEvent, note: Note) => {
    if (isSpaceHeld.current) return;
    draggingNoteId.current = note.id;
    draggingNotePos.current = { x: note.x, y: note.y };
    dragMoved.current = false;
    lastMouse.current = { x: e.clientX, y: e.clientY };
  }, []);

  const handleAnchorMouseDown = useCallback((e: React.MouseEvent, note: Note, side: Side) => {
    e.stopPropagation();
    const anchor = getAnchorPoint(note, side);
    const draft: ConnectionDraft = {
      fromNoteId: note.id,
      fromSide: side,
      anchorX: anchor.x,
      anchorY: anchor.y,
      cursorX: anchor.x,
      cursorY: anchor.y,
    };
    connectionDraftRef.current = draft;
    setConnectionDraft(draft);
  }, []);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      // Connection draft takes priority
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

      if (draggingNoteId.current) {
        const dx = e.clientX - lastMouse.current.x;
        const dy = e.clientY - lastMouse.current.y;
        lastMouse.current = { x: e.clientX, y: e.clientY };

        if (!dragMoved.current && (Math.abs(dx) > 3 || Math.abs(dy) > 3)) {
          dragMoved.current = true;
          setDraggingId(draggingNoteId.current);
          document.body.style.cursor = 'grabbing';
        }

        if (dragMoved.current) {
          const zoom = transformRef.current.zoom;
          draggingNotePos.current = {
            x: draggingNotePos.current.x + dx / zoom,
            y: draggingNotePos.current.y + dy / zoom,
          };
          updateNote(draggingNoteId.current, {
            x: draggingNotePos.current.x,
            y: draggingNotePos.current.y,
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
    [updateNote],
  );

  const handleMouseUp = useCallback(
    (e: React.MouseEvent) => {
      // Complete or cancel a connection draft
      if (connectionDraftRef.current) {
        const draft = connectionDraftRef.current;
        const t = transformRef.current;
        const canvasX = (e.clientX - t.x) / t.zoom;
        const canvasY = (e.clientY - t.y) / t.zoom;

        const targetNote = notesRef.current.find(
          (n) =>
            n.id !== draft.fromNoteId &&
            canvasX >= n.x &&
            canvasX <= n.x + NOTE_W &&
            canvasY >= n.y &&
            canvasY <= n.y + NOTE_H,
        );

        if (targetNote) {
          addConnection(draft.fromNoteId, targetNote.id);
        } else {
          const newNote = createNote(canvasX - NOTE_W / 2, canvasY - NOTE_H / 2);
          addConnection(draft.fromNoteId, newNote.id);
          setActiveNoteId(newNote.id);
        }

        connectionDraftRef.current = null;
        setConnectionDraft(null);
        didPan.current = true; // block canvas click
        return;
      }

      // Commit or click-open a note drag
      if (draggingNoteId.current) {
        if (!dragMoved.current) {
          setActiveNoteId(draggingNoteId.current);
        } else {
          didPan.current = true; // block canvas click
        }
        draggingNoteId.current = null;
        dragMoved.current = false;
        setDraggingId(null);
        document.body.style.cursor = '';
        return;
      }

      isPanning.current = false;
    },
    [addConnection, createNote],
  );

  const handleCanvasClick = useCallback(
    (e: React.MouseEvent) => {
      if (didPan.current) {
        didPan.current = false;
        return;
      }
      if (isSpaceHeld.current) return;
      if (activeNoteId) return;

      const t = transformRef.current;
      const canvasX = (e.clientX - t.x) / t.zoom - NOTE_W / 2;
      const canvasY = (e.clientY - t.y) / t.zoom - NOTE_H / 2;
      const newNote = createNote(canvasX, canvasY);
      setActiveNoteId(newNote.id);
    },
    [activeNoteId, createNote],
  );

  // ── Derived state ───────────────────────────────────────────────────────────

  const activeNote = notes.find((n) => n.id === activeNoteId) ?? null;

  // Which note is the cursor hovering during a connection draw?
  const connectionTargetId = connectionDraft
    ? (notes.find(
        (n) =>
          n.id !== connectionDraft.fromNoteId &&
          connectionDraft.cursorX >= n.x &&
          connectionDraft.cursorX <= n.x + NOTE_W &&
          connectionDraft.cursorY >= n.y &&
          connectionDraft.cursorY <= n.y + NOTE_H,
      )?.id ?? null)
    : null;

  // ── Render ──────────────────────────────────────────────────────────────────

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
    >
      {/* Canvas world */}
      <div
        style={{
          position: 'absolute',
          transformOrigin: '0 0',
          transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.zoom})`,
          willChange: 'transform',
        }}
      >
        {/* Connection lines */}
        <svg
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: 0,
            height: 0,
            overflow: 'visible',
            pointerEvents: 'none',
          }}
        >
          {connections.map((conn) => {
            const fromNote = notes.find((n) => n.id === conn.fromNoteId);
            const toNote = notes.find((n) => n.id === conn.toNoteId);
            if (!fromNote || !toNote) return null;
            const { fromSide, toSide } = getOpposingSides(fromNote, toNote);
            const from = getAnchorPoint(fromNote, fromSide);
            const to = getAnchorPoint(toNote, toSide);
            return (
              <path
                key={conn.id}
                d={bezierPath(from, fromSide, to, toSide)}
                fill="none"
                stroke="#c8c3be"
                strokeWidth={1.5}
                strokeLinecap="round"
              />
            );
          })}

          {/* Draft line */}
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

        {/* Notes */}
        {notes.map((note) => (
          <NoteNode
            key={note.id}
            note={note}
            isActive={note.id === activeNoteId}
            isDragging={note.id === draggingId}
            isConnectionTarget={note.id === connectionTargetId}
            onMouseDown={(e) => handleNoteMouseDown(e, note)}
            onAnchorMouseDown={(e, side) => handleAnchorMouseDown(e, note, side)}
          />
        ))}
      </div>

      {/* Note editor overlay */}
      <NoteEditor
        note={activeNote}
        onClose={() => setActiveNoteId(null)}
        onUpdate={updateNote}
        onDelete={(id) => {
          deleteNote(id);
          setActiveNoteId(null);
        }}
      />

      {/* Top bar */}
      <header className="fixed top-0 left-0 right-0 z-30 flex items-center justify-between px-6 py-5 pointer-events-none">
        <span className="text-[13px] font-semibold tracking-tight text-stone-400 select-none">
          Hive Mind
        </span>
        <span className="text-[11px] text-stone-300 tabular-nums select-none">
          {Math.round(transform.zoom * 100)}%
        </span>
      </header>

      {/* Empty state hint */}
      {notes.length === 0 && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
          <p className="text-[12px] text-stone-300 text-center leading-6 select-none">
            Click anywhere to create a note
            <span className="mx-2 text-stone-200">·</span>
            Hold <kbd className="font-sans">Space</kbd> + drag to pan
            <span className="mx-2 text-stone-200">·</span>
            Scroll to zoom
          </p>
        </div>
      )}
    </div>
  );
}
