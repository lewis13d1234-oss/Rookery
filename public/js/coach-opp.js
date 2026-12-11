// Play against a coach: each coach is a computer opponent with their own strength, style and things to say.
import { COACHES } from './coach-lines.js';
// level = computer level id (1 to 6), elo = rough strength shown to the player
const SET = {
  maple: { level: 2, elo: 900, style: 'Gentle and encouraging. A good first opponent.',
    start: 'Hello! Let us have a lovely game. Do your best!', check: 'Ooh, a check! Clever you!', youCapture: 'You took my piece! Well spotted!', theyCapture: 'Sorry, I could not resist that one.', theyCheck: 'Check! Sorry about that.', idle: 'Take your time. There is no rush.', win: 'I won this time, but you played so well! Shall we go again?', lose: 'You did it! I am so proud of you!', draw: 'A draw is a fine result. Well played!' },
  ember: { level: 3, elo: 1300, style: 'Fast, fun and a little cheeky. Loves a swap.',
    start: 'Let us GO! Show me what you have got!', check: 'Whoa, check! Spicy!', youCapture: 'Hey, that was my piece! Rude. Nice, but rude.', theyCapture: 'Mine now! Thank you very much!', theyCheck: 'Check! Feel the heat!', idle: 'Come on, make it exciting!', win: 'Ha! I win! Great game though, run it back?', lose: 'You got me! Rematch right now!', draw: 'A draw?! Boring. Again!' },
  granite: { level: 4, elo: 1650, style: 'Blunt and solid. Does not give things away.',
    start: 'Sit down. Play properly.', check: 'Check. Noted.', youCapture: 'You took a piece. I will remember that.', theyCapture: 'That piece was loose.', theyCheck: 'Check. Deal with it.', idle: 'Think before you move.', win: 'I win. Review your mistakes.', lose: 'Good. You earned that one.', draw: 'Even. I will do better next time.' },
  nova: { level: 5, elo: 1950, style: 'Calm and precise. Punishes every inaccuracy.',
    start: 'Good luck. I will be calculating carefully.', check: 'Interesting. A check. I had expected it.', youCapture: 'An exchange. Let me recalculate.', theyCapture: 'That was the logical capture.', theyCheck: 'Check. The position demands a response.', idle: 'The position is balanced for now.', win: 'The outcome was predictable. Study the middlegame.', lose: 'Remarkable. My evaluation was wrong.', draw: 'A draw. The evaluation was equal.' },
  sage: { level: 6, elo: 2200, style: 'Patient and deep. The strongest coach on the team.',
    start: 'Breathe. Chess is a long conversation.', check: 'A check. What does it really threaten?', youCapture: 'You have taken material. What did it cost you?', theyCapture: 'A capture. See what it opens up.', theyCheck: 'Check. Where is your king safest?', idle: 'What is your opponent planning?', win: 'I won this game. What did you learn from it?', lose: 'You played with wisdom today.', draw: 'Balance. Neither side yielded.' },
};
export const COACH_OPPS = COACHES.map((c) => ({ id: c.id, icon: c.icon, name: c.name, ...SET[c.id] })).sort((a, b) => a.level - b.level);
export const oppOf = (id) => COACH_OPPS.find((c) => c.id === id) || null;
export const oppLine = (opp, kind) => opp[kind] || '';
