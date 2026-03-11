import { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Trash2, ImageIcon } from 'lucide-react';
import { nanoid } from 'nanoid';
import { cn } from '../lib/utils';
import type { Note, NoteImage } from '../types';

interface NoteEditorProps {
  note: Note | null;
  onClose: () => void;
  onUpdate: (id: string, updates: Partial<Note>) => void;
  onDelete: (id: string) => void;
}

function EditorPanel({
  note,
  onClose,
  onUpdate,
  onDelete,
}: {
  note: Note;
  onClose: () => void;
  onUpdate: (id: string, updates: Partial<Note>) => void;
  onDelete: (id: string) => void;
}) {
  const titleRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => titleRef.current?.focus(), 200);
    return () => clearTimeout(t);
  }, [note.id]);

  // ── Image helpers ──────────────────────────────────────────────────────────

  const addImages = useCallback(
    (files: File[]) => {
      const imageFiles = files.filter((f) => f.type.startsWith('image/'));
      if (!imageFiles.length) return;
      const newImages: NoteImage[] = imageFiles.map((f) => ({
        id: nanoid(),
        url: URL.createObjectURL(f),
      }));
      onUpdate(note.id, { images: [...note.images, ...newImages] });
    },
    [note.id, note.images, onUpdate],
  );

  const removeImage = useCallback(
    (imgId: string) => {
      const img = note.images.find((i) => i.id === imgId);
      if (img) URL.revokeObjectURL(img.url);
      onUpdate(note.id, { images: note.images.filter((i) => i.id !== imgId) });
    },
    [note.id, note.images, onUpdate],
  );

  // ── Paste ──────────────────────────────────────────────────────────────────

  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = Array.from(e.clipboardData?.items ?? []);
      const imageItem = items.find((item) => item.type.startsWith('image/'));
      if (!imageItem) return;
      const file = imageItem.getAsFile();
      if (!file) return;
      e.preventDefault();
      addImages([file]);
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [addImages]);

  // ── Drag & drop ────────────────────────────────────────────────────────────

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    // Only clear if leaving the panel entirely (not crossing child elements)
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsDragOver(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    addImages(Array.from(e.dataTransfer.files));
  };

  // ── Other ──────────────────────────────────────────────────────────────────

  const handleDelete = () => {
    onClose();
    setTimeout(() => onDelete(note.id), 300);
  };

  const date = new Date(note.createdAt).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <motion.div
      className="relative bg-white rounded-2xl border border-stone-200/60 flex flex-col overflow-hidden pointer-events-auto"
      style={{ width: 680, maxHeight: '80vh', minHeight: 480 }}
      initial={{ opacity: 0, scale: 0.96, y: 6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, y: 6 }}
      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Drop overlay */}
      <AnimatePresence>
        {isDragOver && (
          <motion.div
            className="absolute inset-0 z-20 rounded-2xl border-2 border-dashed border-blue-300 bg-blue-50/70 flex flex-col items-center justify-center gap-2 pointer-events-none"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.1 }}
          >
            <ImageIcon size={28} className="text-blue-300" strokeWidth={1.5} />
            <p className="text-[13px] text-blue-400 font-medium">Drop to add image</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <motion.div
        className="flex items-start gap-4 px-8 pt-8 pb-5 shrink-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.15, delay: 0.1 }}
      >
        <input
          ref={titleRef}
          type="text"
          value={note.title}
          onChange={(e) => onUpdate(note.id, { title: e.target.value })}
          placeholder="Untitled"
          className="flex-1 text-[22px] font-semibold text-stone-900 bg-transparent outline-none placeholder:text-stone-300 leading-tight"
        />
        <button
          onClick={onClose}
          className="mt-1 p-1 rounded-lg text-stone-300 hover:text-stone-500 hover:bg-stone-100 transition-colors shrink-0"
        >
          <X size={16} strokeWidth={2} />
        </button>
      </motion.div>

      {/* Divider */}
      <motion.div
        className="h-px bg-stone-100 mx-8 shrink-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.15, delay: 0.12 }}
      />

      {/* Scrollable content */}
      <motion.div
        className="flex-1 flex flex-col overflow-y-auto min-h-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2, delay: 0.15 }}
      >
        {/* Image grid */}
        {note.images.length > 0 && (
          <div
            className={cn(
              'px-8 pt-5 grid gap-3',
              note.images.length === 1 ? 'grid-cols-1' : 'grid-cols-2',
            )}
          >
            {note.images.map((img) => (
              <div key={img.id} className="relative group/img rounded-xl overflow-hidden bg-stone-100">
                <img
                  src={img.url}
                  alt=""
                  className="w-full object-cover max-h-72"
                  draggable={false}
                />
                <button
                  onClick={() => removeImage(img.id)}
                  className="absolute top-2 right-2 p-1 rounded-md bg-black/40 text-white opacity-0 group-hover/img:opacity-100 hover:bg-black/60 transition-all"
                >
                  <X size={12} strokeWidth={2.5} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Text area */}
        <textarea
          value={note.content}
          onChange={(e) => onUpdate(note.id, { content: e.target.value })}
          placeholder="Start writing…"
          className="flex-1 px-8 py-5 text-[14px] text-stone-700 bg-transparent outline-none resize-none placeholder:text-stone-300 leading-7 min-h-[200px]"
        />
      </motion.div>

      {/* Footer */}
      <motion.div
        className="flex items-center justify-between px-8 pb-6 pt-2 shrink-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.15, delay: 0.12 }}
      >
        <span className="text-[11px] text-stone-300">{date}</span>
        <button
          onClick={handleDelete}
          className="flex items-center gap-1.5 text-[11px] text-stone-300 hover:text-red-400 transition-colors"
        >
          <Trash2 size={11} />
          Delete
        </button>
      </motion.div>
    </motion.div>
  );
}

export function NoteEditor({ note, onClose, onUpdate, onDelete }: NoteEditorProps) {
  return (
    <AnimatePresence>
      {note && (
        <>
          <motion.div
            key="backdrop"
            className="fixed inset-0 z-40"
            style={{ background: 'rgba(0,0,0,0.08)' }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
          />
          <div
            key="editor"
            className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none"
          >
            <EditorPanel
              note={note}
              onClose={onClose}
              onUpdate={onUpdate}
              onDelete={onDelete}
            />
          </div>
        </>
      )}
    </AnimatePresence>
  );
}
