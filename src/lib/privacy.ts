/**
 * The "Private by design" paragraph on each tool page (spec §6.6). It varies
 * by what the tool actually handles, so every sentence is true on every page:
 * text tools never see files, the UUID generator takes no input at all, the
 * calculators handle numbers only. No "no limits" claims: several tools have
 * limits (1–1000 UUIDs, the 50 MB file warning).
 */
import type { EngineId } from '../data/schema';

export type PrivacyFamily = 'text' | 'generator' | 'data' | 'calculator' | 'image';

export const ENGINE_FAMILY: Record<EngineId, PrivacyFamily> = {
  'line-breaks': 'text',
  'extra-spaces': 'text',
  slugify: 'text',
  uuid: 'generator',
  'json-to-csv': 'data',
  'csv-to-json': 'data',
  'yaml-to-json': 'data',
  'px-rem': 'calculator',
  'aspect-ratio': 'calculator',
  'video-bitrate': 'calculator',
  'box-shadow': 'calculator',
  'svg-to-png': 'image',
  ico: 'image',
  'svg-to-pdf': 'image',
  'png-to-webp': 'image',
  'webp-to-png': 'image',
};

const NOTES: Record<PrivacyFamily, string> = {
  text: 'The text you paste or type is processed in this browser tab. It is never uploaded or stored, so you can clean up internal documents or customer data without it leaving your device. No account needed.',
  generator:
    'Each UUID is created on your device by your browser’s cryptographically secure random generator. Nothing is fetched from a server, and the values you generate are never sent or stored anywhere.',
  data: 'Whatever you paste or drop here is parsed in this browser tab and never uploaded, so exports holding customer records, tokens or internal URLs stay on your device. No account needed.',
  calculator:
    'Every calculation runs in this browser tab, so results update the moment you change a value. There is nothing to upload, no account to create and nothing to install.',
  image:
    'Your files are decoded and converted in this browser tab and never uploaded, so client artwork and unreleased designs stay on your device. No account and no watermark.',
};

export function privacyNote(engine: EngineId): string {
  return NOTES[ENGINE_FAMILY[engine]];
}
