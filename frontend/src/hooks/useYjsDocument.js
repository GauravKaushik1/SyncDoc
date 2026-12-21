import { useEffect, useRef, useState, useCallback } from 'react';
import * as Y from 'yjs';
import { io } from 'socket.io-client';

const SOCKET_URL = 'http://localhost:5000';

// Convert Y.Array CRDT into React-friendly JSON tree
function yArrayToJson(yArray) {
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
      children: yChildren ? yArrayToJson(yChildren) : [],
    };
  });
}

// Recursive finder for a Y.Map node inside Y.Array
function findYNodeById(yArray, targetId) {
  for (let i = 0; i < yArray.length; i++) {
    const yNode = yArray.get(i);
    if (yNode.get('nodeId') === targetId) {
      return { yNode, parentArray: yArray, index: i };
    }
    const yChildren = yNode.get('children');
    if (yChildren && yChildren.length > 0) {
      const found = findYNodeById(yChildren, targetId);
      if (found) return found;
    }
  }
  return null;
}

export function useYjsDocument(docId, currentUser) {
  const [astNodes, setAstNodes] = useState([]);
  const [collaborators, setCollaborators] = useState([]);
  const [isSynced, setIsSynced] = useState(false);

  const ydocRef = useRef(null);
  const socketRef = useRef(null);

  useEffect(() => {
    if (!docId) return;

    const ydoc = new Y.Doc();
    ydocRef.current = ydoc;
    const yAstRoot = ydoc.getArray('astRoot');

    const socket = io(SOCKET_URL);
    socketRef.current = socket;

    // Re-render React tree whenever any deep Yjs node/text changes
    const syncReactState = () => {
      setAstNodes(yArrayToJson(yAstRoot));
    };
    yAstRoot.observeDeep(syncReactState);

    // Emit local Yjs changes to Socket.io room
    ydoc.on('update', (update, origin) => {
      if (origin !== 'remote') {
        socket.emit('yjs-update', {
          docId,
          update: Array.from(update),
        });
      }
    });

    socket.on('connect', () => {
      socket.emit('join-document', { docId, user: currentUser });
    });

    socket.on('sync-initial-state', (stateArray) => {
      Y.applyUpdate(ydoc, new Uint8Array(stateArray), 'remote');
      syncReactState();
      setIsSynced(true);
    });

    socket.on('yjs-update', (updateArray) => {
      Y.applyUpdate(ydoc, new Uint8Array(updateArray), 'remote');
    });

    socket.on('presence-update', (users) => {
      setCollaborators(users);
    });

    return () => {
      yAstRoot.unobserveDeep(syncReactState);
      socket.disconnect();
      ydoc.destroy();
    };
  }, [docId, currentUser]);

  // CRDT Character-level text replacement (diffing minimal delta)
  const updateBlockContent = useCallback((nodeId, newText) => {
    const ydoc = ydocRef.current;
    if (!ydoc) return;
    const yAstRoot = ydoc.getArray('astRoot');
    const found = findYNodeById(yAstRoot, nodeId);
    if (!found) return;

    const yText = found.yNode.get('content');
    const oldText = yText.toString();
    if (oldText === newText) return;

    ydoc.transact(() => {
      // Compute minimal prefix/suffix diff so concurrent typing in the same block merges cleanly
      let start = 0;
      while (start < oldText.length && start < newText.length && oldText[start] === newText[start]) {
        start++;
      }
      let oldEnd = oldText.length - 1;
      let newEnd = newText.length - 1;
      while (oldEnd >= start && newEnd >= start && oldText[oldEnd] === newText[newEnd]) {
        oldEnd--;
        newEnd--;
      }
      const deleteCount = oldEnd - start + 1;
      const insertStr = newText.slice(start, newEnd + 1);

      if (deleteCount > 0) yText.delete(start, deleteCount);
      if (insertStr.length > 0) yText.insert(start, insertStr);
    });
  }, []);

  const updateBlockAttributes = useCallback((nodeId, newAttrs) => {
    const ydoc = ydocRef.current;
    if (!ydoc) return;
    const found = findYNodeById(ydoc.getArray('astRoot'), nodeId);
    if (!found) return;

    ydoc.transact(() => {
      found.yNode.set('attributes', newAttrs);
    });
  }, []);

  const addBlock = useCallback((type, parentId = null) => {
    const ydoc = ydocRef.current;
    if (!ydoc) return;
    const yAstRoot = ydoc.getArray('astRoot');

    ydoc.transact(() => {
      const yNode = new Y.Map();
      yNode.set('nodeId', `node-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
      yNode.set('type', type);
      yNode.set('attributes', type === 'code' ? { language: 'javascript' } : { level: 2 });
      yNode.set('parentId', parentId);
      yNode.set('depth', parentId ? 1 : 0);
      yNode.set('path', '');

      const yText = new Y.Text();
      yNode.set('content', yText);
      yNode.set('children', new Y.Array());

      if (parentId) {
        const parentFound = findYNodeById(yAstRoot, parentId);
        if (parentFound) {
          yNode.set('depth', (parentFound.yNode.get('depth') || 0) + 1);
          parentFound.yNode.get('children').push([yNode]);
        }
      } else {
        yAstRoot.push([yNode]);
      }
    });
  }, []);

  const deleteBlock = useCallback((nodeId) => {
    const ydoc = ydocRef.current;
    if (!ydoc) return;
    const found = findYNodeById(ydoc.getArray('astRoot'), nodeId);
    if (!found) return;

    ydoc.transact(() => {
      found.parentArray.delete(found.index, 1);
    });
  }, []);

  const setFocusedBlock = useCallback(
    (nodeId) => {
      if (socketRef.current && docId) {
        socketRef.current.emit('block-focus', { docId, nodeId });
      }
    },
    [docId]
  );

  return {
    astNodes,
    collaborators,
    isSynced,
    updateBlockContent,
    updateBlockAttributes,
    addBlock,
    deleteBlock,
    setFocusedBlock,
  };
}
