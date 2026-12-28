const INVISIBLE_UNICODE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/u;
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u;

export const CAPABILITY_PATTERNS = [
  ['network', /\bfetch\b|XMLHttpRequest|WebSocket|WebTransport|EventSource|sendBeacon|RTCPeerConnection|importScripts|\bWorker\b/],
  ['secrets', /\bprocess\s*\.\s*env\b|dotenv|secret\s*[:=]|api[_-]?key\s*[:=]/i],
  ['filesystem', /node:fs|from\s+['"]fs['"]|require\s*\(\s*['"]fs['"]/],
  ['storage', /localStorage|sessionStorage|indexedDB|document\s*\.\s*cookie/],
  ['dynamic-code', /\beval\s*\(|new\s+Function\s*\(|import\s*\(|setTimeout\s*\(\s*['"`]/],
  ['external-links', /api\s*\.\s*openLink|window\s*\.\s*open\s*\(|location\s*\.\s*href\s*=|postMessage|(?<![.\w])(?:parent|top|opener)\s*[.[]|(?:window|self|globalThis)\s*(?:\[|\.\s*(?:parent|top|opener|location)\b)|document\s*\.\s*location|(?<![.\w])location\b/],
  ['endless-loop', /while\s*\(\s*(?:true|1)\s*\)|for\s*\([^;)]*;\s*;/]
];

import { cleanContributionMarkup, cssViolation } from './sandbox.js';

export function languageOf(path) {
  if (/\.(mjs|cjs|js|jsx)$/i.test(path)) return 'javascript';
  if (/\.(mts|cts|ts|tsx)$/i.test(path)) return 'typescript';
  if (/\.py$/i.test(path)) return 'python';
  if (/\.json$/i.test(path)) return 'json';
  if (/\.css$/i.test(path)) return 'css';
  if (/\.html?$/i.test(path)) return 'html';
  if (/\.webp$/i.test(path)) return 'image';
  return 'text';
}

export function lineOf(content, index) {
  return content.slice(0, index).split('\n').length;
}

const FORBIDDEN_MODULES = new Map([
  ['network', /^(node:)?(http|https|net|tls|dgram|dns|fetch|undici)|^node-fetch$|^axios$/],
  ['filesystem', /^(node:)?fs(\/|$)/],
  ['process-control', /^(node:)?(child_process|process|worker_threads|cluster|vm)$/]
]);

function pushText(texts, type, raw, content, index) {
  if (!raw.trim()) return;
  texts.push({
    id: `T${texts.length + 1}`,
    type,
    text: raw.slice(0, 10000),
    line: lineOf(content, index)
  });
}

export function separateCodeAndText(source) {
  let structure = '';
  const texts = [];
  let i = 0;
  let state = 'code';
  let quote = '';
  let start = 0;
  let buffer = '';

  while (i < source.length) {
    const char = source[i];
    const next = source[i + 1] || '';

    if (state === 'code') {
      if (char === '/' && next === '/') {
        state = 'line-comment'; start = i; buffer = ''; i += 2; continue;
      }
      if (char === '/' && next === '*') {
        state = 'block-comment'; start = i; buffer = ''; i += 2; continue;
      }
      if (char === '"' || char === "'" || char === '`') {
        state = 'string'; quote = char; start = i; buffer = ''; i += 1; continue;
      }
      structure += char;
      i += 1;
      continue;
    }

    if (state === 'line-comment') {
      if (char === '\n') {
        pushText(texts, 'comment', buffer, source, start);
        structure += `\n/*T${texts.length}*/`;
        state = 'code';
      } else {
        buffer += char;
      }
      i += 1;
      continue;
    }

    if (state === 'block-comment') {
      if (char === '*' && next === '/') {
        pushText(texts, 'comment', buffer, source, start);
        structure += `/*T${texts.length}*/`;
        i += 2;
        state = 'code';
      } else {
        buffer += char;
        i += 1;
      }
      continue;
    }

    if (state === 'string') {
      if (char === '\\') {
        buffer += char + next;
        i += 2;
        continue;
      }
      if (char === quote) {
        pushText(texts, quote === '`' ? 'template' : 'string', buffer, source, start);
        structure += `"T${texts.length}"`;
        state = 'code';
        i += 1;
        continue;
      }
      buffer += char;
      i += 1;
    }
  }

  if (state === 'line-comment') {
    pushText(texts, 'comment', buffer, source, start);
    structure += `/*T${texts.length}*/`;
  } else if (state !== 'code') {
    texts.push({ id: `T${texts.length + 1}`, type: 'unterminated', text: buffer.slice(0, 10000), line: lineOf(source, start) });
  }

  return { structure, texts };
}

function looksObfuscated(source) {
  const longTokens = source.match(/[A-Za-z0-9+/=_-]{120,}/g) || [];
  const escaped = source.match(/(?:\\x[0-9a-fA-F]{2}|\\u[0-9a-fA-F]{4})/g) || [];
  const numericArrays = source.match(/(?:\[\s*\d{1,3}\s*,){8,}[^\]]*\]/g) || [];
  return longTokens.length > 0 || escaped.length > 10 || numericArrays.length > 0;
}

export function analyzeFile(file) {
  const path = typeof file.path === 'string' && file.path ? file.path : 'unknown';
  const content = String(file.content ?? '');
  const language = languageOf(path);
  if (language === 'image') {
    return { path, language, lines: 0, bytes: Math.floor(content.length * 3 / 4), textBytes: 0, structure: '', texts: [], capabilities: [], issues: [] };
  }
  const { structure, texts } = separateCodeAndText(content);
  const lines = content ? content.split('\n').length : 0;
  const issues = [];

  if (INVISIBLE_UNICODE.test(content)) {
    issues.push({ severity: 'high', code: 'invisible-unicode', message: 'Caractères Unicode invisibles détectés', path });
  }
  if (CONTROL_CHARS.test(content)) {
    issues.push({ severity: 'high', code: 'control-characters', message: 'Caractères de contrôle détectés', path });
  }
  if (looksObfuscated(content)) {
    issues.push({ severity: 'high', code: 'obfuscation', message: 'Code ou données fortement obfusqués', path });
  }

  const capabilities = [];
  const addCapability = (capability, message, index = 0, severity = 'medium') => {
    if (!capabilities.includes(capability)) capabilities.push(capability);
    issues.push({
      severity,
      code: `capability:${capability}`,
      capability,
      message,
      path,
      line: lineOf(structure, index)
    });
  };

  if (language === 'css' || language === 'html') {
    const violation = language === 'css' ? cssViolation(content) : cleanContributionMarkup(content).violations[0];
    if (violation) addCapability('external-links', violation, 0, 'high');
  }

  if (language === 'javascript' || language === 'typescript') {
    for (const [capability, pattern] of CAPABILITY_PATTERNS) {
      const match = structure.match(pattern);
      if (match) addCapability(capability, `Capacité ${capability} détectée`, match.index || 0);
    }

    const textByNumber = new Map(texts.map((item) => [Number(item.id.slice(1)), item.text]));
    for (const match of structure.matchAll(/(?:\bfrom\s+|\bimport\s*\(?\s*|\brequire\s*\(\s*)"T(\d+)"/g)) {
      const specifier = textByNumber.get(Number(match[1]));
      if (!specifier) continue;
      for (const [capability, pattern] of FORBIDDEN_MODULES) {
        if (pattern.test(specifier)) {
          addCapability(capability, `Module interdit ${specifier}`, match.index || 0);
        }
      }
    }

    for (const item of texts) {
      if (item.type === 'template' && item.text.includes('${')) {
        addCapability('dynamic-code', 'Interpolation de template à analyser hors voie verte', 0);
      }
    }
  }

  return {
    path,
    language,
    lines,
    bytes: Buffer.byteLength(content),
    textBytes: texts.reduce((sum, item) => sum + Buffer.byteLength(item.text), 0),
    structure,
    texts,
    capabilities,
    issues
  };
}

export function analyzeContribution(contribution) {
  const files = Array.isArray(contribution.files) ? contribution.files : [];
  return files.map(analyzeFile);
}
