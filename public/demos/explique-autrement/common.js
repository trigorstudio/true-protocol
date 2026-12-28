import { loadDemoContent } from '../live-content.js';

export const $ = s => document.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export async function loadData() {
  const { data, contributions } = await loadDemoContent('explique-autrement');
  return { data, contributions };
}
