import { parseFragment, serialize, defaultTreeAdapter } from 'parse5';
import { IMAGE_LOCALE } from './frame.js';

const HTML = 'http://www.w3.org/1999/xhtml';
const SVG = 'http://www.w3.org/2000/svg';
const htmlTags = new Set('a abbr article aside b blockquote br button canvas caption code dd div dl dt em figcaption figure footer h1 h2 h3 h4 h5 h6 header hr i img kbd li main mark ol p pre s section small span strong sub sup table tbody td th thead tr u ul'.split(' '));
const svgTags = new Set('svg g defs title desc circle ellipse line path polygon polyline rect text tspan clipPath mask linearGradient radialGradient stop pattern symbol use'.split(' '));
const attrs = new Set('id class role title lang dir'.split(' '));
const svgAttrs = new Set('viewBox width height x y x1 x2 y1 y2 cx cy r rx ry fx fy d points transform fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-dasharray stroke-linejoin stroke-linecap opacity clip-path clip-rule mask gradientUnits gradientTransform offset stop-color stop-opacity patternUnits patternTransform preserveAspectRatio text-anchor dominant-baseline font-size'.split(' '));
const localReference = /^#[a-z_][\w.-]*$/i;
const localPaint = /^url\(\s*#[a-z_][\w.-]*\s*\)$/i;

// Sans fichier audio possible, un son vient forcément de ces API ou d'une balise.
export const SON = /\b(?:webkit|Offline)?AudioContext\b|\bnew\s+Audio\b|\bHTMLAudioElement\b|\bspeechSynthesis\b|<audio\b|createElement\s*\(\s*['"`]audio/i;

export function cssViolation(css) {
  const source = css.replace(/\/\*[\s\S]*?\*\//g, '');
  if (/[\\<]/.test(css)) return 'Échappement ou balisage interdit dans le CSS';
  if (/(?:^|[^\w-])(?:expression\s*\(|behavior\s*:|-moz-binding\s*:)/i.test(source)) return 'Code dynamique dans le CSS';
  if (/url\s*\(/i.test(source.replace(/url\(\s*#[a-z_][\w.-]*\s*\)/gi, ''))) return 'url() vers une ressource externe ou un URI interdit';
  if (/@(?:import|font-face)\b|\b(?:src|image|image-set|-webkit-image-set)\s*\(|\b(?:javascript|data|blob|https?)\s*:/i.test(source)) {
    return 'Import ou ressource externe interdite dans le CSS';
  }
  return '';
}

export function cleanContributionMarkup(html = '', css = '') {
  const violations = [];
  const badCss = cssViolation(css);
  if (badCss) violations.push(badCss);
  const fragment = parseFragment(html, { scriptingEnabled: true });

  function clean(node, depth) {
    for (const child of [...node.childNodes]) {
      if (defaultTreeAdapter.isTextNode(child)) continue;
      if (defaultTreeAdapter.isCommentNode(child)) {
        defaultTreeAdapter.detachNode(child);
        continue;
      }
      const { namespaceURI, tagName } = child;
      const svg = namespaceURI === SVG;
      if (depth >= 100 || !(svg ? svgTags.has(tagName) : namespaceURI === HTML && htmlTags.has(tagName))) {
        violations.push(`Balise interdite : <${tagName || '?'}>`);
        defaultTreeAdapter.detachNode(child);
        continue;
      }
      child.attrs = child.attrs.filter(({ name, value, namespace }) => {
        const allowed = !namespace && (attrs.has(name)
          || (tagName === 'img' && ((name === 'src' && value === IMAGE_LOCALE) || name === 'alt'))
          || (tagName === 'canvas' && /^(?:width|height)$/.test(name) && /^\d{1,4}$/.test(value)) || /^(?:aria|data)-[a-z0-9_-]+$/.test(name)
          || (name === 'style' && !cssViolation(value))
          || (svg && (
            (tagName === 'use' && name === 'href' && localReference.test(value))
            || (svgAttrs.has(name) && (localPaint.test(value) || !cssViolation(value)))
          )));
        const xmlns = name === 'xmlns' && value === SVG && svg;
        if (!allowed && !xmlns) violations.push(`Attribut interdit : ${name}`);
        return allowed;
      });
      clean(child, depth + 1);
    }
  }

  clean(fragment, 0);
  return { html: serialize(fragment), css: badCss ? '' : css, violations };
}
