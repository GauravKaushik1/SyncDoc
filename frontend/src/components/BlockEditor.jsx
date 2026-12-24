import React, { useState, useEffect, useMemo } from 'react';
import { fetchDocumentById, updateDocument } from '../api/documentApi';
import { useYjsDocument } from '../hooks/useYjsDocument';
import BlockRenderer from './BlockRenderer';

const USER_COLORS = ['#2563eb', '#16a34a', '#d97706', '#9333ea', '#e11d48'];

const BlockEditor = ({ documentId, onBack }) => {
  const [title, setTitle] = useState('Loading...');

  // Generate a session identity for this browser tab
  const currentUser = useMemo(
    () => ({
      name: `Engineer_${Math.floor(100 + Math.random() * 900)}`,
      color: USER_COLORS[Math.floor(Math.random() * USER_COLORS.length)],
    }),
    []
  );

 const {
    astNodes,
    collaborators,
    isSynced,
    syncError,
    updateBlockContent,
    updateBlockAttributes,
    addBlock,
    deleteBlock,
    setFocusedBlock,
  } = useYjsDocument(documentId, currentUser);

  useEffect(() => {
    fetchDocumentById(documentId).then((res) => {
      if (res.success) setTitle(res.data.title);
    });
  }, [documentId]);

  const handleTitleBlur = () => {
    updateDocument(documentId, { title });
  };

  // Identify current user's socketId from presence list
  const myPresence = collaborators.find((u) => u.name === currentUser.name);

 if (syncError) {
    return (
      <div style={{ padding: '20px', maxWidth: '650px', margin: '0 auto' }}>
        <button onClick={onBack}>← Back to Documents</button>
        <div style={{ marginTop: '12px', padding: '12px', backgroundColor: '#fee2e2', color: '#b91c1c', borderRadius: '6px' }}>
          <strong>Sync Error:</strong> {syncError}
        </div>
      </div>
    );
  }

  if (!isSynced) return <p style={{ padding: '20px' }}>Connecting to Yjs CRDT room...</p>;
  return (
    <div style={{ maxWidth: '850px', margin: '0 auto', padding: '20px' }}>
      {/* Top Navigation & Live Collaborator Presence Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '16px',
          paddingBottom: '12px',
          borderBottom: '1px solid #e2e8f0',
        }}
      >
        <button onClick={onBack}>← Back to Documents</button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '12px', color: '#64748b' }}>Active Engineers:</span>
          {collaborators.map((user) => (
            <span
              key={user.socketId}
              style={{
                backgroundColor: user.color,
                color: '#fff',
                padding: '3px 10px',
                borderRadius: '12px',
                fontSize: '12px',
                fontWeight: 'bold',
              }}
            >
              {user.name} {user.name === currentUser.name ? '(You)' : ''}
            </span>
          ))}
        </div>
      </div>

      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={handleTitleBlur}
        style={{ fontSize: '26px', fontWeight: 'bold', width: '100%', marginBottom: '16px', padding: '6px' }}
      />

      {/* Block Insertion Toolbar */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '20px' }}>
        <button onClick={() => addBlock('heading')}>+ Heading</button>
        <button onClick={() => addBlock('paragraph')}>+ Paragraph</button>
        <button onClick={() => addBlock('code')}>+ Code Block</button>
        <button onClick={() => addBlock('callout')}>+ Callout (Container)</button>
      </div>

      {/* Render Live CRDT AST Nodes */}
      {astNodes.map((node) => (
        <BlockRenderer
          key={node.nodeId}
          node={node}
          collaborators={collaborators}
          mySocketId={myPresence?.socketId}
          onFocusBlock={(nodeId) => setFocusedBlock(nodeId)}
          onBlurBlock={() => setFocusedBlock(null)}
          onUpdateContent={updateBlockContent}
          onUpdateAttributes={updateBlockAttributes}
          onDeleteBlock={deleteBlock}
          onAddChildBlock={(parentId) => addBlock('paragraph', parentId)}
        />
      ))}
    </div>
  );
};

export default BlockEditor;
