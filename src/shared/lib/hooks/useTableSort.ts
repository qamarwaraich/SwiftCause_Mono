import { useState, useMemo } from 'react';

export type SortDirection = 'asc' | 'desc' | null;

interface UseTableSortProps<T> {
  data: T[];
  defaultSortKey?: string | null;
  defaultSortDirection?: SortDirection;
}

interface UseTableSortReturn<T> {
  sortedData: T[];
  sortKey: string | null;
  sortDirection: SortDirection;
  handleSort: (key: string) => void;
}

export function useTableSort<T>({
  data,
  defaultSortKey = null,
  defaultSortDirection = null,
}: UseTableSortProps<T>): UseTableSortReturn<T> {
  const [sortKey, setSortKey] = useState<string | null>(defaultSortKey);
  const [sortDirection, setSortDirection] = useState<SortDirection>(defaultSortDirection);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      // Same column clicked - cycle through directions
      if (sortDirection === 'asc') {
        setSortDirection('desc');
      } else if (sortDirection === 'desc') {
        setSortDirection(null);
        setSortKey(null);
      } else {
        setSortDirection('asc');
      }
    } else {
      // New column clicked - start with ascending
      setSortKey(key);
      setSortDirection('asc');
    }
  };

  const sortedData = useMemo(() => {
    if (!sortKey || !sortDirection) {
      return data;
    }

    return [...data].sort((a, b) => {
      const row = a as Record<string, unknown>;
      const rowB = b as Record<string, unknown>;
      let aValue: unknown = row[sortKey];
      let bValue: unknown = rowB[sortKey];

      // Handle nested properties (e.g., 'user.name')
      if (sortKey.includes('.')) {
        const keys = sortKey.split('.');
        aValue = keys.reduce<unknown>(
          (obj, key) =>
            obj !== null && typeof obj === 'object'
              ? (obj as Record<string, unknown>)[key]
              : undefined,
          row,
        );
        bValue = keys.reduce<unknown>(
          (obj, key) =>
            obj !== null && typeof obj === 'object'
              ? (obj as Record<string, unknown>)[key]
              : undefined,
          rowB,
        );
      }

      // Handle null/undefined values
      if (aValue == null && bValue == null) return 0;
      if (aValue == null) return sortDirection === 'asc' ? 1 : -1;
      if (bValue == null) return sortDirection === 'asc' ? -1 : 1;

      // Handle different data types
      if (typeof aValue === 'string' && typeof bValue === 'string') {
        const comparison = aValue.toLowerCase().localeCompare(bValue.toLowerCase());
        return sortDirection === 'asc' ? comparison : -comparison;
      }

      if (typeof aValue === 'number' && typeof bValue === 'number') {
        const comparison = aValue - bValue;
        return sortDirection === 'asc' ? comparison : -comparison;
      }

      // Handle dates (including Firestore Timestamps)
      const isTimestamp = (v: unknown): v is { seconds: number } =>
        typeof v === 'object' &&
        v !== null &&
        'seconds' in v &&
        typeof (v as { seconds: unknown }).seconds === 'number';

      if (
        isTimestamp(aValue) ||
        isTimestamp(bValue) ||
        aValue instanceof Date ||
        bValue instanceof Date
      ) {
        const aTime = isTimestamp(aValue)
          ? aValue.seconds * 1000
          : new Date(aValue as string | Date).getTime();
        const bTime = isTimestamp(bValue)
          ? bValue.seconds * 1000
          : new Date(bValue as string | Date).getTime();
        const comparison = aTime - bTime;
        return sortDirection === 'asc' ? comparison : -comparison;
      }

      // Fallback to string comparison
      const comparison = String(aValue).toLowerCase().localeCompare(String(bValue).toLowerCase());
      return sortDirection === 'asc' ? comparison : -comparison;
    });
  }, [data, sortKey, sortDirection]);

  return {
    sortedData,
    sortKey,
    sortDirection,
    handleSort,
  };
}
