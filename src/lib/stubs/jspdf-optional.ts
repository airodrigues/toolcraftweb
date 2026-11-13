/**
 * Stands in for jsPDF's optional dependencies (html2canvas, dompurify,
 * canvg); astro.config.mjs aliases them here. jsPDF imports them only for
 * `html()` and `addSvgAsImage()`, which SVG to PDF never calls (svg2pdf.js
 * draws vectors itself), so they are neither bundled nor fetched.
 */
const unavailable = () => {
  throw new Error('This jsPDF feature is not included on this site.');
};

export default unavailable;
