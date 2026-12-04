import {useCallback, useReducer} from 'react';
import {
  canRedoHistory,
  canUndoHistory,
  createHistoryState,
  getPresentSnapshot,
  getRedoLabel,
  getUndoLabel,
  pushHistorySnapshot,
  redoHistory,
  undoHistory,
} from '../utils/historyUtils.js';

function historyReducer(state, action) {
  switch (action.type) {
    case 'PUSH':
      return pushHistorySnapshot(state, action.nextPresent, action.label);
    case 'UNDO':
      return undoHistory(state);
    case 'REDO':
      return redoHistory(state);
    case 'CLEAR':
      return createHistoryState(action.initialPresent);
    default:
      return state;
  }
}

export default function useHistory(initialPresent = []) {
  const [state, dispatch] = useReducer(
    historyReducer,
    initialPresent,
    createHistoryState
  );

  const pushState = useCallback((nextPresent, label = 'Drawing action') => {
    dispatch({type: 'PUSH', nextPresent, label});
  }, []);

  const undo = useCallback(() => {
    dispatch({type: 'UNDO'});
  }, []);

  const redo = useCallback(() => {
    dispatch({type: 'REDO'});
  }, []);

  const resetHistory = useCallback((nextInitial = []) => {
    dispatch({type: 'CLEAR', initialPresent: nextInitial});
  }, []);

  const present = getPresentSnapshot(state);
  const canUndo = canUndoHistory(state);
  const canRedo = canRedoHistory(state);
  const undoLabel = getUndoLabel(state);
  const redoLabel = getRedoLabel(state);

  return {
    present,
    historyIndex: state.index,
    historyLength: state.entries.length,
    pastCount: state.index,
    futureCount: state.entries.length - 1 - state.index,
    pushState,
    undo,
    redo,
    resetHistory,
    canUndo,
    canRedo,
    undoLabel,
    redoLabel,
  };
}
