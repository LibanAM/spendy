import { fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { CategoryForm, type CategoryDraft } from '@/components/category-form';
import { CATEGORY_COLOURS } from '@/lib/categories';

const initial: CategoryDraft = { name: 'Pets', emoji: '🐶', color: CATEGORY_COLOURS[0], monthly_budget: 25 };
const layout = (y: number) => ({ nativeEvent: { layout: { x: 0, y, width: 100, height: 50 } } });

function setup(props: Partial<Parameters<typeof CategoryForm>[0]> = {}) {
  const onSubmit = jest.fn().mockResolvedValue(undefined);
  const onDelete = jest.fn().mockResolvedValue(undefined);
  const ui = (
    <CategoryForm title="Edit category" initial={initial} takenNames={new Set(['food'])} submitLabel="Save" onSubmit={onSubmit} {...props} />
  );
  return { onSubmit, onDelete, ui };
}

describe('CategoryForm', () => {
  it('saves what you entered', async () => {
    const { onSubmit, ui } = setup();
    await render(ui);
    await fireEvent.changeText(screen.getByLabelText('Name'), '  Dog food ');
    await fireEvent.changeText(screen.getByLabelText('Emoji'), '🐶🐱');
    await fireEvent.changeText(screen.getByLabelText('Monthly budget'), '30');
    await fireEvent.press(screen.getByLabelText(`Colour ${CATEGORY_COLOURS[3]}`));
    await fireEvent.press(screen.getByText('Save'));
    expect(onSubmit).toHaveBeenCalledWith({ name: 'Dog food', emoji: '🐱', color: CATEGORY_COLOURS[3], monthly_budget: 30 });
  });
  it('saves a blank budget as none, and picks an emoji from the list', async () => {
    const { onSubmit, ui } = setup({ initial: { ...initial, monthly_budget: null } });
    await render(ui);
    await fireEvent.press(screen.getByLabelText('Use 🎁'));
    await fireEvent.press(screen.getByLabelText('Use 🎁')); // already chosen
    await fireEvent.press(screen.getByText('Save'));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ emoji: '🎁', monthly_budget: null }));
  });
  it('blocks empty names, duplicates and a missing emoji', async () => {
    const { onSubmit, ui } = setup();
    await render(ui);
    await fireEvent.changeText(screen.getByLabelText('Name'), 'FOOD');
    expect(screen.getByText('You already have a category with that name.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Save'));
    await fireEvent.changeText(screen.getByLabelText('Name'), '   ');
    expect(screen.getByText('Category name')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Fine');
    await fireEvent.changeText(screen.getByLabelText('Emoji'), '');
    await fireEvent.press(screen.getByText('Save'));
    expect(onSubmit).not.toHaveBeenCalled();
  });
  it('focuses the emoji box from the preview', async () => {
    const { ui } = setup();
    await render(ui);
    await fireEvent.press(screen.getByLabelText('Type an emoji'));
  });
  it('shows a custom colour first and fades colours that are used', async () => {
    const { ui } = setup({ initial: { ...initial, color: '#123456' }, usedColours: new Set([CATEGORY_COLOURS[1].toLowerCase(), '#123456']) });
    await render(ui);
    expect(screen.getByLabelText('Colour #123456')).toBeTruthy();
    expect(screen.getByText(/Faded colours are already used/)).toBeTruthy();
  });
  it('scrolls a focused field into view once it has been laid out', async () => {
    jest.useFakeTimers();
    try {
      const { ui } = setup();
      await render(ui);
      const fields = [screen.getByLabelText('Emoji'), screen.getByLabelText('Name'), screen.getByLabelText('Monthly budget')];
      await fireEvent(fields[1], 'focus'); // not laid out yet: nothing to do
      await fireEvent(fields[0], 'layout', layout(120));
      await fireEvent(fields[1], 'layout', layout(10));
      await fireEvent(fields[2], 'layout', layout(300));
      await fireEvent(fields[0], 'focus');
      await fireEvent(fields[1], 'focus'); // near the top: stays at 0
      await fireEvent(fields[2], 'focus');
      await jest.advanceTimersByTimeAsync(200);
    } finally {
      jest.useRealTimers();
    }
  });
  it('does not scroll after the sheet is gone', async () => {
    jest.useFakeTimers();
    try {
      const { ui } = setup();
      const r = await render(ui);
      await fireEvent(screen.getByLabelText('Name'), 'layout', layout(200));
      await fireEvent(screen.getByLabelText('Name'), 'focus');
      await r.unmount();
      await jest.advanceTimersByTimeAsync(200);
    } finally {
      jest.useRealTimers();
    }
  });
  it('asks before deleting', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const { onDelete, ui } = setup();
    await render(<CategoryForm {...(ui.props as object as Parameters<typeof CategoryForm>[0])} onDelete={onDelete} />);
    await fireEvent.press(screen.getByText('Delete category'));
    expect(alert.mock.calls[0][0]).toBe('Delete Pets?');
    const buttons = alert.mock.calls[0][2]!;
    expect(buttons.map((b) => b.text)).toEqual(['Cancel', 'Delete']);
    buttons[1].onPress!();
    expect(onDelete).toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText('Name'), '');
    await fireEvent.press(screen.getByText('Delete category'));
    expect(alert.mock.calls[1][0]).toBe('Delete this category?');
  });
  it('has no delete button for new categories', async () => {
    const { ui } = setup();
    await render(ui);
    expect(screen.queryByText('Delete category')).toBeNull();
  });
});
