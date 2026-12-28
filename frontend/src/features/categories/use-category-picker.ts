"use client";

import { useEffect, useState } from "react";
import type { Category, CategoryKind } from "@/lib/types";
import {
  createCategoryAction,
  deleteCategoryAction,
  listCategoriesAction,
  updateCategoryAction,
} from "./actions";

/**
 * State and handlers for a `CategorySelect`: `<CategorySelect {...picker} />`.
 * Loads the categories when it mounts, so use it in a dialog that is only
 * rendered while open.
 */
export function useCategoryPicker(kind: CategoryKind) {
  const [value, onChange] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);

  useEffect(() => {
    listCategoriesAction(kind).then(setCategories);
  }, [kind]);

  async function onAdd(label: string, icon: string): Promise<Category | null> {
    const result = await createCategoryAction(kind, label, icon);
    if (!result.ok) return null;
    setCategories((prev) => [...prev, result.category]);
    return result.category;
  }

  async function onEdit(
    id: string,
    label: string,
    icon: string,
  ): Promise<boolean> {
    const result = await updateCategoryAction(id, label, icon);
    if (!result.ok) return false;
    setCategories((prev) =>
      prev.map((c) => (c.id === id ? result.category : c)),
    );
    return true;
  }

  async function onDelete(id: string): Promise<void> {
    const result = await deleteCategoryAction(id);
    if (!result.ok) return;
    setCategories((prev) => prev.filter((c) => c.id !== id));
    onChange((prev) => (prev === id ? null : prev));
  }

  return { value, onChange, categories, onAdd, onEdit, onDelete };
}
