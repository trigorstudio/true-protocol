import { apercu, loadDemoContent, renderContributions } from '../live-content.js';

export const $ = s => document.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const safeColor = s => /^#[a-f0-9]{3,8}$/i.test(s || '') ? s : '#ae9acb';
export async function loadData() {
  const { data, contributions } = await loadDemoContent('synth-lab');
  renderContributions('synth-lab', contributions.filter(c => !c.instrument));
  const ajoutes = contributions.filter(c => c.instrument).map(c => ({ ...c.instrument, id: c.slug, voteId: `ajout/${c.slug}`, author: c.author }));
  return { ...data, instruments: [...data.instruments, ...ajoutes], contributions, nouveau: apercu && ajoutes.at(-1)?.id };
}
export function readStore(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }
export function store(key,value) { if (apercu) return; try { localStorage.setItem(key,JSON.stringify(value)); } catch {} }
export function contributionContext(message) { document.querySelector('true-connect')?.setAttribute('context', message); }
