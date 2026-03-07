import { useState, useCallback } from 'react';
import { nanoid } from 'nanoid';
import type { Connection } from '../types';

export function useConnections() {
  const [connections, setConnections] = useState<Connection[]>([]);

  const addConnection = useCallback((fromNoteId: string, toNoteId: string) => {
    setConnections((prev) => {
      const exists = prev.some(
        (c) =>
          (c.fromNoteId === fromNoteId && c.toNoteId === toNoteId) ||
          (c.fromNoteId === toNoteId && c.toNoteId === fromNoteId),
      );
      if (exists) return prev;
      return [...prev, { id: nanoid(), fromNoteId, toNoteId }];
    });
  }, []);

  const removeConnectionsForNote = useCallback((noteId: string) => {
    setConnections((prev) =>
      prev.filter((c) => c.fromNoteId !== noteId && c.toNoteId !== noteId),
    );
  }, []);

  return { connections, addConnection, removeConnectionsForNote };
}
