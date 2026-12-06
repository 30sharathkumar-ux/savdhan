// WAI-ARIA tab keyboard navigation helpers (ArrowLeft, ArrowRight, Home, End).

export function nextTabIndex(key: string, currentIndex: number, count: number): number | null {
  if (count <= 0 || currentIndex < 0 || currentIndex >= count) return null;
  switch (key) {
    case "ArrowRight":
      return (currentIndex + 1) % count;
    case "ArrowLeft":
      return (currentIndex - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}

export type TabKeyEvent = {
  key: string;
  preventDefault: () => void;
  currentTarget: {
    parentElement: {
      querySelectorAll: (selector: string) => ArrayLike<{ focus?: () => void }>;
    } | null;
  };
};

export function handleTabKeyDown<T extends string>(
  event: TabKeyEvent,
  tabIds: readonly T[],
  currentId: T,
  onSelect: (id: T) => void,
): void {
  const nextIdx = nextTabIndex(event.key, tabIds.indexOf(currentId), tabIds.length);
  if (nextIdx === null) return;
  event.preventDefault();
  onSelect(tabIds[nextIdx]);
  const tabs = event.currentTarget.parentElement?.querySelectorAll('[role="tab"]');
  const target = tabs?.[nextIdx];
  if (target && typeof target.focus === "function") target.focus();
}
