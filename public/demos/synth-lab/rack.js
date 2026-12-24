export class Rack {
  constructor(catalog) {
    this.catalog = catalog;
    this.selected = new Set();
    this.muted = new Set();
    this.patterns = {};
  }
  get widgets() { return this.catalog.filter(i => this.selected.has(i.id)); }
  get audible() { return this.widgets.filter(i => !this.muted.has(i.id)); }
  add(id) {
    if (this.selected.has(id) || !this.catalog.some(i => i.id === id)) return false;
    this.selected.add(id);
    return true;
  }
  remove(id) { this.muted.delete(id); return this.selected.delete(id); }
  loadPatterns(patterns = {}) {
    this.patterns = Object.fromEntries(this.catalog.map(i => [i.id, [...new Set(
      (Array.isArray(patterns?.[i.id]) ? patterns[i.id] : []).filter(s => Number.isInteger(s) && s >= 0 && s < 16)
    )]]));
  }
  toggle(id, step) {
    if (!this.selected.has(id) || !Number.isInteger(step) || step < 0 || step > 15) return;
    const values = this.patterns[id] || [];
    this.patterns[id] = values.includes(step) ? values.filter(s => s !== step) : [...values, step].sort((a,b) => a-b);
  }
}
