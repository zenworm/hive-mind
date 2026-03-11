import { motion } from 'framer-motion';
import { cn } from '../lib/utils';
import type { Note, Side } from '../types';

export const NOTE_W = 220;
export const NOTE_H = 140;

const ANCHOR_STYLE: Record<Side, React.CSSProperties> = {
  top:    { position: 'absolute', top: -5,  left: '50%', transform: 'translateX(-50%)' },
  right:  { position: 'absolute', top: '50%', right: -5, transform: 'translateY(-50%)' },
  bottom: { position: 'absolute', bottom: -5, left: '50%', transform: 'translateX(-50%)' },
  left:   { position: 'absolute', top: '50%', left: -5,  transform: 'translateY(-50%)' },
};

const SIDES: Side[] = ['top', 'right', 'bottom', 'left'];

function AnchorDot({
  side,
  onMouseDown,
}: {
  side: Side;
  onMouseDown: (e: React.MouseEvent) => void;
}) {
  return (
    <div
      className="w-2.5 h-2.5 rounded-full bg-white border-2 border-stone-400 opacity-0 group-hover/note:opacity-100 hover:border-blue-500 hover:scale-125 transition-all duration-100 cursor-crosshair z-20"
      style={ANCHOR_STYLE[side]}
      onMouseDown={(e) => {
        e.stopPropagation();
        onMouseDown(e);
      }}
    />
  );
}

interface NoteNodeProps {
  note: Note;
  isActive: boolean;
  isDragging: boolean;
  isSelected: boolean;
  isConnectionTarget: boolean;
  onMouseDown: (e: React.MouseEvent) => void;
  onAnchorMouseDown: (e: React.MouseEvent, side: Side) => void;
}

export function NoteNode({
  note,
  isActive,
  isDragging,
  isSelected,
  isConnectionTarget,
  onMouseDown,
  onAnchorMouseDown,
}: NoteNodeProps) {
  return (
    <div
      className={cn(
        'absolute',
        isActive
          ? 'pointer-events-none'
          : cn(
              'group/note',
              isDragging
                ? 'cursor-grabbing'
                : 'cursor-grab hover:-translate-y-0.5 transition-transform duration-150',
            ),
      )}
      style={{ left: note.x, top: note.y, width: NOTE_W, height: NOTE_H }}
      onMouseDown={(e) => {
        e.stopPropagation();
        onMouseDown(e);
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Animated card */}
      <motion.div
        className={cn(
          'absolute inset-0 rounded-2xl bg-white border overflow-hidden',
          isConnectionTarget
            ? 'border-blue-400 ring-2 ring-blue-300/50'
            : isSelected
            ? 'border-blue-400 ring-2 ring-blue-400/40'
            : cn(
                'border-stone-200/80 shadow-sm',
                !isActive &&
                  !isDragging &&
                  'group-hover/note:shadow-md group-hover/note:border-stone-300 transition-shadow duration-150',
              ),
        )}
        animate={{ opacity: isActive ? 0 : 1 }}
        transition={
          isDragging
            ? { layout: { duration: 0 }, opacity: { duration: 0.15 } }
            : { duration: 0.15 }
        }
      >
        <motion.div
          className="h-full flex flex-col"
          animate={{ opacity: isActive ? 0 : 1 }}
          transition={{ duration: 0.08 }}
        >
          {/* Image thumbnail */}
          {note.images.length > 0 && (
            <img
              src={note.images[0].url}
              alt=""
              className="w-full h-[70px] object-cover shrink-0"
              draggable={false}
            />
          )}
          <div className={cn('flex flex-col p-4 flex-1 min-h-0', note.images.length > 0 && 'pt-2.5')}>
            <p className="text-[13px] font-semibold text-stone-800 truncate mb-1 leading-tight">
              {note.title || <span className="text-stone-300 font-normal">Untitled</span>}
            </p>
            {note.images.length === 0 && (
              <p className="text-[12px] text-stone-400 leading-relaxed overflow-hidden">
                {note.content || <span className="text-stone-300">Empty note</span>}
              </p>
            )}
            {note.images.length > 0 && note.content && (
              <p className="text-[11px] text-stone-400 truncate">{note.content}</p>
            )}
          </div>
        </motion.div>
      </motion.div>

      {/* Anchor points — only show when not open */}
      {!isActive &&
        SIDES.map((side) => (
          <AnchorDot
            key={side}
            side={side}
            onMouseDown={(e) => onAnchorMouseDown(e, side)}
          />
        ))}
    </div>
  );
}
