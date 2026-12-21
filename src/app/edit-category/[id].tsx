import { router, useLocalSearchParams } from 'expo-router';

import { CategoryForm } from '@/components/category-form';
import { Txt } from '@/components/ui';
import { Space } from '@/constants/theme';
import { useStore } from '@/lib/store';

/** Change a category's emoji, name, colour or monthly budget (built-in ones too). */
export default function EditCategory() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { categories, updateCategory } = useStore();
  const cat = categories.find((x) => x.id === id);
  if (!cat) return <Txt style={{ padding: Space.xl }}>Category not found.</Txt>;
  return (
    <CategoryForm
      title={`Edit ${cat.name}`}
      initial={{ name: cat.name, emoji: cat.emoji, color: cat.color, monthly_budget: cat.monthly_budget }}
      takenNames={new Set(categories.filter((x) => x.id !== cat.id).map((x) => x.name.toLowerCase()))}
      submitLabel="Save"
      onSubmit={async (d) => {
        await updateCategory(cat.id, d);
        router.back();
      }}
    />
  );
}
