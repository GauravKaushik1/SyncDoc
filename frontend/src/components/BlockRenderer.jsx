import React from 'react';

const BlockRenderer = ({ node, onUpdateBlock, onDeleteBlock, onAddChildBlock }) => {
  const isContainer = ['callout', 'quote', 'bullet_list'].includes(node.type);

  const handleContentChange = (e) => {
    onUpdateBlock(node.nodeId, { content: e.target.value });
  };

  const handleLanguageChange = (e) => {
    onUpdateBlock(node.nodeId, {
      attributes: { ...node.attributes, language: e.target.value },
    });
  };

  return (
    <div
      style={{
        border: '1px solid #e2e8f0',
        borderRadius: '6px',
        padding: '10px 12px',
        marginBottom: '10px',
        marginLeft: `${node.depth * 20}px`,
        backgroundColor: node.type === 'callout' ? '#f8fafc' : '#ffffff',
      }}
    >
      {/* Block Metadata Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: '#64748b', marginBottom: '6px' }}>
        <span>
          <strong>{node.type.toUpperCase()}</strong> • ID: <code>{node.nodeId}</code>
          {node.path && <span> • Path: {node.path}</span>}
        </span>
        <div style={{ display: 'flex', gap: '8px' }}>
          {isContainer && (
            <button type="button" onClick={() => onAddChildBlock(node.nodeId)}>
              + Nest Block
            </button>
          )}
          <button type="button" onClick={() => onDeleteBlock(node.nodeId)} style={{ color: '#ef4444' }}>
            Delete
          </button>
        </div>
      </div>

      {/* Block Body by AST Type */}
      {node.type === 'heading' && (
        <input
          type="text"
          value={node.content}
          onChange={handleContentChange}
          placeholder="Heading..."
          style={{ width: '100%', fontSize: '20px', fontWeight: 'bold', border: 'none', outline: 'none' }}
        />
      )}

      {node.type === 'paragraph' && (
        <textarea
          rows={2}
          value={node.content}
          onChange={handleContentChange}
          placeholder="Write paragraph..."
          style={{ width: '100%', fontSize: '15px', border: 'none', outline: 'none', resize: 'vertical' }}
        />
      )}

      {node.type === 'code' && (
        <div>
          <select
            value={node.attributes?.language || 'javascript'}
            onChange={handleLanguageChange}
            style={{ marginBottom: '6px', fontSize: '12px' }}
          >
            <option value="javascript">JavaScript</option>
            <option value="python">Python</option>
            <option value="json">JSON</option>
            <option value="bash">Bash</option>
          </select>
          <textarea
            rows={4}
            value={node.content}
            onChange={handleContentChange}
            placeholder="// Write code snippet..."
            style={{
              width: '100%',
              fontFamily: 'monospace',
              backgroundColor: '#0f172a',
              color: '#f8fafc',
              padding: '8px',
              borderRadius: '4px',
            }}
          />
        </div>
      )}

      {isContainer && (
        <div>
          <input
            type="text"
            value={node.content}
            onChange={handleContentChange}
            placeholder={`${node.type} summary...`}
            style={{ width: '100%', fontStyle: 'italic', border: 'none', outline: 'none', marginBottom: '8px' }}
          />
          {/* Recursively render child AST nodes */}
          {node.children?.map((child) => (
            <BlockRenderer
              key={child.nodeId}
              node={child}
              onUpdateBlock={onUpdateBlock}
              onDeleteBlock={onDeleteBlock}
              onAddChildBlock={onAddChildBlock}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default BlockRenderer;
