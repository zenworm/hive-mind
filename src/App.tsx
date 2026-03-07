import { Canvas } from './components/Canvas';
import { useNotes } from './hooks/useNotes';
import { useConnections } from './hooks/useConnections';

export default function App() {
  const { notes, createNote, updateNote, deleteNote } = useNotes();
  const { connections, addConnection, removeConnectionsForNote } = useConnections();

  const handleDeleteNote = (id: string) => {
    deleteNote(id);
    removeConnectionsForNote(id);
  };

  return (
    <Canvas
      notes={notes}
      createNote={createNote}
      updateNote={updateNote}
      deleteNote={handleDeleteNote}
      connections={connections}
      addConnection={addConnection}
    />
  );
}
