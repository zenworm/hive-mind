export type Side = 'top' | 'right' | 'bottom' | 'left';

export interface Note {
  id: string;
  x: number;
  y: number;
  title: string;
  content: string;
  createdAt: number;
}

export interface Connection {
  id: string;
  fromNoteId: string;
  toNoteId: string;
}

export interface CanvasTransform {
  x: number;
  y: number;
  zoom: number;
}
