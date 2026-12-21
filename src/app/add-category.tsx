import { router } from 'expo-router';

import { CategoryForm } from '@/components/category-form';
import { CATEGORY_COLOURS } from '@/lib/categories';
import { useStore } from '@/lib/store';

export default function AddCategory() {
  const { addCategory, categories } = useStore();
  return (
    <CategoryForm
      title="New category"
      initial={{ name: '', emoji: '🎁', color: CATEGORY_COLOURS[categories.length % CATEGORY_COLOURS.length], monthly_budget: null }}
      takenNames={new Set(categories.map((x) => x.name.toLowerCase()))}
      submitLabel="Add category"
      onSubmit={async (d) => {
        await addCategory(d);
        router.back();
      }}
    />
  );
}
