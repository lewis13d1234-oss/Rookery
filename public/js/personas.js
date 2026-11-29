// Each computer strength has a friendly character. Shown while playing and in the level pickers.
const P = { 1: ['🐣', 'Pip'], 2: ['🐢', 'Shelly'], 3: ['🦊', 'Rusty'], 4: ['🦉', 'Professor Hoot'], 5: ['🐉', 'Dragona'], 6: ['🤖', 'Rook-9000'] };
export const persona = (id) => { const [icon, name] = P[id] || ['🤖', 'Computer']; return { icon, name }; };
