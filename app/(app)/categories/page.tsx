import { CategoryManager } from "@/components/categories/category-manager";

export default function CategoriesPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Danh mục thu chi</h1>
      <CategoryManager />
    </div>
  );
}
