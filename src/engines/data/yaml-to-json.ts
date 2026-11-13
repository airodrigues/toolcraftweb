/**
 * YAML → JSON (spec §7, yaml-to-json) on js-yaml. The widget loads this
 * module with a dynamic import(), so js-yaml is never in the initial bundle.
 * One document gives its value; several (separated by `---`) give an array.
 */
import { loadAll, YAMLException } from 'js-yaml';
import { fail, ok, type EngineResult } from '../result';
import { formatJson, type JsonIndent } from './format-json';

export type YamlToJsonOptions = { indent: JsonIndent };

/** The JSON text plus how many YAML documents the input held. */
export type YamlConversion = { json: string; documents: number };

export function yamlToJson(text: string, opts: YamlToJsonOptions): EngineResult<string> {
  const r = convertYaml(text, opts);
  return r.ok ? ok(r.value.json) : r;
}

export function convertYaml(text: string, opts: YamlToJsonOptions): EngineResult<YamlConversion> {
  const input = text.replace(/^\uFEFF/, '');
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
  return ok({ json: formatJson(docs.length === 1 ? docs[0] : docs, opts.indent), documents: docs.length });
}
