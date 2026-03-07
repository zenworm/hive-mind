import { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Trash2 } from 'lucide-react';
import type { Note } from '../types';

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

  useEffect(() => {
    // Focus title after animation settles
    const t = setTimeout(() => titleRef.current?.focus(), 200);
    return () => clearTimeout(t);
  }, [note.id]);

  const handleDelete = () => {
    onClose();
    // Give close animation time to start before removing the note
    setTimeout(() => onDelete(note.id), 300);
  };

  const date = new Date(note.createdAt).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <motion.div
      layoutId={`note-card-${note.id}`}
      className="bg-white rounded-2xl border border-stone-200/60 flex flex-col overflow-hidden pointer-events-auto"
      style={{ width: 680, maxHeight: '80vh', minHeight: 480 }}
      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
    >
      {/* Header */}
      <motion.div
        className="flex items-start gap-4 px-8 pt-8 pb-5"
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
        className="h-px bg-stone-100 mx-8"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.15, delay: 0.12 }}
      />

      {/* Content */}
      <motion.div
        className="flex-1 flex flex-col min-h-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2, delay: 0.15 }}
      >
        <textarea
          value={note.content}
          onChange={(e) => onUpdate(note.id, { content: e.target.value })}
          placeholder="Start writing..."
          className="flex-1 px-8 py-5 text-[14px] text-stone-700 bg-transparent outline-none resize-none placeholder:text-stone-300 leading-7 min-h-[280px]"
        />
      </motion.div>

      {/* Footer */}
      <motion.div
        className="flex items-center justify-between px-8 pb-6 pt-2"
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
          {/* Backdrop */}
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

          {/* Editor centered in viewport */}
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
