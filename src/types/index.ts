export type Side = 'top' | 'right' | 'bottom' | 'left';

export interface NoteImage {
  id: string;
  url: string; // blob: URL from URL.createObjectURL
}

export interface Note {
  id: string;
  x: number;
  y: number;
  title: string;
  content: string;
  images: NoteImage[];
  createdAt: number;
}

export interface Connection {
  id: string;
  fromId: string;
  toId: string;
}

export interface ImageNode {
  id: string;
  x: number;
  y: number;
  url: string;
  width: number;
  height: number;
  createdAt: number;
}

export interface CanvasTransform {
  x: number;
  y: number;
  zoom: number;
}
