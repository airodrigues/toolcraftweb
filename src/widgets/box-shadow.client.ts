/**
 * Client controller for BoxShadow.astro. Imports the engine and UI helpers
 * only (never src/data, which would bundle Zod). The layers are shareable as
 * `?s=`; that parameter is untrusted, so it only reaches the page through
 * `decodeLayers`, which returns validated layers or null. Nothing is written
 * with innerHTML: the layer list is built with DOM methods and textContent,
 * and the preview takes its shadow through the CSSOM.
 */
import {
  DEFAULT_LAYER,
  DEFAULT_PRESET,
  LIMITS,
  MAX_LAYERS,
  PRESETS,
  decodeLayers,
  describeLayer,
  encodeLayers,
  isShadowLayer,
  layerColor,
  layerToCss,
  toCssDeclaration,
  toCssValue,
  type LengthField,
  type ShadowLayer,
} from '../engines/css/box-shadow';
import { announce, bindOutputActions } from '../lib/client/ui';

/** Results are announced once input pauses, not on every slider step. */
const ANNOUNCE_MS = 600;
/** The address is updated once input pauses. */
const URL_MS = 300;

type NumField = LengthField | 'opacity';
const RANGES: Record<NumField, { min: number; max: number }> = { ...LIMITS, opacity: { min: 0, max: 100 } };
const NUM_FIELDS = Object.keys(RANGES) as NumField[];
const BAD_LINK = 'The shared link could not be read, so the default shadow is shown';

const clone = (layers: ShadowLayer[]) => layers.map((l) => ({ ...l }));

function mark(input: HTMLInputElement, valid: boolean): void {
  if (valid) input.removeAttribute('aria-invalid');
  else input.setAttribute('aria-invalid', 'true');
}

export function mountBoxShadow(root: HTMLElement): void {
  const field = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-field="${name}"]`)!;
  const action = (name: string) => root.querySelector<HTMLButtonElement>(`[data-action="${name}"]`)!;

  const stage = field<HTMLElement>('stage');
  const preview = field<HTMLElement>('preview');
  const list = field<HTMLOListElement>('layers');
  const empty = field<HTMLElement>('empty');
  const editor = field<HTMLFieldSetElement>('editor');
  const editorLegend = field<HTMLElement>('editor-legend');
  const color = field<HTMLInputElement>('color');
  const colorHex = field<HTMLElement>('color-hex');
  const inset = field<HTMLInputElement>('inset');
  const css = field<HTMLElement>('css');
  const status = field<HTMLElement>('status');
  const addBtn = action('add');
  const upBtn = action('up');
  const downBtn = action('down');
  const removeBtn = action('remove');
  const presetBtns = [...root.querySelectorAll<HTMLButtonElement>('[data-preset]')];
  const ranges = Object.fromEntries(
    NUM_FIELDS.map((f) => [f, root.querySelector<HTMLInputElement>(`[data-range="${f}"]`)!]),
  ) as Record<NumField, HTMLInputElement>;
  const nums = Object.fromEntries(
    NUM_FIELDS.map((f) => [f, root.querySelector<HTMLInputElement>(`[data-num="${f}"]`)!]),
  ) as Record<NumField, HTMLInputElement>;
  const surfaceRadios = [...root.querySelectorAll<HTMLInputElement>('[data-surface-option]')];
  /** The layer radios' group name, which carries the slug. */
  const radioName = list.dataset.name ?? 'box-shadow-layer';

  const defaults = PRESETS.find((p) => p.name === DEFAULT_PRESET)!.layers;
  let layers: ShadowLayer[] = clone(defaults);
  let selected = 0;

  // ---------- Announcements and the address, both after input pauses ----------
  let announceTimer: ReturnType<typeof setTimeout> | undefined;
  const say = (message: string, delay = 0) => {
    clearTimeout(announceTimer);
    if (delay === 0) announce(message);
    else announceTimer = setTimeout(() => announce(message), delay);
  };

  let urlTimer: ReturnType<typeof setTimeout> | undefined;
  const syncUrl = () => {
    clearTimeout(urlTimer);
    urlTimer = setTimeout(() => {
      const url = new URL(window.location.href);
      url.searchParams.set('s', encodeLayers(layers));
      if (url.href !== window.location.href) history.replaceState(history.state, '', url);
    }, URL_MS);
  };

  // ---------- Rendering ----------
  const statusText = () =>
    layers.length === 0
      ? 'No layers · box-shadow: none'
      : layers.length === 1
        ? '1 layer'
        : `${layers.length} layers · the first layer is drawn on top`;

  const fillItem = (li: HTMLLIElement, l: ShadowLayer, i: number) => {
    li.querySelector<HTMLElement>('.bs-swatch')!.style.boxShadow = `inset 0 0 0 20px ${layerColor(l)}`;
    li.querySelector('.bs-layer-name')!.textContent = `Layer ${i + 1}`;
    li.querySelector('.bs-layer-desc')!.textContent = describeLayer(l);
  };

  const makeItem = (l: ShadowLayer, i: number): HTMLLIElement => {
    const li = document.createElement('li');
    li.className = 'bs-layer';
    const label = document.createElement('label');
    label.className = 'bs-layer-pick';
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = radioName;
    radio.value = String(i);
    const sw = document.createElement('span');
    sw.className = 'bs-swatch';
    sw.setAttribute('aria-hidden', 'true');
    const name = document.createElement('span');
    name.className = 'bs-layer-name';
    const desc = document.createElement('span');
    desc.className = 'bs-layer-desc';
    // Spaces between the parts keep the radio's accessible name readable.
    label.append(radio, sw, name, ' ', desc);
    li.append(label);
    fillItem(li, l, i);
    return li;
  };

  const radios = () => [...list.querySelectorAll<HTMLInputElement>('input[type="radio"]')];

  /** Rebuild the list (after add, remove, move or a preset). */
  const renderList = () => {
    list.replaceChildren(...layers.map(makeItem));
    const r = radios()[selected];
    if (r) r.checked = true;
    empty.hidden = layers.length > 0;
  };

  /** Fill the editor from the selected layer. */
  const renderEditor = () => {
    const l = layers[selected];
    editor.hidden = !l;
    if (!l) return;
    editorLegend.textContent = `Edit layer ${selected + 1}`;
    for (const f of NUM_FIELDS) {
      const v = f === 'opacity' ? Math.round(l.opacity * 100) : l[f];
      ranges[f].value = String(v);
      nums[f].value = String(v);
      mark(nums[f], true);
    }
    color.value = l.color.toLowerCase();
    colorHex.textContent = l.color.toLowerCase();
    inset.checked = l.inset;
  };

  const renderToolbar = () => {
    addBtn.disabled = layers.length >= MAX_LAYERS;
    upBtn.disabled = layers.length === 0 || selected === 0;
    downBtn.disabled = layers.length === 0 || selected === layers.length - 1;
    removeBtn.disabled = layers.length === 0;
  };

  /** The output, the preview, the preset state and the status. */
  const renderOutput = (statusOverride?: string) => {
    css.textContent = toCssDeclaration(layers);
    preview.style.boxShadow = toCssValue(layers);
    const code = encodeLayers(layers);
    for (const b of presetBtns) {
      const p = PRESETS[Number(b.dataset.preset)];
      b.setAttribute('aria-pressed', String(!!p && encodeLayers(p.layers) === code));
    }
    status.textContent = statusOverride ?? statusText();
  };

  const renderAll = () => {
    renderList();
    renderEditor();
    renderToolbar();
    renderOutput();
  };

  // ---------- Editing the selected layer ----------
  /** Apply a change to the selected layer if the result is still a valid layer. */
  const update = (patch: Partial<ShadowLayer>) => {
    const current = layers[selected];
    if (!current) return;
    const next = { ...current, ...patch };
    if (!isShadowLayer(next)) return;
    layers[selected] = next;
    const li = list.children[selected];
    if (li) fillItem(li as HTMLLIElement, next, selected);
    renderOutput();
    syncUrl();
    say(`Layer ${selected + 1}: ${layerToCss(next)}`, ANNOUNCE_MS);
  };

  const patchFor = (f: NumField, v: number): Partial<ShadowLayer> =>
    f === 'opacity' ? { opacity: v / 100 } : ({ [f]: v } as Partial<Record<LengthField, number>>);

  const inRange = (f: NumField, v: number) => Number.isInteger(v) && v >= RANGES[f].min && v <= RANGES[f].max;

  for (const f of NUM_FIELDS) {
    const range = ranges[f];
    const num = nums[f];
    range.addEventListener('input', () => {
      const v = Number(range.value);
      if (!inRange(f, v)) return;
      num.value = String(v);
      mark(num, true);
      update(patchFor(f, v));
    });
    // While typing: apply whole numbers in range, flag anything else.
    num.addEventListener('input', () => {
      if (num.value.trim() === '') return mark(num, true);
      const v = Number(num.value);
      const valid = inRange(f, v);
      mark(num, valid);
      if (!valid) return;
      range.value = String(v);
      update(patchFor(f, v));
    });
    // On leaving the field: round and clamp, or go back to the current value.
    num.addEventListener('change', () => {
      const l = layers[selected];
      if (!l) return;
      const current = f === 'opacity' ? Math.round(l.opacity * 100) : l[f];
      const n = Number(num.value);
      const v =
        num.value.trim() === '' || !Number.isFinite(n)
          ? current
          : Math.min(RANGES[f].max, Math.max(RANGES[f].min, Math.round(n)));
      num.value = String(v);
      range.value = String(v);
      mark(num, true);
      if (v !== current) update(patchFor(f, v));
    });
  }

  color.addEventListener('input', () => {
    colorHex.textContent = color.value;
    update({ color: color.value });
  });
  inset.addEventListener('change', () => update({ inset: inset.checked }));

  // ---------- The layer list ----------
  list.addEventListener('change', (e) => {
    const r = e.target as HTMLInputElement;
    if (r.type !== 'radio') return;
    selected = Number(r.value);
    renderEditor();
    renderToolbar();
  });

  const focusSelected = () => radios()[selected]?.focus();

  /** After a structural change, keep focus on the button if it is still usable, else on the selected layer. */
  const keepFocus = (button: HTMLButtonElement) => {
    if (!button.disabled) return button.focus();
    if (layers.length > 0) focusSelected();
    else addBtn.focus();
  };

  addBtn.addEventListener('click', () => {
    if (layers.length >= MAX_LAYERS) return;
    layers.push({ ...DEFAULT_LAYER });
    selected = layers.length - 1;
    renderAll();
    syncUrl();
    keepFocus(addBtn);
    say(`Layer ${selected + 1} added · ${layers.length} layers`);
  });

  const move = (by: -1 | 1, button: HTMLButtonElement) => {
    const to = selected + by;
    if (to < 0 || to >= layers.length) return;
    [layers[selected], layers[to]] = [layers[to]!, layers[selected]!];
    selected = to;
    renderAll();
    syncUrl();
    keepFocus(button);
    say(`Moved to layer ${selected + 1} of ${layers.length}`);
  };
  upBtn.addEventListener('click', () => move(-1, upBtn));
  downBtn.addEventListener('click', () => move(1, downBtn));

  removeBtn.addEventListener('click', () => {
    if (layers.length === 0) return;
    layers.splice(selected, 1);
    selected = Math.min(selected, Math.max(layers.length - 1, 0));
    renderAll();
    syncUrl();
    // Focus the layer that took the removed one's place, or Add layer when none are left.
    if (layers.length > 0) focusSelected();
    else addBtn.focus();
    say(`Layer removed · ${layers.length === 1 ? '1 layer' : `${layers.length} layers`}`);
  });

  // ---------- Presets ----------
  for (const b of presetBtns) {
    b.addEventListener('click', () => {
      const p = PRESETS[Number(b.dataset.preset)];
      if (!p) return;
      layers = clone(p.layers);
      selected = 0;
      renderAll();
      syncUrl();
      say(`${p.name} preset: ${toCssDeclaration(layers)}`);
    });
  }

  // ---------- Preview surface ----------
  const setSurface = (value: string) => {
    stage.dataset.surface = value === 'dark' ? 'dark' : 'light';
  };
  for (const r of surfaceRadios) r.addEventListener('change', () => r.checked && setSurface(r.value));
  // Start on the surface that matches the site theme.
  const theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  for (const r of surfaceRadios) r.checked = r.value === theme;
  setSurface(theme);

  bindOutputActions(root, { getText: () => toCssDeclaration(layers), filename: 'box-shadow.css' });

  // ---------- Start: a shared link, or the default preset ----------
  const shared = new URLSearchParams(window.location.search).get('s');
  const decoded = shared === null ? null : decodeLayers(shared);
  if (decoded) layers = decoded;
  renderAll();
  if (shared !== null && !decoded) {
    renderOutput(BAD_LINK);
    say(BAD_LINK);
  }
}
