import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BACKUP_EXPORT_TOAST,
  BACKUP_IMPORT_TOAST,
  SCHEDULE_SHARE_TOAST,
  SETTINGS_SAVE_TOAST,
  TOAST_DURATION_MS,
  createToastController,
  formatDownloadToast,
  formatHistoryDeleteToast,
  formatProductAddToast,
  formatProductDeleteToast,
  formatProductUpdateToast,
  formatScheduleSaveToast,
} from './toast';

test('toast message formatters produce exact requested messages with names, counts, and filenames', () => {
  assert.equal(formatProductAddToast('Copper 50'), 'Copper 50 — Product added successfully ✓');
  assert.equal(formatProductUpdateToast('Copper 50'), 'Copper 50 — Product updated successfully ✓');
  assert.equal(formatProductDeleteToast('Copper 50'), 'Copper 50 — Product deleted successfully ✓');
  assert.equal(formatScheduleSaveToast('Spray'), 'Spray — Schedule saved successfully ✓');
  assert.equal(formatHistoryDeleteToast(1), 'History item deleted successfully ✓');
  assert.equal(formatHistoryDeleteToast(3), '3 history items deleted successfully ✓');
  assert.equal(SCHEDULE_SHARE_TOAST, 'Schedule exported successfully ✓');
  assert.equal(
    formatDownloadToast('रमेश_पाटील_18Dec2026.png'),
    'रमेश_पाटील_18Dec2026.png — Downloaded successfully ✓'
  );
  assert.equal(BACKUP_EXPORT_TOAST, 'Backup exported successfully ✓');
  assert.equal(BACKUP_IMPORT_TOAST, 'Backup imported successfully ✓');
  assert.equal(SETTINGS_SAVE_TOAST, 'Settings saved successfully ✓');
});

test('toast controller replaces active toast immediately without stacking and auto-dismisses after duration', async () => {
  assert.equal(TOAST_DURATION_MS, 2500);
  const controller = createToastController(40);
  const seen: Array<string | null> = [];
  const unsub = controller.subscribe((item) => {
    seen.push(item ? `${item.variant}:${item.message}` : null);
  });

  const first = controller.show('First', 'success');
  assert.equal(controller.getCurrent()?.id, first.id);

  // Rapid second toast replaces first immediately instead of stacking
  const second = controller.show('Second error', 'error');
  assert.equal(controller.getCurrent()?.id, second.id);
  assert.equal(controller.getCurrent()?.variant, 'error');
  assert.equal(controller.getCurrent()?.message, 'Second error');

  await new Promise((r) => setTimeout(r, 70));
  assert.equal(controller.getCurrent(), null);
  assert.deepEqual(seen, [null, 'success:First', 'error:Second error', null]);

  unsub();
});
