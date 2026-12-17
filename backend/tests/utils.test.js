const test = require('node:test'); const assert = require('node:assert');
const buildPdf = require('../src/utils/pdf'); const { distanceM, validLoc } = require('../src/utils/geo');
test('pdf writer yields a valid-looking PDF', () => {
  const b = buildPdf([[{ t: 'text', x: 10, y: 10, s: 'Hi (there) \\ é' }]]);
  assert.ok(b.slice(0, 8).toString().startsWith('%PDF-1.4')); assert.ok(b.toString('latin1').includes('%%EOF'));
  assert.match(b.toString('latin1'), /\/Count 1/);
});
test('geo distance and validation', () => {
  assert.ok(Math.abs(distanceM({ lat: 12.9716, lng: 77.5946 }, { lat: 12.9716, lng: 77.5946 })) === 0);
  const d = distanceM({ lat: 12.9716, lng: 77.5946 }, { lat: 12.9726, lng: 77.5946 }); assert.ok(d > 100 && d < 125);
  assert.ok(!validLoc({ lat: 100, lng: 0 })); assert.ok(validLoc({ lat: '12.9', lng: '77.5' }));
});
