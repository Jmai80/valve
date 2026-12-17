// Bygger en fristående index.html i repots rot av källfilerna i src/.
// GitHub Pages serverar den filen direkt.
const fs = require('fs');
const path = require('path');
const src = f => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
let html = src('index.html');
const parts = { CSS: src('style.css'), ENGINE: src('engine.js'), LEVELS: src('levels.js'), SPRITES: src('sprites.js'), GAME: src('game.js') };
for (const [k, v] of Object.entries(parts)) html = html.replace('/*' + k + '*/', () => v);
fs.writeFileSync(path.join(__dirname, 'index.html'), html);
console.log('index.html', (html.length / 1024).toFixed(1) + ' kB');
