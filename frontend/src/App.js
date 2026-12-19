// frontend/src/App.jsx
import React, { useState } from 'react';
import DocumentBrowser from './components/DocumentBrowser';
import BlockEditor from './components/BlockEditor';

function App() {
  const [activeDocId, setActiveDocId] = useState(null);

  return (
    <div>
      {activeDocId ? (
        <BlockEditor documentId={activeDocId} onBack={() => setActiveDocId(null)} />
      ) : (
        <DocumentBrowser onSelectDoc={(id) => setActiveDocId(id)} />
      )}
    </div>
  );
}

export default App;
