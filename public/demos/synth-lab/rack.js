// Une case sans note enregistrée garde une note par défaut : un petit arpège pour la basse, DO pour les autres claviers.
const BASS_LINE = [0, 0, 2, 0, 4, 0, 2, 0];
export const isNote = n => Number.isInteger(n) && n >= 0 && n < 8;
export class Rack {
  constructor(catalog) {
    this.catalog = catalog;
    this.selected = new Set();
    this.muted = new Set();
    this.patterns = {};
    this.notes = {};
  }
  get widgets() { return this.catalog.filter(i => this.selected.has(i.id)); }
  get audible() { return this.widgets.filter(i => !this.muted.has(i.id)); }
  add(id) {
    if (this.selected.has(id) || !this.catalog.some(i => i.id === id)) return false;
    this.selected.add(id);
    return true;
  }
  remove(id) { this.muted.delete(id); return this.selected.delete(id); }
  restore(widgets, muted) {
    if (Array.isArray(widgets)) widgets.forEach(id => this.add(id));
    if (Array.isArray(muted)) for (const id of muted) if (this.selected.has(id)) this.muted.add(id);
  }
  loadPatterns(patterns = {}, notes = {}) {
    this.patterns = Object.fromEntries(this.catalog.map(i => [i.id, [...new Set(
      (Array.isArray(patterns?.[i.id]) ? patterns[i.id] : []).filter(s => Number.isInteger(s) && s >= 0 && s < 16)
    )]]));
    this.notes = Object.fromEntries(this.catalog.filter(i => i.kind === 'tone').map(i => [i.id, Object.fromEntries(
      this.patterns[i.id].map(s => [s, notes?.[i.id]?.[s]]).filter(([, note]) => isNote(note))
    )]));
  }
  note(id, step) { return this.notes[id]?.[step] ?? (id === 'bass' ? BASS_LINE[Math.floor(step / 2)] : 0); }
  clear(id) { this.patterns[id] = []; if (this.notes[id]) this.notes[id] = {}; }
  randomize(id, random = Math.random) {
    const instrument = this.widgets.find(i => i.id === id);
    if (!instrument) return;
    const chance = instrument.kind === 'hat' ? .55 : instrument.kind === 'kick' ? .3 : .25;
    const steps = Array.from({ length: 16 }, (_, s) => s).filter(() => random() < chance);
    this.clear(id);
    this.patterns[id] = steps.length ? steps : [0];
    if (this.notes[id]) for (const s of this.patterns[id]) this.notes[id][s] = Math.floor(random() * 8);
  }
  // Sur un clavier, une autre note remplace celle de la case ; la même note l'efface.
  toggle(id, step, note) {
    if (!this.selected.has(id) || !Number.isInteger(step) || step < 0 || step > 15) return;
    const values = this.patterns[id] || [];
    if (this.notes[id] && isNote(note)) {
      const change = values.includes(step) && this.note(id, step) !== note;
      this.notes[id][step] = note;
      if (change) return;
    }
    this.patterns[id] = values.includes(step) ? values.filter(s => s !== step) : [...values, step].sort((a,b) => a-b);
  }
}
