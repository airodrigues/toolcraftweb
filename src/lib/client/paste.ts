/**
 * Paste routing shared by the Dropzone and the image widgets. A page-level
 * paste handler (pasted files, pasted SVG markup) must leave a paste alone
 * when it belongs to a field the user is typing in, and handle it everywhere
 * else: on the page body, and on controls that take no typed text, such as
 * the dropzone's file input, checkboxes, radios and sliders.
 */

/** Input types that take no typed text, so a paste there is not theirs. */
const NON_TEXT_INPUTS = new Set([
  'file',
  'checkbox',
  'radio',
  'range',
  'color',
  'button',
  'submit',
  'reset',
  'image',
  'hidden',
]);

const EDITABLE = '[contenteditable]:not([contenteditable="false"])';

/**
 * True when `target` is (or is inside) a field that takes typed text: a
 * textarea, a text-like `<input>` (text, search, number, date… or no type),
 * or editable content. False for everything else, including null.
 */
export function isTextEntryTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target instanceof HTMLTextAreaElement) return true;
  // `.type` is normalised: lowercase, and an unknown or missing type is 'text'.
  if (target instanceof HTMLInputElement) return !NON_TEXT_INPUTS.has(target.type);
  return target.closest(EDITABLE) !== null;
}
