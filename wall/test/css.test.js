// Finished chores and the aircon dial both use the class "dn". A bare .dn rule for one breaks the other.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
test('the aircon dial’s .dn rule stays inside the dial', () => {
  const css = fs.readFileSync(path.join(__dirname, '../public/wall.css'), 'utf8');
  assert.deepEqual(css.match(/(?<=^|[},])\.dn(?=[ {,])[^{]*\{/gm) || [], []);
});

test('the device pictures do not resize a song with a cover, which is also called art', () => {
  const css = require('node:fs').readFileSync(require('node:path').join(__dirname, '../public/wall.css'), 'utf8');
  assert.doesNotMatch(css, /(^|[},\n])\s*\.art[\s.{,]/);
});
