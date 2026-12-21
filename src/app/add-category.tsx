import { router } from 'expo-router';

import { CategoryForm } from '@/components/category-form';
import { nextFreeColour } from '@/lib/categories';
import { useStore } from '@/lib/store';

export default function AddCategory() {
  const { addCategory, categories } = useStore();
  return (
    <CategoryForm
      title="New category"
      initial={{ name: '', emoji: '🎁', color: nextFreeColour(categories.map((x) => x.color)), monthly_budget: null }}
      usedColours={new Set(categories.map((x) => x.color.toLowerCase()))}
      takenNames={new Set(categories.map((x) => x.name.toLowerCase()))}
      submitLabel="Add category"
      onSubmit={async (d) => {
        await addCategory(d);
        router.back();
      }}
    />
  );
}
