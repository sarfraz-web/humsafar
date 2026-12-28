// A native dialog may remain painted for its CSS exit transition.
export function openDialog(dialog: HTMLDialogElement | null) {
  if (!dialog) return;
  dialog.inert = false;
  dialog.showModal();
}
export function closeDialog(dialog: HTMLDialogElement | null) {
  if (!dialog) return;
  dialog.close();
  dialog.inert = true;
}
