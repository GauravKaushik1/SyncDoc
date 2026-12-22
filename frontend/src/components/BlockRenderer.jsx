import React from 'react';

const BlockRenderer = ({
  node,
  collaborators,
  mySocketId,
  onFocusBlock,
  onBlurBlock,
  onUpdateContent,
  onUpdateAttributes,
  onDeleteBlock,
  onAddChildBlock,
}) => {
  const isContainer = ['callout', 'quote', 'bullet_list'].includes(node.type);

  // Check if another user currently holds the localized lock on this block
  const activeLockUser = collaborators.find(
    (u) => u.focusedNodeId === node.nodeId && u.socketId !== mySocketId
  );
  const isLockedByOther = Boolean(activeLockUser);

  return (
    <div
      style={{
        border: isLockedByOther
          ? `2px solid ${activeLockUser.color}`
          : '1px solid #e2e8f0',
        borderRadius: '6px',
        padding: '10px 12px',
        marginBottom: '10px',
        marginLeft: `${(node.depth || 0) * 20}px`,
        backgroundColor: isLockedByOther
          ? '#fefce8'
          : node.type === 'callout'
          ? '#f8fafc'
          : '#ffffff',
        position: 'relative',
        transition: 'border-color 0.15s ease',
      }}
    >
      {/* Live Collaborator Lock Badge */}
      {isLockedByOther && (
        <div
          style={{
            position: 'absolute',
            top: '-11px',
            right: '10px',
            backgroundColor: activeLockUser.color,
            color: '#fff',
            fontSize: '11px',
            fontWeight: 'bold',
            padding: '2px 8px',
            borderRadius: '10px',
          }}
        >
          🔒 {activeLockUser.name} is editing...
        </div>
      )}

      {/* Block Metadata Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: '12px',
          color: '#64748b',
          marginBottom: '6px',
        }}
      >
        <span>
          <strong>{node.type.toUpperCase()}</strong> • ID: <code>{node.nodeId}</code>
        </span>
        <div style={{ display: 'flex', gap: '8px' }}>
          {isContainer && (
            <button
              type="button"
              disabled={isLockedByOther}
              onClick={() => onAddChildBlock(node.nodeId)}
            >
              + Nest Block
            </button>
          )}
          <button
            type="button"
            disabled={isLockedByOther}
            onClick={() => onDeleteBlock(node.nodeId)}
            style={{ color: isLockedByOther ? '#94a3b8' : '#ef4444' }}
          >
            Delete
          </button>
        </div>
      </div>

      {/* Block Body by AST Type */}
      {node.type === 'heading' && (
        <input
          type="text"
          value={node.content}
          disabled={isLockedByOther}
          onFocus={() => onFocusBlock(node.nodeId)}
          onBlur={onBlurBlock}
          onChange={(e) => onUpdateContent(node.nodeId, e.target.value)}
          placeholder="Heading..."
          style={{ width: '100%', fontSize: '20px', fontWeight: 'bold', border: 'none', outline: 'none', background: 'transparent' }}
        />
      )}

      {node.type === 'paragraph' && (
        <textarea
          rows={2}
          value={node.content}
          disabled={isLockedByOther}
          onFocus={() => onFocusBlock(node.nodeId)}
          onBlur={onBlurBlock}
          onChange={(e) => onUpdateContent(node.nodeId, e.target.value)}
          placeholder="Write paragraph..."
          style={{ width: '100%', fontSize: '15px', border: 'none', outline: 'none', resize: 'vertical', background: 'transparent' }}
        />
      )}

      {node.type === 'code' && (
        <div>
          <select
            value={node.attributes?.language || 'javascript'}
            disabled={isLockedByOther}
            onChange={(e) =>
              onUpdateAttributes(node.nodeId, { ...node.attributes, language: e.target.value })
            }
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
            disabled={isLockedByOther}
            onFocus={() => onFocusBlock(node.nodeId)}
            onBlur={onBlurBlock}
            onChange={(e) => onUpdateContent(node.nodeId, e.target.value)}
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
            disabled={isLockedByOther}
            onFocus={() => onFocusBlock(node.nodeId)}
            onBlur={onBlurBlock}
            onChange={(e) => onUpdateContent(node.nodeId, e.target.value)}
            placeholder={`${node.type} summary...`}
            style={{ width: '100%', fontStyle: 'italic', border: 'none', outline: 'none', marginBottom: '8px', background: 'transparent' }}
          />
          {node.children?.map((child) => (
            <BlockRenderer
              key={child.nodeId}
              node={child}
              collaborators={collaborators}
              mySocketId={mySocketId}
              onFocusBlock={onFocusBlock}
              onBlurBlock={onBlurBlock}
              onUpdateContent={onUpdateContent}
              onUpdateAttributes={onUpdateAttributes}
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
