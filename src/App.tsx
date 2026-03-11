import { Canvas } from './components/Canvas';
import { useNotes } from './hooks/useNotes';
import { useConnections } from './hooks/useConnections';
import { useImageNodes } from './hooks/useImageNodes';

export default function App() {
  const { notes, createNote, updateNote, deleteNote } = useNotes();
  const { imageNodes, createImageNode, updateImageNode, deleteImageNode } = useImageNodes();
  const { connections, addConnection, removeConnectionsForItem } = useConnections();

  return (
    <Canvas
      notes={notes}
      createNote={createNote}
      updateNote={updateNote}
      deleteNote={(id) => { deleteNote(id); removeConnectionsForItem(id); }}
      imageNodes={imageNodes}
      createImageNode={createImageNode}
      updateImageNode={updateImageNode}
      deleteImageNode={(id) => { deleteImageNode(id); removeConnectionsForItem(id); }}
      connections={connections}
      addConnection={addConnection}
    />
  );
}
