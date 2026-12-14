const mongoose = require('mongoose');
const { Schema } = mongoose;

const VALID_NODE_TYPES = [
  'paragraph',
  'heading',
  'code',
  'quote',
  'bullet_list',
  'list_item',
  'callout',
];

// Containers that are allowed to hold nested child blocks
const CONTAINER_TYPES = ['bullet_list', 'callout', 'quote'];

const AstNodeSchema = new Schema(
  {
    nodeId: {
      type: String,
      required: true,
    },
    type: {
      type: String,
      enum: VALID_NODE_TYPES,
      required: true,
      default: 'paragraph',
    },
    content: {
      type: String,
      default: '',
    },
    attributes: {
      language: { type: String, default: 'javascript' }, // For 'code' blocks
      level: { type: Number, min: 1, max: 6, default: 1 }, // For 'heading' blocks
    },
    parentId: {
      type: String,
      default: null,
    },
    depth: {
      type: Number,
      default: 0,
    },
    path: {
      type: String,
      default: '',
    },
  },
  { _id: false }
);

// Self-referencing recursive sub-document field
AstNodeSchema.add({
  children: [AstNodeSchema],
});

const DocumentSchema = new Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      default: 'Untitled Technical Spec',
    },
    owner: {
      type: String,
      default: 'Engineer_A',
    },
    astRoot: {
      type: [AstNodeSchema],
      default: () => [
        {
          nodeId: 'node-init-1',
          type: 'heading',
          content: 'System Architecture Specification',
          attributes: { level: 1 },
          children: [],
        },
        {
          nodeId: 'node-init-2',
          type: 'paragraph',
          content: 'Start typing or add a structural block below...',
          children: [],
        },
      ],
    },
  },
  { timestamps: true }
);

// Recursive pre-save hook to validate & trace block relationships
DocumentSchema.pre('save', function (next) {
  const seenNodeIds = new Set();
  const MAX_DEPTH = 6;

  function validateAndTraceTree(nodes, expectedParentId = null, currentDepth = 0, parentPath = 'root') {
    if (currentDepth > MAX_DEPTH) {
      throw new Error(`AST validation failed: Maximum nesting depth (${MAX_DEPTH}) exceeded.`);
    }

    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];

      // 1. Check duplicate or circular node IDs
      if (seenNodeIds.has(node.nodeId)) {
        throw new Error(`AST validation failed: Duplicate or circular nodeId detected (${node.nodeId}).`);
      }
      seenNodeIds.add(node.nodeId);

      // 2. Trace and sync parent-child relationships & materialized path
      node.parentId = expectedParentId;
      node.depth = currentDepth;
      node.path = `${parentPath}.${i}[${node.nodeId}]`;

      // 3. Enforce structural rules on children
      if (node.children && node.children.length > 0) {
        if (!CONTAINER_TYPES.includes(node.type)) {
          throw new Error(
            `AST validation failed: Node type "${node.type}" (${node.nodeId}) cannot contain child blocks.`
          );
        }
        validateAndTraceTree(node.children, node.nodeId, currentDepth + 1, node.path);
      }
    }
  }

  try {
    validateAndTraceTree(this.astRoot);
    next();
  } catch (err) {
    next(err);
  }
});

module.exports = mongoose.model('Document', DocumentSchema);
