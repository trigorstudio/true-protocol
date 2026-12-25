import test from 'node:test';
import assert from 'node:assert/strict';
import { pageLayout } from '../public/demos/pages.js';

test('card pages fit width and height, including portrait and landscape phones', () => {
  for (const [width, height] of [[1280, 480], [320, 350], [580, 150], [300, 110]]) {
    for (const items of [1, 5, 6, 27, 100]) {
      const { columns, capacity, count, side } = pageLayout({ width, height, items });
      const rows = capacity / columns;
      assert.ok(columns * side + (columns - 1) * 12 <= width);
      assert.ok(rows * side + (rows - 1) * 12 <= height);
      assert.ok((count - 1) * capacity < items && count * capacity >= items);
      assert.ok(side >= 100, 'controls stay usable instead of squeezing every card onto one page');
    }
  }
});

test('an empty rack has one finite layout, and new cards produce reachable pages', () => {
  assert.equal(pageLayout({ width: 320, height: 350, items: 0 }).count, 1);
  const single = pageLayout({ width: 320, height: 350, items: 1 });
  const full = pageLayout({ width: 320, height: 350, items: 5 });
  assert.equal(single.side, full.side);
  assert.equal(full.capacity, 1);
  assert.equal(full.count, 5);
});
