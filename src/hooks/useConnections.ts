import { useState, useCallback } from 'react';
import { nanoid } from 'nanoid';
import type { Connection } from '../types';

export function useConnections() {
  const [connections, setConnections] = useState<Connection[]>([]);

  const addConnection = useCallback((fromId: string, toId: string) => {
    setConnections((prev) => {
      const exists = prev.some(
        (c) =>
          (c.fromId === fromId && c.toId === toId) ||
          (c.fromId === toId && c.toId === fromId),
      );
      if (exists) return prev;
      return [...prev, { id: nanoid(), fromId, toId }];
    });
  }, []);

  const removeConnectionsForItem = useCallback((itemId: string) => {
    setConnections((prev) =>
      prev.filter((c) => c.fromId !== itemId && c.toId !== itemId),
    );
  }, []);

  return { connections, addConnection, removeConnectionsForItem };
}
