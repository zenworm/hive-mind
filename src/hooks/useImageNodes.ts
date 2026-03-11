import { useState, useCallback } from 'react';
import { nanoid } from 'nanoid';
import type { ImageNode } from '../types';

export function useImageNodes() {
  const [imageNodes, setImageNodes] = useState<ImageNode[]>([]);

  const createImageNode = useCallback(
    (x: number, y: number, url: string, width: number, height: number): ImageNode => {
      const node: ImageNode = { id: nanoid(), x, y, url, width, height, createdAt: Date.now() };
      setImageNodes((prev) => [...prev, node]);
      return node;
    },
    [],
  );

  const updateImageNode = useCallback((id: string, updates: Partial<ImageNode>) => {
    setImageNodes((prev) => prev.map((n) => (n.id === id ? { ...n, ...updates } : n)));
  }, []);

  const deleteImageNode = useCallback((id: string) => {
    setImageNodes((prev) => {
      const node = prev.find((n) => n.id === id);
      if (node) URL.revokeObjectURL(node.url);
      return prev.filter((n) => n.id !== id);
    });
  }, []);

  return { imageNodes, createImageNode, updateImageNode, deleteImageNode };
}
