/* ==========================================================================
   Trello's board-background model, mirrored 1:1.

   Trello stores three board prefs:  background (an id), backgroundBrightness
   ("dark" = dark board, so light text) and backgroundTile (repeat the image
   instead of filling the screen). This module is the catalogue plus the pure
   helpers that turn those prefs into CSS, so the app and the tests share one
   source of truth.

   Solid ids and hexes are Trello's own (blue #0079BF is the classic board
   blue Trello's API returns for prefs/backgroundColor). Gradients follow
   Trello's "<colour> gradient" naming in the Change background panel. Photos
   are the ready-made set shipped in /bg (Trello's own photo tab is an Unsplash
   search; these are the local equivalent, each with the top/bottom colours and
   text colour measured from the image).
   ========================================================================== */

export const TRELLO_SOLIDS = [
  { id: 'blue', type: 'solid', hex: '#0079BF', name: { ar: 'أزرق', en: 'Blue' } },
  { id: 'orange', type: 'solid', hex: '#D29034', name: { ar: 'برتقالي', en: 'Orange' } },
  { id: 'green', type: 'solid', hex: '#519839', name: { ar: 'أخضر', en: 'Green' } },
  { id: 'red', type: 'solid', hex: '#B04632', name: { ar: 'أحمر', en: 'Red' } },
  { id: 'purple', type: 'solid', hex: '#89609E', name: { ar: 'موف', en: 'Purple' } },
  { id: 'pink', type: 'solid', hex: '#CD5A91', name: { ar: 'وردي', en: 'Pink' } },
  { id: 'lime', type: 'solid', hex: '#4BBF6B', name: { ar: 'ليموني', en: 'Lime' } },
  { id: 'sky', type: 'solid', hex: '#00AECC', name: { ar: 'سماوي', en: 'Sky' } },
  { id: 'grey', type: 'solid', hex: '#838C91', name: { ar: 'رمادي', en: 'Grey' } },
];

export const TRELLO_GRADIENTS = [
  { id: 'grad-blue', type: 'gradient', top: '#0079BF', bottom: '#0067A3', name: { ar: 'تدرّج أزرق', en: 'Blue gradient' } },
  { id: 'grad-dark-blue', type: 'gradient', top: '#1D3B5C', bottom: '#0A1929', name: { ar: 'تدرّج أزرق غامق', en: 'Dark blue gradient' } },
  { id: 'grad-teal', type: 'gradient', top: '#00AECC', bottom: '#007C93', name: { ar: 'تدرّج تركواز', en: 'Teal gradient' } },
  { id: 'grad-green', type: 'gradient', top: '#519839', bottom: '#2F6B22', name: { ar: 'تدرّج أخضر', en: 'Green gradient' } },
  { id: 'grad-purple', type: 'gradient', top: '#89609E', bottom: '#5F3F72', name: { ar: 'تدرّج موف', en: 'Purple gradient' } },
  { id: 'grad-pink', type: 'gradient', top: '#CD5A91', bottom: '#9B3B6C', name: { ar: 'تدرّج وردي', en: 'Pink gradient' } },
  { id: 'grad-orange', type: 'gradient', top: '#D29034', bottom: '#A85F1E', name: { ar: 'تدرّج برتقالي', en: 'Orange gradient' } },
  { id: 'grad-grey', type: 'gradient', top: '#838C91', bottom: '#4E585F', name: { ar: 'تدرّج رمادي', en: 'Grey gradient' } },
];

export const TRELLO_PHOTOS = [
  { id: 'photo-mountains', type: 'photo', src: 'bg/mountains.jpg', thumb: 'bg/thumbs/mountains.jpg', top: '#557F9A', bottom: '#6B6D6B', text: 'light', name: { ar: 'جبال ثلج', en: 'Snow mountains' } },
  { id: 'photo-forest', type: 'photo', src: 'bg/forest.jpg', thumb: 'bg/thumbs/forest.jpg', top: '#1E515C', bottom: '#627C5E', text: 'light', name: { ar: 'غابة', en: 'Forest' } },
  { id: 'photo-beach', type: 'photo', src: 'bg/beach.jpg', thumb: 'bg/thumbs/beach.jpg', top: '#B8CFDC', bottom: '#617176', text: 'dark', name: { ar: 'شاطئ', en: 'Beach' } },
  { id: 'photo-waterfall', type: 'photo', src: 'bg/waterfall.jpg', thumb: 'bg/thumbs/waterfall.jpg', top: '#294232', bottom: '#546462', text: 'light', name: { ar: 'شلال', en: 'Waterfall' } },
  { id: 'photo-night-forest', type: 'photo', src: 'bg/night-forest.jpg', thumb: 'bg/thumbs/night-forest.jpg', top: '#BCA880', bottom: '#09212F', text: 'light', name: { ar: 'غابة بالليل', en: 'Forest at night' } },
  { id: 'photo-clouds', type: 'photo', src: 'bg/clouds.jpg', thumb: 'bg/thumbs/clouds.jpg', top: '#4D5D61', bottom: '#757066', text: 'light', name: { ar: 'سحاب', en: 'Clouds' } },
  { id: 'photo-blossom', type: 'photo', src: 'bg/blossom.jpg', thumb: 'bg/thumbs/blossom.jpg', top: '#6D6176', bottom: '#597177', text: 'light', name: { ar: 'زهور', en: 'Blossom' } },
  { id: 'photo-meadow', type: 'photo', src: 'bg/meadow.jpg', thumb: 'bg/thumbs/meadow.jpg', top: '#AEC3CA', bottom: '#121006', text: 'light', name: { ar: 'مرج', en: 'Meadow' } },
  { id: 'photo-desert', type: 'photo', src: 'bg/desert.jpg', thumb: 'bg/thumbs/desert.jpg', top: '#7FBADB', bottom: '#805C43', text: 'dark', name: { ar: 'صحرا', en: 'Desert' } },
  { id: 'photo-city', type: 'photo', src: 'bg/city.jpg', thumb: 'bg/thumbs/city.jpg', top: '#C3DCEC', bottom: '#7F8284', text: 'dark', name: { ar: 'مدينة ساحلية', en: 'Coastal town' } },
];

/* Trello's ten card-cover colours (the same ten the label palette uses). */
export const TRELLO_COVER_COLORS = [
  { id: 'green', hex: '#61BD4F', name: { ar: 'أخضر', en: 'Green' } },
  { id: 'yellow', hex: '#F2D600', name: { ar: 'أصفر', en: 'Yellow' } },
  { id: 'orange', hex: '#FF9F1A', name: { ar: 'برتقالي', en: 'Orange' } },
  { id: 'red', hex: '#EB5A46', name: { ar: 'أحمر', en: 'Red' } },
  { id: 'purple', hex: '#C377E0', name: { ar: 'موف', en: 'Purple' } },
  { id: 'blue', hex: '#0079BF', name: { ar: 'أزرق', en: 'Blue' } },
  { id: 'sky', hex: '#00C2E0', name: { ar: 'سماوي', en: 'Sky' } },
  { id: 'lime', hex: '#51E898', name: { ar: 'ليموني', en: 'Lime' } },
  { id: 'pink', hex: '#FF78CB', name: { ar: 'وردي', en: 'Pink' } },
  { id: 'black', hex: '#344563', name: { ar: 'أسود', en: 'Black' } },
];

export const DEFAULT_BACKGROUND = 'blue';
export const BOARD_TEXT_DARK = '#172B4D';
export const BOARD_TEXT_LIGHT = '#FFFFFF';

const INDEX = new Map(
  [...TRELLO_SOLIDS, ...TRELLO_GRADIENTS, ...TRELLO_PHOTOS].map(b => [b.id, b])
);

export function allBackgrounds() {
  return [...TRELLO_GRADIENTS, ...TRELLO_SOLIDS];
}

export function backgroundById(id) {
  return INDEX.get(id) || INDEX.get(DEFAULT_BACKGROUND);
}

export function isKnownBackground(id) {
  return INDEX.has(id);
}

/** Board prefs → the background record. Falls back for boards saved before
 *  backgrounds existed, where `color` held a raw CSS gradient or hex. */
export function resolveBoardBackground(board) {
  if (!board) return INDEX.get(DEFAULT_BACKGROUND);
  if (board.background === 'custom' && board.backgroundImage) {
    return {
      id: 'custom',
      type: 'custom',
      src: board.backgroundImage,
      text: board.backgroundText || 'light',
      fallback: board.backgroundBottomColor || '#172B4D',
      name: { ar: 'صورة مرفوعة', en: 'Uploaded image' },
    };
  }
  const found = INDEX.get(board.background);
  if (found) return found;
  if (board.color) {
    const solid = TRELLO_SOLIDS.find(s => s.hex.toLowerCase() === String(board.color).toLowerCase());
    if (solid) return solid;
    return { id: 'legacy', type: 'legacy', css: board.color, text: 'light', name: { ar: 'خلفية قديمة', en: 'Old background' } };
  }
  return INDEX.get(DEFAULT_BACKGROUND);
}

/** Inline style for the board header and canvas. */
export function backgroundStyle(board) {
  const bg = resolveBoardBackground(board);
  if (bg.type === 'solid') return { background: bg.hex };
  if (bg.type === 'gradient') return { background: `linear-gradient(180deg, ${bg.top} 0%, ${bg.bottom} 100%)` };
  if (bg.type === 'legacy') return { background: bg.css };
  const style = { backgroundColor: bg.fallback || bg.bottom || BOARD_TEXT_DARK };
  style.backgroundImage = `url(${bg.src})`;
  if (board && board.backgroundTile) {
    style.backgroundSize = '360px auto';
    style.backgroundRepeat = 'repeat';
  } else {
    style.backgroundSize = 'cover';
    style.backgroundPosition = 'center center';
    style.backgroundRepeat = 'no-repeat';
  }
  return style;
}

/** Text colour Trello would use on this board: board prefs first, then the
 *  background's own measured brightness. */
export function boardTextColor(board) {
  const bg = resolveBoardBackground(board);
  const mode = (board && board.backgroundText) || bg.text || 'light';
  return mode === 'dark' ? BOARD_TEXT_DARK : BOARD_TEXT_LIGHT;
}

export function boardTextMode(board) {
  return boardTextColor(board) === BOARD_TEXT_DARK ? 'dark' : 'light';
}

export function backgroundName(id, lang = 'ar') {
  const bg = backgroundById(id);
  return (bg.name && (bg.name[lang] || bg.name.ar)) || id;
}

/** Small tile for the boards list: same background, thumbnail-sized. */
export function boardTileStyle(board) {
  const bg = resolveBoardBackground(board);
  if (bg.type === 'photo' || bg.type === 'custom') {
    return {
      backgroundColor: bg.bottom || BOARD_TEXT_DARK,
      backgroundImage: `url(${bg.src})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center center',
    };
  }
  return backgroundStyle(board);
}
