import {generateStrokeId} from './drawingUtils.js';

export function bringToFront(elements = [], selectedIds = []) {
  if (!elements.length || !selectedIds.length) return elements;
  const selectedSet = new Set(selectedIds);
  const unselected = [];
  const selected = [];

  for (let i = 0; i < elements.length; i += 1) {
    const el = elements[i];
    if (selectedSet.has(el.id)) {
      selected.push(el);
    } else {
      unselected.push(el);
    }
  }

  if (selected.length === 0 || selected.length === elements.length) {
    return elements;
  }

  const next = [...unselected, ...selected];
  const didChange = next.some((el, idx) => el !== elements[idx]);
  return didChange ? next : elements;
}

export function sendToBack(elements = [], selectedIds = []) {
  if (!elements.length || !selectedIds.length) return elements;
  const selectedSet = new Set(selectedIds);
  const selected = [];
  const unselected = [];

  for (let i = 0; i < elements.length; i += 1) {
    const el = elements[i];
    if (selectedSet.has(el.id)) {
      selected.push(el);
    } else {
      unselected.push(el);
    }
  }

  if (selected.length === 0 || selected.length === elements.length) {
    return elements;
  }

  const next = [...selected, ...unselected];
  const didChange = next.some((el, idx) => el !== elements[idx]);
  return didChange ? next : elements;
}

export function bringForward(elements = [], selectedIds = []) {
  if (elements.length < 2 || !selectedIds.length) return elements;
  const selectedSet = new Set(selectedIds);
  const next = [...elements];
  let changed = false;

  for (let i = next.length - 2; i >= 0; i -= 1) {
    if (selectedSet.has(next[i].id) && !selectedSet.has(next[i + 1].id)) {
      const temp = next[i];
      next[i] = next[i + 1];
      next[i + 1] = temp;
      changed = true;
    }
  }

  return changed ? next : elements;
}

export function sendBackward(elements = [], selectedIds = []) {
  if (elements.length < 2 || !selectedIds.length) return elements;
  const selectedSet = new Set(selectedIds);
  const next = [...elements];
  let changed = false;

  for (let i = 1; i < next.length; i += 1) {
    if (selectedSet.has(next[i].id) && !selectedSet.has(next[i - 1].id)) {
      const temp = next[i];
      next[i] = next[i - 1];
      next[i - 1] = temp;
      changed = true;
    }
  }

  return changed ? next : elements;
}

export function canBringForward(elements = [], selectedIds = []) {
  if (elements.length < 2 || !selectedIds.length) return false;
  const selectedSet = new Set(selectedIds);
  for (let i = 0; i < elements.length - 1; i += 1) {
    if (selectedSet.has(elements[i].id) && !selectedSet.has(elements[i + 1].id)) {
      return true;
    }
  }
  return false;
}

export function canSendBackward(elements = [], selectedIds = []) {
  if (elements.length < 2 || !selectedIds.length) return false;
  const selectedSet = new Set(selectedIds);
  for (let i = 1; i < elements.length; i += 1) {
    if (selectedSet.has(elements[i].id) && !selectedSet.has(elements[i - 1].id)) {
      return true;
    }
  }
  return false;
}

export function lockElements(elements = [], selectedIds = []) {
  if (!elements.length || !selectedIds.length) return elements;
  const selectedSet = new Set(selectedIds);
  let changed = false;
  const next = elements.map((el) => {
    if (!selectedSet.has(el.id) || el.locked) return el;
    changed = true;
    return {...el, locked: true};
  });
  return changed ? next : elements;
}

export function unlockElements(elements = [], selectedIds = []) {
  if (!elements.length || !selectedIds.length) return elements;
  const selectedSet = new Set(selectedIds);
  let changed = false;
  const next = elements.map((el) => {
    if (!selectedSet.has(el.id) || !el.locked) return el;
    changed = true;
    return {...el, locked: false};
  });
  return changed ? next : elements;
}

export function hasLockedSelection(selectedElements = []) {
  return selectedElements.some((el) => Boolean(el?.locked));
}

export function hasUnlockedSelection(selectedElements = []) {
  return selectedElements.some((el) => el && !el.locked);
}

/**
 * Expands a list of candidate element IDs so that any member of a group
 * automatically includes all sibling members sharing the same groupId.
 */
export function expandSelectionWithGroups(elements = [], candidateIds = []) {
  if (!elements.length || !candidateIds.length) return [];

  const candidateSet = new Set(candidateIds);
  const activeGroupIds = new Set();

  for (let i = 0; i < elements.length; i += 1) {
    const el = elements[i];
    if (el && candidateSet.has(el.id) && el.groupId) {
      activeGroupIds.add(el.groupId);
    }
  }

  if (activeGroupIds.size === 0) {
    return elements
      .filter((el) => el && candidateSet.has(el.id))
      .map((el) => el.id);
  }

  return elements
    .filter(
      (el) =>
        el && (candidateSet.has(el.id) || (el.groupId && activeGroupIds.has(el.groupId)))
    )
    .map((el) => el.id);
}

export function getSelectionGroupState(selectedElements = []) {
  if (!selectedElements || selectedElements.length === 0) {
    return {
      canGroup: false,
      canUngroup: false,
      isSingleGroup: false,
    };
  }

  const groupIds = selectedElements
    .map((el) => el.groupId)
    .filter((id) => Boolean(id));
  const uniqueGroupIds = new Set(groupIds);

  const isSingleGroup =
    selectedElements.length >= 2 &&
    groupIds.length === selectedElements.length &&
    uniqueGroupIds.size === 1;

  return {
    canGroup: selectedElements.length >= 2 && !isSingleGroup,
    canUngroup: uniqueGroupIds.size > 0,
    isSingleGroup,
  };
}

export function groupElements(elements = [], selectedIds = []) {
  if (!elements.length || selectedIds.length < 2) return elements;
  const selectedSet = new Set(selectedIds);
  const selectedElements = elements.filter((el) => el && selectedSet.has(el.id));
  const {canGroup} = getSelectionGroupState(selectedElements);
  if (!canGroup) return elements;

  const newGroupId = `group_${generateStrokeId()}`;
  let changed = false;
  const next = elements.map((el) => {
    if (!selectedSet.has(el.id)) return el;
    changed = true;
    return {...el, groupId: newGroupId};
  });

  return changed ? next : elements;
}

export function ungroupElements(elements = [], selectedIds = []) {
  if (!elements.length || !selectedIds.length) return elements;
  const selectedSet = new Set(selectedIds);
  const targetGroupIds = new Set();

  for (let i = 0; i < elements.length; i += 1) {
    const el = elements[i];
    if (el && selectedSet.has(el.id) && el.groupId) {
      targetGroupIds.add(el.groupId);
    }
  }

  if (targetGroupIds.size === 0) return elements;

  let changed = false;
  const next = elements.map((el) => {
    if (
      el &&
      (selectedSet.has(el.id) || (el.groupId && targetGroupIds.has(el.groupId)))
    ) {
      if (el.groupId) {
        changed = true;
        return {...el, groupId: null};
      }
    }
    return el;
  });

  return changed ? next : elements;
}
