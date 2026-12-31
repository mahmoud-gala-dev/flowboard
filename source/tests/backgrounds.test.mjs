import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TRELLO_SOLIDS, TRELLO_GRADIENTS, TRELLO_PHOTOS, TRELLO_COVER_COLORS,
  allBackgrounds, backgroundById, isKnownBackground, resolveBoardBackground,
  backgroundStyle, boardTextColor, boardTextMode, backgroundName, boardTileStyle,
  BOARD_TEXT_DARK, BOARD_TEXT_LIGHT, DEFAULT_BACKGROUND,
} from '../src/board/backgrounds.js';

test('background ids are unique and the catalogue is complete', () => {
  const ids = allBackgrounds().map(b => b.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(allBackgrounds().length, TRELLO_GRADIENTS.length + TRELLO_SOLIDS.length);
  assert.equal(TRELLO_SOLIDS.length, 9, 'Trello ships nine solid board colours');
  assert.equal(TRELLO_PHOTOS.length, 10);
  assert.equal(TRELLO_COVER_COLORS.length, 10, 'Trello ships ten card-cover colours');
  for (const b of [...allBackgrounds(), ...TRELLO_PHOTOS]) {
    assert.ok(b.name.ar && b.name.en, `${b.id} needs both names`);
  }
});

test('every Trello solid keeps its documented hex', () => {
  const hexes = Object.fromEntries(TRELLO_SOLIDS.map(s => [s.id, s.hex]));
  assert.equal(hexes.blue, '#0079BF');
  assert.equal(hexes.green, '#519839');
  assert.equal(hexes.red, '#B04632');
  assert.equal(hexes.purple, '#89609E');
  assert.equal(hexes.pink, '#CD5A91');
  assert.equal(hexes.lime, '#4BBF6B');
  assert.equal(hexes.sky, '#00AECC');
  assert.equal(hexes.grey, '#838C91');
  assert.equal(hexes.orange, '#D29034');
});

test('photo backgrounds point at shipped files with a measured text colour', () => {
  for (const p of TRELLO_PHOTOS) {
    assert.match(p.src, /^bg\/[a-z-]+\.jpg$/);
    assert.match(p.thumb, /^bg\/thumbs\/[a-z-]+\.jpg$/, p.id + ' needs a picker thumbnail');
    assert.ok(p.text === 'light' || p.text === 'dark');
    assert.match(p.top, /^#[0-9A-F]{6}$/i);
    assert.match(p.bottom, /^#[0-9A-F]{6}$/i);
  }
});

test('backgroundById falls back to the default board blue', () => {
  assert.equal(backgroundById('nope').id, DEFAULT_BACKGROUND);
  assert.equal(backgroundById(undefined).id, DEFAULT_BACKGROUND);
  assert.equal(backgroundById('photo-beach').id, 'photo-beach');
  assert.equal(isKnownBackground('grad-teal'), true);
  assert.equal(isKnownBackground('grad-nope'), false);
});

test('backgroundStyle renders solid, gradient, photo, tiled and custom backgrounds', () => {
  assert.deepEqual(backgroundStyle({ background: 'blue' }), { background: '#0079BF' });

  const grad = backgroundStyle({ background: 'grad-purple' });
  assert.match(grad.background, /^linear-gradient\(180deg, #89609E 0%, #5F3F72 100%\)$/);

  const photo = backgroundStyle({ background: 'photo-mountains' });
  assert.equal(photo.backgroundImage, 'url(bg/mountains.jpg)');
  assert.equal(photo.backgroundSize, 'cover');
  assert.equal(photo.backgroundRepeat, 'no-repeat');

  const tiled = backgroundStyle({ background: 'photo-mountains', backgroundTile: true });
  assert.equal(tiled.backgroundRepeat, 'repeat');
  assert.equal(tiled.backgroundSize, '360px auto');

  const custom = backgroundStyle({ background: 'custom', backgroundImage: 'data:image/png;base64,AAA' });
  assert.equal(custom.backgroundImage, 'url(data:image/png;base64,AAA)');
});

test('legacy boards saved with a raw colour or gradient still render', () => {
  const solid = resolveBoardBackground({ color: '#0079BF' });
  assert.equal(solid.type, 'solid');
  assert.equal(solid.id, 'blue');

  const legacy = resolveBoardBackground({ color: 'linear-gradient(135deg,#5b5bd6,#8f5bf0)' });
  assert.equal(legacy.type, 'legacy');
  assert.equal(backgroundStyle({ color: legacy.css }).background, 'linear-gradient(135deg,#5b5bd6,#8f5bf0)');

  assert.equal(resolveBoardBackground({}).id, DEFAULT_BACKGROUND);
});

test('board text colour follows the background brightness, then the board pref', () => {
  assert.equal(boardTextColor({ background: 'blue' }), BOARD_TEXT_LIGHT);
  assert.equal(boardTextColor({ background: 'photo-beach' }), BOARD_TEXT_DARK, 'the beach photo measures bright');
  assert.equal(boardTextColor({ background: 'photo-beach', backgroundText: 'light' }), BOARD_TEXT_LIGHT);
  assert.equal(boardTextMode({ background: 'photo-city' }), 'dark');
  assert.equal(boardTextMode({ background: 'grad-dark-blue' }), 'light');
});

test('the boards list tile uses the same background', () => {
  assert.deepEqual(boardTileStyle({ background: 'green' }), { background: '#519839' });
  const tile = boardTileStyle({ background: 'photo-desert' });
  assert.equal(tile.backgroundImage, 'url(bg/desert.jpg)');
  assert.equal(tile.backgroundSize, 'cover');
});

test('backgroundName is bilingual', () => {
  assert.equal(backgroundName('photo-beach', 'ar'), 'شاطئ');
  assert.equal(backgroundName('photo-beach', 'en'), 'Beach');
  assert.equal(backgroundName('grad-blue', 'en'), 'Blue gradient');
  assert.equal(backgroundName('missing', 'en'), 'Blue');
});
