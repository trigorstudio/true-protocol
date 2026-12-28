import { loadDemoContent, renderContributions } from '../live-content.js';

export const $ = s => document.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const safeColor = s => /^#[a-f0-9]{3,8}$/i.test(s || '') ? s : '#ae9acb';
export async function loadData() {
  const { data, contributions } = await loadDemoContent('dark-fantasy-rpg');
  renderContributions('dark-fantasy-rpg', contributions.filter(c => !c.personnage));
  return { ...data, contributions };
}
export function readStore(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }
export function store(key,value) { try { localStorage.setItem(key,JSON.stringify(value)); } catch {} }
export function contributionContext(message) { document.querySelector('true-connect')?.setAttribute('context', message); }
