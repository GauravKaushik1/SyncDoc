import React, { useState, useEffect } from 'react';
import { fetchDocumentById, updateDocument } from '../api/documentApi';
import BlockRenderer from './BlockRenderer';

const BlockEditor = ({ documentId, onBack }) => {
  const [doc, setDoc] = useState(null);
  const [status, setStatus] = useState('');

  useEffect(() => {
    const loadDoc = async () => {
      const res = await fetchDocumentById(documentId);
      if (res.success) setDoc(res.data);
    };
    loadDoc();
  }, [documentId]);

  // Recursive helper to update a specific node in the AST
  const updateAstNode = (nodes, targetId, updates) =>
    nodes.map((node) => {
      if (node.nodeId === targetId) {
        return { ...node, ...updates };
      }
      if (node.children?.length) {
        return { ...node, children: updateAstNode(node.children, targetId, updates) };
      }
      return node;
    });

  // Recursive helper to delete a node from the AST
  const deleteAstNode = (nodes, targetId) =>
    nodes
      .filter((node) => node.nodeId !== targetId)
      .map((node) => ({
        ...node,
        children: node.children ? deleteAstNode(node.children, targetId) : [],
      }));

  // Recursive helper to append a child node inside a container block
  const appendChildNode = (nodes, parentId, newNode) =>
    nodes.map((node) => {
      if (node.nodeId === parentId) {
        return { ...node, children: [...(node.children || []), newNode] };
      }
      if (node.children?.length) {
        return { ...node, children: appendChildNode(node.children, parentId, newNode) };
      }
      return node;
    });

  const createNewNode = (type) => ({
    nodeId: `node-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    type,
    content: '',
    attributes: type === 'code' ? { language: 'javascript' } : { level: 2 },
    children: [],
  });

  const handleAddTopBlock = (type) => {
    setDoc((prev) => ({
      ...prev,
      astRoot: [...prev.astRoot, createNewNode(type)],
    }));
  };

  const handleAddChildBlock = (parentId) => {
    setDoc((prev) => ({
      ...prev,
      astRoot: appendChildNode(prev.astRoot, parentId, createNewNode('paragraph')),
    }));
  };

  const handleUpdateBlock = (nodeId, updates) => {
    setDoc((prev) => ({
      ...prev,
      astRoot: updateAstNode(prev.astRoot, nodeId, updates),
    }));
  };

  const handleDeleteBlock = (nodeId) => {
    setDoc((prev) => ({
      ...prev,
      astRoot: deleteAstNode(prev.astRoot, nodeId),
    }));
  };

  const handleSave = async () => {
    setStatus('Validating & saving AST...');
    const res = await updateDocument(doc._id, {
      title: doc.title,
      astRoot: doc.astRoot,
    });
    if (res.success) {
      setDoc(res.data); // Updates paths/depths returned from pre-save hook
      setStatus('Saved & AST validated!');
    } else {
      setStatus(`Validation Error: ${res.message}`);
    }
  };

  if (!doc) return <p>Loading AST document...</p>;

  return (
    <div style={{ maxWidth: '850px', margin: '0 auto', padding: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px' }}>
        <button onClick={onBack}>← Back to Documents</button>
        <div>
          <span style={{ marginRight: '12px', fontSize: '13px', color: '#475569' }}>{status}</span>
          <button onClick={handleSave} style={{ padding: '6px 14px', fontWeight: 'bold' }}>
            Save AST
          </button>
        </div>
      </div>

      <input
        type="text"
        value={doc.title}
        onChange={(e) => setDoc({ ...doc, title: e.target.value })}
        style={{ fontSize: '26px', fontWeight: 'bold', width: '100%', marginBottom: '16px', padding: '6px' }}
      />

      {/* Block Insertion Toolbar */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '20px' }}>
        <button onClick={() => handleAddTopBlock('heading')}>+ Heading</button>
        <button onClick={() => handleAddTopBlock('paragraph')}>+ Paragraph</button>
        <button onClick={() => handleAddTopBlock('code')}>+ Code Block</button>
        <button onClick={() => handleAddTopBlock('callout')}>+ Callout (Container)</button>
      </div>

      {/* Render AST Nodes */}
      {doc.astRoot.map((node) => (
        <BlockRenderer
          key={node.nodeId}
          node={node}
          onUpdateBlock={handleUpdateBlock}
          onDeleteBlock={handleDeleteBlock}
          onAddChildBlock={handleAddChildBlock}
        />
      ))}
    </div>
  );
};

export default BlockEditor;
