/**
 * Engine id → widget component. The tool page renders
 *   <Widget config={tool.engineConfig} slug={tool.slug} engine={tool.engine} />
 * where `Widget = widgetFor(tool.engine)`. Every widget's root element carries
 * `data-widget="<engineId>"` and `data-config` (JSON of `config`); client
 * scripts read their settings from there, never from src/data (that would
 * bundle Zod). `engine` is passed so shared placeholders can label themselves;
 * real widgets may ignore it.
 *
 * Each widget task replaces its PendingWidget entry.
 */
import type { EngineId } from '../data/schema';
import PendingWidget from './PendingWidget.astro';
import Slugify from './Slugify.astro';
import TextTransform from './TextTransform.astro';
import Uuid from './Uuid.astro';

export type WidgetProps = {
  config: Record<string, unknown>;
  slug: string;
  engine: EngineId;
};

export type WidgetComponent = (props: WidgetProps) => unknown;

const WIDGETS: Record<EngineId, WidgetComponent> = {
  'line-breaks': TextTransform,
  'extra-spaces': TextTransform,
  slugify: Slugify,
  uuid: Uuid,
  'json-to-csv': PendingWidget,
  'csv-to-json': PendingWidget,
  'yaml-to-json': PendingWidget,
  'px-rem': PendingWidget,
  'aspect-ratio': PendingWidget,
  'video-bitrate': PendingWidget,
  'box-shadow': PendingWidget,
  'svg-to-png': PendingWidget,
  ico: PendingWidget,
  'svg-to-pdf': PendingWidget,
  'png-to-webp': PendingWidget,
  'webp-to-png': PendingWidget,
};

export function widgetFor(engine: EngineId): WidgetComponent {
  return WIDGETS[engine];
}
