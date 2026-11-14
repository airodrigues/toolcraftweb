// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { isTextEntryTarget } from '../../../src/lib/client/paste';

function el(html: string): Element {
  document.body.innerHTML = html;
  return document.body.querySelector('[data-probe]')!;
}

describe('isTextEntryTarget', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('is true for a textarea', () => {
    expect(isTextEntryTarget(el('<textarea data-probe></textarea>'))).toBe(true);
  });

  for (const type of ['text', 'search', 'url', 'email', 'tel', 'password', 'number', 'date']) {
    it(`is true for <input type="${type}">`, () => {
      expect(isTextEntryTarget(el(`<input type="${type}" data-probe>`))).toBe(true);
    });
  }

  it('is true for an input with no type or an unknown type (both are text inputs)', () => {
    expect(isTextEntryTarget(el('<input data-probe>'))).toBe(true);
    expect(isTextEntryTarget(el('<input type="nonsense" data-probe>'))).toBe(true);
  });

  for (const type of ['file', 'checkbox', 'radio', 'range', 'color', 'button', 'submit', 'reset', 'image', 'hidden']) {
    it(`is false for <input type="${type}">, which takes no typed text`, () => {
      expect(isTextEntryTarget(el(`<input type="${type}" data-probe>`))).toBe(false);
    });
  }

  it('is true inside contenteditable, false where it is switched off', () => {
    expect(isTextEntryTarget(el('<div contenteditable><span data-probe>x</span></div>'))).toBe(true);
    expect(isTextEntryTarget(el('<div contenteditable="plaintext-only"><b data-probe>x</b></div>'))).toBe(true);
    expect(isTextEntryTarget(el('<div contenteditable="false"><span data-probe>x</span></div>'))).toBe(false);
  });

  it('is false for buttons, labels, selects, plain elements, the document and null', () => {
    expect(isTextEntryTarget(el('<button data-probe>Go</button>'))).toBe(false);
    expect(isTextEntryTarget(el('<label data-probe>Drop here</label>'))).toBe(false);
    expect(isTextEntryTarget(el('<select data-probe><option>a</option></select>'))).toBe(false);
    expect(isTextEntryTarget(el('<p data-probe>hi</p>'))).toBe(false);
    expect(isTextEntryTarget(document)).toBe(false);
    expect(isTextEntryTarget(document.body)).toBe(false);
    expect(isTextEntryTarget(null)).toBe(false);
  });

  it('is false for the file input inside a dropzone label', () => {
    const input = el('<label data-dropzone><input type="file" data-probe><span>Drop</span></label>');
    expect(isTextEntryTarget(input)).toBe(false);
  });
});
