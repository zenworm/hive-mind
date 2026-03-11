import { useState, useCallback } from 'react';
import { nanoid } from 'nanoid';
import type { Note } from '../types';

export function useNotes() {
  const [notes, setNotes] = useState<Note[]>([]);

  const createNote = useCallback((x: number, y: number): Note => {
    const note: Note = {
      id: nanoid(),
      x,
      y,
      title: '',
      content: '',
      images: [],
      createdAt: Date.now(),
    };
    setNotes((prev) => [...prev, note]);
    return note;
  }, []);

  const updateNote = useCallback((id: string, updates: Partial<Note>) => {
    setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, ...updates } : n)));
  }, []);

  const deleteNote = useCallback((id: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
  }, []);

  return { notes, createNote, updateNote, deleteNote };
}
