// Each computer strength has a friendly character. Shown while playing and in the level pickers.
const P = { 1: ['🐣', 'Pip'], 2: ['🐢', 'Shelly'], 3: ['🦊', 'Rusty'], 4: ['🦉', 'Professor Hoot'], 5: ['🐉', 'Dragona'], 6: ['🤖', 'Rook-9000'] };
export const persona = (id) => { const [icon, name] = P[id] || ['🤖', 'Computer']; return { icon, name }; };

// A short line from the character at the start and end of a game.
const SAY = {
  1: { start: 'Hi! I am still learning. Be gentle!', win: 'I won?! Wow, I did not see that coming!', lose: 'Great game! Can we play again?', draw: 'A draw! That feels like a win to me.' },
  2: { start: 'Take your time. I am not in a hurry.', win: 'Slow and steady wins the race.', lose: 'You were quicker than me this time.', draw: 'We both did fine. A draw!' },
  3: { start: 'Let us see what you have got.', win: 'Good fight! Better luck next time.', lose: 'Nicely played. I will be sharper next game.', draw: 'Evenly matched. A fair draw.' },
  4: { start: 'Hoo! Let us have a thoughtful game.', win: 'Study your mistakes and you will improve.', lose: 'Impressive. I shall go and study.', draw: 'A well-balanced game, a draw.' },
  5: { start: 'Prepare yourself. I do not go easy.', win: 'Another victory for the dragon.', lose: 'You have bested me. Well earned.', draw: 'A draw. I respect that.' },
  6: { start: 'Calculating. Good luck, human.', win: 'Outcome: victory. Thank you for playing.', lose: 'Unexpected result. Recalibrating.', draw: 'Result: draw. Within expected range.' },
};
export const quip = (id, kind) => (SAY[id] || SAY[3])[kind];

/** The character's name and line as two text nodes, so each can be translated on its own. */
export const saying = (id, kind) => { const { icon, name } = persona(id); const f = document.createDocumentFragment(); const a = document.createElement('span'); a.textContent = `${icon} ${name}: `; const b = document.createElement('span'); b.textContent = quip(id, kind); f.append(a, b); return f; };
