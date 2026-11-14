/**
 * Engine id → widget component. The tool page renders
 *   <Widget engine={tool.engine} config={tool.engineConfig} slug={tool.slug} />
 * where `Widget = widgetFor(tool.engine)`.
 *
 * Widget convention:
 * - The widget takes its mode from `engine`. `config` is the tool's
 *   `engineConfig`, already validated against `engineConfigSchemas[engine]`
 *   (src/data/schema.ts), so it is typed and trustworthy.
 * - The root element carries `data-widget="<engineId>"`. Anything else the
 *   client script needs from the server (a direction, a preset) is rendered as
 *   an explicit `data-*` attribute on the root. Client scripts never import
 *   src/data (that would bundle Zod).
 * - Element ids are derived from `slug` (`${slug}-input`), and client scripts
 *   find elements inside their own root by `data-field`, never by global id.
 * - Option groups are `<fieldset class="widget-options">` + `<legend>`.
 * - Copy/Download buttons are wired with `bindOutputActions` (src/lib/client/ui.ts);
 *   a binary file (PNG, ICO, PDF) is downloaded with `bindBlobDownload`.
 * - A page-level paste handler leaves text-entry fields alone with
 *   `isTextEntryTarget` (src/lib/client/paste.ts), so a paste with focus on
 *   the dropzone, a checkbox, a radio or a slider still reaches the widget.
 *
 * Every engine has its widget; PendingWidget.astro remains for future engines.
 */
import type { EngineConfig, EngineId } from '../data/schema';
import AspectRatio from './AspectRatio.astro';
import BoxShadow from './BoxShadow.astro';
import DataConvert from './DataConvert.astro';
import Ico from './Ico.astro';
import PxRem from './PxRem.astro';
import RasterConvert from './RasterConvert.astro';
import Slugify from './Slugify.astro';
import SvgToPdf from './SvgToPdf.astro';
import SvgToPng from './SvgToPng.astro';
import TextTransform from './TextTransform.astro';
import Uuid from './Uuid.astro';
import VideoBitrate from './VideoBitrate.astro';

export type WidgetProps<E extends EngineId = EngineId> = {
  engine: E;
  config: EngineConfig<E>;
  slug: string;
};

/** A widget for engine E must accept WidgetProps<E>; `satisfies` below checks each entry. */
type WidgetFor<E extends EngineId> = (props: WidgetProps<E>) => unknown;

const WIDGETS = {
  'line-breaks': TextTransform,
  'extra-spaces': TextTransform,
  slugify: Slugify,
  uuid: Uuid,
  'json-to-csv': DataConvert,
  'csv-to-json': DataConvert,
  'yaml-to-json': DataConvert,
  'px-rem': PxRem,
  'aspect-ratio': AspectRatio,
  'video-bitrate': VideoBitrate,
  'box-shadow': BoxShadow,
  'svg-to-png': SvgToPng,
  ico: Ico,
  'svg-to-pdf': SvgToPdf,
  'png-to-webp': RasterConvert,
  'webp-to-png': RasterConvert,
} satisfies { [E in EngineId]: WidgetFor<E> };

export function widgetFor<E extends EngineId>(engine: E): WidgetFor<E> {
  return WIDGETS[engine] as WidgetFor<E>;
}
