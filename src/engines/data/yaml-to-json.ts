/**
 * YAML → JSON (spec §7, yaml-to-json) on js-yaml. The widget loads this
 * module with a dynamic import(), so js-yaml is never in the initial bundle.
 * One document gives its value; several (separated by `---`) give an array.
 */
import { loadAll, YAMLException } from 'js-yaml';
import { fail, ok, type EngineResult } from '../result';
import { formatJson, type JsonIndent } from './format-json';

export type YamlToJsonOptions = { indent: JsonIndent };

export function yamlToJson(text: string, opts: YamlToJsonOptions): EngineResult<string> {
  const input = text.replace(/^﻿/, '');
  if (input.trim() === '') return fail('Input is empty');

  let docs: unknown[];
  try {
    docs = loadAll(input);
  } catch (e) {
    if (e instanceof YAMLException) {
      const reason = (e.reason || 'Invalid YAML').split('\n')[0]!;
      return fail(reason, e.mark ? e.mark.line + 1 : undefined, e.mark ? e.mark.column + 1 : undefined);
    }
    return fail(e instanceof Error ? e.message.split('\n')[0]! : 'Invalid YAML');
  }

  if (docs.length === 0) return fail('No YAML content found (only comments or document markers)');
  return ok(formatJson(docs.length === 1 ? docs[0] : docs, opts.indent));
}
