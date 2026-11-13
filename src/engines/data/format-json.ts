/** JSON text with 2 or 4 spaces of indentation, or minified with 0. */
export type JsonIndent = 0 | 2 | 4;

/**
 * Stringify a parsed value for display. `undefined` (which JSON.stringify
 * drops) is written as `null`, so the output is always valid JSON.
 */
export function formatJson(value: unknown, indent: JsonIndent): string {
  return JSON.stringify(value, null, indent === 0 ? undefined : indent) ?? 'null';
}
