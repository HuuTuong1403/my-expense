export interface CategoryNode {
  id: string;
  name: string;
  parentId: string | null;
}

function childrenOf(categories: CategoryNode[], id: string): string[] {
  return categories.filter((item) => item.parentId === id).map((item) => item.id);
}

/**
 * Tree toggle: a parent carries all its children; a parent is selected
 * exactly when all of its children are.
 */
export function toggleCategory(
  categories: CategoryNode[],
  selected: string[],
  id: string,
): string[] {
  const set = new Set(selected);
  const node = categories.find((item) => item.id === id);
  const children = childrenOf(categories, id);
  const turningOn = !set.has(id);

  if (children.length > 0) {
    for (const key of [id, ...children]) {
      if (turningOn) set.add(key);
      else set.delete(key);
    }
  } else if (turningOn) {
    set.add(id);
  } else {
    set.delete(id);
  }

  const parentId = node?.parentId;
  if (parentId) {
    const siblings = childrenOf(categories, parentId);
    if (siblings.every((sibling) => set.has(sibling))) set.add(parentId);
    else set.delete(parentId);
  }

  const order = new Map(selected.map((key, index) => [key, index]));
  return [...set].sort(
    (a, b) => (order.get(a) ?? Infinity) - (order.get(b) ?? Infinity),
  );
}

export function checkState(
  categories: CategoryNode[],
  selected: string[],
  id: string,
): boolean | "indeterminate" {
  if (selected.includes(id)) {
    return true;
  }
  const children = childrenOf(categories, id);
  return children.some((child) => selected.includes(child)) ? "indeterminate" : false;
}

/** Names in selection order; children of a selected parent are not repeated. */
export function triggerLabel(
  categories: CategoryNode[],
  selected: string[],
  placeholder: string,
): string {
  const byId = new Map(categories.map((item) => [item.id, item]));
  const names = selected
    .map((id) => byId.get(id))
    .filter((item): item is CategoryNode => Boolean(item))
    .filter((item) => !item.parentId || !selected.includes(item.parentId))
    .map((item) => item.name);
  if (names.length === 0) {
    return placeholder;
  }
  if (names.length <= 2) {
    return names.join(", ");
  }
  return `${names.slice(0, 2).join(", ")} +${names.length - 2}`;
}
