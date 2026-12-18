// frontend/src/components/DocumentBrowser.jsx
import React, { useState, useEffect } from 'react';
import { fetchDocuments, createDocument } from '../api/documentApi';

const DocumentBrowser = ({ onSelectDoc }) => {
  const [documents, setDocuments] = useState([]);
  const [newTitle, setNewTitle] = useState('');

  const loadDocs = async () => {
    const res = await fetchDocuments();
    if (res.success) setDocuments(res.data);
  };

  useEffect(() => {
    loadDocs();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const res = await createDocument(newTitle);
    if (res.success) {
      setNewTitle('');
      onSelectDoc(res.data._id);
    }
  };

  return (
    <div style={{ maxWidth: '750px', margin: '0 auto', padding: '20px' }}>
      <h2>SyncDoc Workspace</h2>
      <form onSubmit={handleCreate} style={{ display: 'flex', gap: '8px', marginBottom: '24px' }}>
        <input
          type="text"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="New technical spec title..."
          style={{ flex: 1, padding: '8px' }}
        />
        <button type="submit" style={{ padding: '8px 16px' }}>
          Create Spec
        </button>
      </form>

      <div style={{ display: 'grid', gap: '12px' }}>
        {documents.map((doc) => (
          <div
            key={doc._id}
            onClick={() => onSelectDoc(doc._id)}
            style={{
              border: '1px solid #cbd5e1',
              borderRadius: '6px',
              padding: '14px',
              cursor: 'pointer',
            }}
          >
            <h3 style={{ margin: '0 0 6px 0' }}>{doc.title}</h3>
            <small style={{ color: '#64748b' }}>
              Owner: {doc.owner} • Last updated: {new Date(doc.updatedAt).toLocaleString()}
            </small>
          </div>
        ))}
      </div>
    </div>
  );
};

export default DocumentBrowser;
