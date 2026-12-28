"use client";

import { useEffect, useState } from "react";
import { attempt } from "@/lib/attempt";
import type { Category, CategoryKind } from "@/lib/types";
import {
  type CategoryActionResult,
  createCategoryAction,
  deleteCategoryAction,
  listCategoriesAction,
  updateCategoryAction,
} from "./actions";

const FAILED_REQUEST = {
  ok: false as const,
  code: "unknown" as const,
  message: "",
};

/**
 * State and handlers for a `CategorySelect`: `<CategorySelect {...picker} />`.
 * Loads the categories when it mounts, so use it in a dialog that is only
 * rendered while open, or in the component a `DialogContent` wraps (Base UI
 * only mounts that while the dialog is open).
 */
export function useCategoryPicker(
  kind: CategoryKind,
  initialValue: string | null = null,
) {
  const [value, onChange] = useState(initialValue);
  const [categories, setCategories] = useState<Category[]>([]);

  useEffect(() => {
    listCategoriesAction(kind).then(setCategories);
  }, [kind]);

  async function onAdd(
    label: string,
    icon: string,
  ): Promise<CategoryActionResult> {
    const result = await attempt(
      createCategoryAction(kind, label, icon),
      FAILED_REQUEST,
    );
    if (result.ok) setCategories((prev) => [...prev, result.category]);
    return result;
  }

  async function onEdit(
    id: string,
    label: string,
    icon: string,
  ): Promise<CategoryActionResult> {
    const result = await attempt(
      updateCategoryAction(id, label, icon),
      FAILED_REQUEST,
    );
    if (result.ok) {
      setCategories((prev) =>
        prev.map((c) => (c.id === id ? result.category : c)),
      );
    }
    return result;
  }

  async function onDelete(id: string): Promise<void> {
    const result = await attempt(deleteCategoryAction(id), FAILED_REQUEST);
    if (!result.ok) return;
    setCategories((prev) => prev.filter((c) => c.id !== id));
    onChange((prev) => (prev === id ? null : prev));
  }

  return { value, onChange, categories, onAdd, onEdit, onDelete };
}
