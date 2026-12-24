const Y = require('yjs');
const Document = require('../models/Document');

const rooms = new Map();

function hydrateYArrayFromAst(yArray, yTextsMap, astNodes) {
  astNodes.forEach((node) => {
    const yNode = new Y.Map();
    yArray.push([yNode]);

    const nodeId = String(node.nodeId);
    yNode.set('nodeId', nodeId);
    yNode.set('type', String(node.type || 'paragraph'));
    yNode.set('attributes', node.attributes ? JSON.parse(JSON.stringify(node.attributes)) : {});
    yNode.set('parentId', node.parentId ? String(node.parentId) : null);
    yNode.set('depth', Number(node.depth || 0));
    yNode.set('path', String(node.path || ''));

    // Store character-level Y.Text in a dedicated top-level Y.Map keyed by nodeId
    const yText = new Y.Text();
    yTextsMap.set(nodeId, yText);
    if (node.content) {
      yText.insert(0, String(node.content));
    }

    const yChildren = new Y.Array();
    yNode.set('children', yChildren);
    if (Array.isArray(node.children) && node.children.length > 0) {
      hydrateYArrayFromAst(yChildren, yTextsMap, node.children);
    }
  });
}

function serializeYArrayToAst(yArray, yTextsMap) {
  return yArray.toArray().map((yNode) => {
    const nodeId = yNode.get('nodeId');
    const yText = yTextsMap.get(nodeId);
    const yChildren = yNode.get('children');
    return {
      nodeId,
      type: yNode.get('type'),
      content: yText ? yText.toString() : '',
      attributes: yNode.get('attributes') || {},
      parentId: yNode.get('parentId') || null,
      depth: yNode.get('depth') || 0,
      path: yNode.get('path') || '',
      children: yChildren ? serializeYArrayToAst(yChildren, yTextsMap) : [],
    };
  });
}

function scheduleDatabaseSave(docId, room) {
  if (room.saveTimeout) clearTimeout(room.saveTimeout);

  room.saveTimeout = setTimeout(async () => {
    try {
      const dbDoc = await Document.findById(docId);
      if (!dbDoc) return;

      const yAstRoot = room.ydoc.getArray('astRoot');
      const yTextsMap = room.ydoc.getMap('blockTexts');
      dbDoc.astRoot = serializeYArrayToAst(yAstRoot, yTextsMap);
      await dbDoc.save();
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

  const plainDoc = dbDoc.toObject();
  const ydoc = new Y.Doc();
  const yAstRoot = ydoc.getArray('astRoot');
  const yTextsMap = ydoc.getMap('blockTexts');

  ydoc.transact(() => {
    hydrateYArrayFromAst(yAstRoot, yTextsMap, plainDoc.astRoot || []);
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
  io.to(docId).emit('presence-update', Array.from(room.users.values()));
}

function initYjsSocketServer(io) {
  io.on('connection', (socket) => {
    let currentDocId = null;

    socket.on('join-document', async ({ docId, user }) => {
      try {
        currentDocId = docId;
        socket.join(docId);

        const room = await getOrCreateRoom(docId);
        room.users.set(socket.id, {
          socketId: socket.id,
          name: user?.name || `Engineer_${socket.id.slice(0, 4)}`,
          color: user?.color || '#3b82f6',
          focusedNodeId: null,
        });

        const initialState = Y.encodeStateAsUpdate(room.ydoc);
        socket.emit('sync-initial-state', Array.from(initialState));
        broadcastPresence(io, docId, room);
      } catch (err) {
        console.error('[SyncDoc] join-document stack trace:', err);
        socket.emit('sync-error', err.message);
      }
    });

    socket.on('yjs-update', ({ docId, update }) => {
      const room = rooms.get(docId);
      if (!room) return;
      Y.applyUpdate(room.ydoc, new Uint8Array(update), socket.id);
      socket.to(docId).emit('yjs-update', update);
    });

    socket.on('block-focus', ({ docId, nodeId }) => {
      const room = rooms.get(docId);
      if (!room || !room.users.has(socket.id)) return;
      room.users.get(socket.id).focusedNodeId = nodeId;
      broadcastPresence(io, docId, room);
    });

    socket.on('disconnect', () => {
      if (!currentDocId || !rooms.has(currentDocId)) return;
      const room = rooms.get(currentDocId);
      room.users.delete(socket.id);
      broadcastPresence(io, currentDocId, room);
      if (room.users.size === 0 && !room.saveTimeout) {
        rooms.delete(currentDocId);
      }
    });
  });
}

module.exports = { initYjsSocketServer };
