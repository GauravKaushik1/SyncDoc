const Y = require('yjs');
const Document = require('../models/Document');

// In-memory store for active collaborative rooms
// Map<docId, { ydoc: Y.Doc, users: Map<socketId, UserPresence>, saveTimeout: NodeJS.Timeout }>
const rooms = new Map();

// Helper: Convert plain JSON AST array into Yjs nested CRDT structures
function hydrateYArrayFromAst(yArray, astNodes) {
  astNodes.forEach((node) => {
    const yNode = new Y.Map();
    yNode.set('nodeId', node.nodeId);
    yNode.set('type', node.type);
    yNode.set('attributes', node.attributes || {});
    yNode.set('parentId', node.parentId || null);
    yNode.set('depth', node.depth || 0);
    yNode.set('path', node.path || '');

    const yText = new Y.Text();
    yText.insert(0, node.content || '');
    yNode.set('content', yText);

    const yChildren = new Y.Array();
    if (node.children && node.children.length > 0) {
      hydrateYArrayFromAst(yChildren, node.children);
    }
    yNode.set('children', yChildren);

    yArray.push([yNode]);
  });
}

// Helper: Convert Yjs CRDT structures back to plain JSON AST for MongoDB validation & saving
function serializeYArrayToAst(yArray) {
  return yArray.toArray().map((yNode) => {
    const yText = yNode.get('content');
    const yChildren = yNode.get('children');
    return {
      nodeId: yNode.get('nodeId'),
      type: yNode.get('type'),
      content: yText ? yText.toString() : '',
      attributes: yNode.get('attributes') || {},
      parentId: yNode.get('parentId') || null,
      depth: yNode.get('depth') || 0,
      path: yNode.get('path') || '',
      children: yChildren ? serializeYArrayToAst(yChildren) : [],
    };
  });
}

// Debounced save to MongoDB (runs Week 1 recursive pre-save hook)
function scheduleDatabaseSave(docId, room) {
  if (room.saveTimeout) clearTimeout(room.saveTimeout);

  room.saveTimeout = setTimeout(async () => {
    try {
      const dbDoc = await Document.findById(docId);
      if (!dbDoc) return;

      const yAstRoot = room.ydoc.getArray('astRoot');
      dbDoc.astRoot = serializeYArrayToAst(yAstRoot);
      await dbDoc.save(); // Runs recursive AST validation
      console.log(`[SyncDoc] Persisted CRDT state to MongoDB for doc ${docId}`);
    } catch (err) {
      console.error(`[SyncDoc] DB Persistence Error for ${docId}:`, err.message);
    }
  }, 1500);
}

async function getOrCreateRoom(docId) {
  if (rooms.has(docId)) return rooms.get(docId);

  const dbDoc = await Document.findById(docId);
  if (!dbDoc) throw new Error('Document not found');

  const ydoc = new Y.Doc();
  const yAstRoot = ydoc.getArray('astRoot');

  ydoc.transact(() => {
    hydrateYArrayFromAst(yAstRoot, dbDoc.astRoot);
  });

  const room = {
    ydoc,
    users: new Map(),
    saveTimeout: null,
  };

  ydoc.on('update', () => {
    scheduleDatabaseSave(docId, room);
  });

  rooms.set(docId, room);
  return room;
}

function broadcastPresence(io, docId, room) {
  const activeUsers = Array.from(room.users.values());
  io.to(docId).emit('presence-update', activeUsers);
}

function initYjsSocketServer(io) {
  io.on('connection', (socket) => {
    let currentDocId = null;

    // 1. User joins a document room
    socket.on('join-document', async ({ docId, user }) => {
      try {
        currentDocId = docId;
        socket.join(docId);

        const room = await getOrCreateRoom(docId);
        room.users.set(socket.id, {
          socketId: socket.id,
          name: user?.name || `Engineer_${socket.id.slice(0, 4)}`,
          color: user?.color || '#3b82f6',
          focusedNodeId: null, // Tracks localized block-locking
        });

        // Send full initial Yjs binary state vector to the joining client
        const initialState = Y.encodeStateAsUpdate(room.ydoc);
        socket.emit('sync-initial-state', Array.from(initialState));

        broadcastPresence(io, docId, room);
      } catch (err) {
        socket.emit('sync-error', err.message);
      }
    });

    // 2. Receive incremental Yjs CRDT binary delta from client and broadcast to peers
    socket.on('yjs-update', ({ docId, update }) => {
      const room = rooms.get(docId);
      if (!room) return;

      const updateUint8 = new Uint8Array(update);
      Y.applyUpdate(room.ydoc, updateUint8, socket.id);

      // Broadcast CRDT delta to everyone else in the room
      socket.to(docId).emit('yjs-update', update);
    });

    // 3. Localized operational block-locking (focus/blur tracking)
    socket.on('block-focus', ({ docId, nodeId }) => {
      const room = rooms.get(docId);
      if (!room || !room.users.has(socket.id)) return;

      const userState = room.users.get(socket.id);
      userState.focusedNodeId = nodeId;
      broadcastPresence(io, docId, room);
    });

    // 4. Cleanup on disconnect
    socket.on('disconnect', () => {
      if (!currentDocId || !rooms.has(currentDocId)) return;
      const room = rooms.get(currentDocId);
      room.users.delete(socket.id);
      broadcastPresence(io, currentDocId, room);

      // Free memory if room is empty (after ensuring pending DB save flushes)
      if (room.users.size === 0 && !room.saveTimeout) {
        rooms.delete(currentDocId);
      }
    });
  });
}

module.exports = { initYjsSocketServer };
