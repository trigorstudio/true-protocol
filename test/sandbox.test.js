import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanContributionMarkup, cssViolation } from '../src/sandbox.js';
import { valideFragment } from '../src/generateur.js';
import { analyzeFile } from '../src/static.js';

test('HTML output keeps inert artwork but strips navigation, downloads, forms and embedded resources', () => {
  const unsafe = [
    '<a download href="/document">Document</a>',
    '<a href="https://example.invalid/">Link</a>',
    '<a href="javascript:">JavaScript</a>',
    '<a href="data:text/plain,example">Data</a>',
    '<a href="blob:example">Blob</a>',
    '<meta http-equiv="refresh" content="0">',
    '<base href="https://example.invalid/">',
    '<object></object>', '<embed>', '<form><input></form>',
  ];
  for (const html of unsafe) {
    const cleaned = cleanContributionMarkup(`<div class="art" aria-label="Garden">${html}<span>Art</span></div>`);
    assert.ok(cleaned.violations.length, html);
    assert.match(cleaned.html, /<span>Art<\/span>/);
    assert.doesNotMatch(cleaned.html, /\b(?:download|href|src|action)=|<(?:meta|base|object|embed|form|input)\b/i);
    assert.throws(() => valideFragment({ html, css: '.art{color:green}' }), /Interdit/, html);
    assert.ok(analyzeFile({ path: 'art.html', content: html }).issues.some(issue => issue.severity === 'high'), html);
  }
});

test('CSS disallows resource loaders, URI schemes, dynamic properties and style markup', () => {
  for (const css of [
    '@import "external.css";',
    '@font-face{font-family:sample;src:url("sample.woff2")}',
    '.a{background:url(../asset.png)}',
    '.a{background:url(javascript:)}',
    '.a{background:url(data:image/png;base64,AAAA)}',
    '.a{background:url(blob:example)}',
    '.a{background:image-set("asset.png" 1x)}',
    '.a{width:expression(1)}',
    '.a{behavior:none}',
    '.a{/* </style> */ color:black}',
    String.raw`.a{content:"\2605"}`,
  ]) {
    assert.ok(cssViolation(css), css);
    assert.equal(cleanContributionMarkup('<div>Art</div>', css).css, '', css);
    assert.throws(() => valideFragment({ html: '<div>Art</div>', css }), /Interdit/, css);
  }
  const clean = cleanContributionMarkup('<svg viewBox="0 0 10 10"><path fill="url(#paint)" d="M0 0"></path></svg>',
    '@keyframes sway{to{transform:rotate(10deg)}} path{fill:url(#paint);animation:sway 2s}');
  assert.deepEqual(clean.violations, []);
  assert.match(clean.html, /fill="url\(#paint\)"/);
  assert.match(clean.css, /@keyframes sway/);
  assert.doesNotMatch(cleanContributionMarkup('<div style="background:url(asset.png)">Art</div>').html, /style=/);
});
