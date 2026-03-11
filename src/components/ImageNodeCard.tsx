import { X } from 'lucide-react';
import { cn } from '../lib/utils';
import type { ImageNode, Side } from '../types';

const ANCHOR_STYLE: Record<Side, React.CSSProperties> = {
  top:    { position: 'absolute', top: -5,    left: '50%', transform: 'translateX(-50%)' },
  right:  { position: 'absolute', top: '50%', right: -5,   transform: 'translateY(-50%)' },
  bottom: { position: 'absolute', bottom: -5, left: '50%', transform: 'translateX(-50%)' },
  left:   { position: 'absolute', top: '50%', left: -5,    transform: 'translateY(-50%)' },
};

const SIDES: Side[] = ['top', 'right', 'bottom', 'left'];

interface ImageNodeCardProps {
  node: ImageNode;
  isDragging: boolean;
  isSelected: boolean;
  isConnectionTarget: boolean;
  onMouseDown: (e: React.MouseEvent) => void;
  onAnchorMouseDown: (e: React.MouseEvent, side: Side) => void;
  onDelete: () => void;
}

export function ImageNodeCard({
  node,
  isDragging,
  isSelected,
  isConnectionTarget,
  onMouseDown,
  onAnchorMouseDown,
  onDelete,
}: ImageNodeCardProps) {
  return (
    <div
      className={cn(
        'absolute group/imgnode',
        isDragging ? 'cursor-grabbing' : 'cursor-grab',
      )}
      style={{ left: node.x, top: node.y, width: node.width, height: node.height }}
      onMouseDown={(e) => {
        e.stopPropagation();
        onMouseDown(e);
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Image */}
      <div
        className={cn(
          'absolute inset-0 rounded-xl overflow-hidden',
          isConnectionTarget ? 'ring-2 ring-blue-400' : isSelected && 'ring-2 ring-blue-400/70',
        )}
      >
        <img
          src={node.url}
          alt=""
          className="w-full h-full object-cover select-none"
          draggable={false}
        />

        {/* Delete button */}
        <button
          className="absolute top-2 right-2 p-1 rounded-md bg-black/40 text-white opacity-0 group-hover/imgnode:opacity-100 hover:bg-black/60 transition-all z-10"
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
        >
          <X size={12} strokeWidth={2.5} />
        </button>
      </div>

      {/* Anchor points */}
      {SIDES.map((side) => (
        <div
          key={side}
          className="absolute w-2.5 h-2.5 rounded-full bg-white border-2 border-stone-400 opacity-0 group-hover/imgnode:opacity-100 hover:border-blue-500 hover:scale-125 transition-all duration-100 cursor-crosshair z-20"
          style={ANCHOR_STYLE[side]}
          onMouseDown={(e) => {
            e.stopPropagation();
            onAnchorMouseDown(e, side);
          }}
        />
      ))}
    </div>
  );
}
