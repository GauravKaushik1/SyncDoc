import { useEffect, useRef, useState, useCallback } from 'react';
import * as Y from 'yjs';
import { io } from 'socket.io-client';

const SOCKET_URL = 'http://localhost:5000';

function yArrayToJson(yArray, yTextsMap) {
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
      children: yChildren ? yArrayToJson(yChildren, yTextsMap) : [],
    };
  });
}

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
  const [syncError, setSyncError] = useState(null);

  const ydocRef = useRef(null);
  const socketRef = useRef(null);

  useEffect(() => {
    if (!docId) return;
    setIsSynced(false);
    setSyncError(null);

    const ydoc = new Y.Doc();
    ydocRef.current = ydoc;
    const yAstRoot = ydoc.getArray('astRoot');
    const yTextsMap = ydoc.getMap('blockTexts');

    const socket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    const syncReactState = () => {
      setAstNodes(yArrayToJson(yAstRoot, yTextsMap));
    };

    yAstRoot.observeDeep(syncReactState);
    yTextsMap.observeDeep(syncReactState);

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

    socket.on('connect_error', (err) => {
      setSyncError(`Socket connection failed: ${err.message}`);
    });

    socket.on('sync-error', (msg) => {
      setSyncError(`Room sync error: ${msg}`);
    });

    socket.on('sync-initial-state', (stateArray) => {
      try {
        Y.applyUpdate(ydoc, new Uint8Array(stateArray), 'remote');
        syncReactState();
        setIsSynced(true);
      } catch (err) {
        setSyncError(`Yjs applyUpdate failed: ${err.message}`);
      }
    });

    socket.on('yjs-update', (updateArray) => {
      Y.applyUpdate(ydoc, new Uint8Array(updateArray), 'remote');
    });

    socket.on('presence-update', (users) => {
      setCollaborators(users);
    });

    return () => {
      yAstRoot.unobserveDeep(syncReactState);
      yTextsMap.unobserveDeep(syncReactState);
      socket.disconnect();
      ydoc.destroy();
    };
  }, [docId, currentUser]);

  const updateBlockContent = useCallback((nodeId, newText) => {
    const ydoc = ydocRef.current;
    if (!ydoc) return;
    const yTextsMap = ydoc.getMap('blockTexts');
    const yText = yTextsMap.get(nodeId);
    if (!yText) return;

    const oldText = yText.toString();
    if (oldText === newText) return;

    ydoc.transact(() => {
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
    const yTextsMap = ydoc.getMap('blockTexts');

    ydoc.transact(() => {
      const nodeId = `node-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const yNode = new Y.Map();

      if (parentId) {
        const parentFound = findYNodeById(yAstRoot, parentId);
        if (!parentFound) return;
        parentFound.yNode.get('children').push([yNode]);
        yNode.set('depth', (parentFound.yNode.get('depth') || 0) + 1);
      } else {
        yAstRoot.push([yNode]);
        yNode.set('depth', 0);
      }

      yNode.set('nodeId', nodeId);
      yNode.set('type', type);
      yNode.set('attributes', type === 'code' ? { language: 'javascript' } : { level: 2 });
      yNode.set('parentId', parentId);
      yNode.set('path', '');
      yNode.set('children', new Y.Array());

      yTextsMap.set(nodeId, new Y.Text());
    });
  }, []);

  const deleteBlock = useCallback((nodeId) => {
    const ydoc = ydocRef.current;
    if (!ydoc) return;
    const found = findYNodeById(ydoc.getArray('astRoot'), nodeId);
    if (!found) return;
    ydoc.transact(() => {
      found.parentArray.delete(found.index, 1);
      ydoc.getMap('blockTexts').delete(nodeId);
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
    syncError,
    updateBlockContent,
    updateBlockAttributes,
    addBlock,
    deleteBlock,
    setFocusedBlock,
  };
}
