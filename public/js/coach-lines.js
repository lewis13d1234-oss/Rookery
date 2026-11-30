// Coach personalities and what they say. All characters and lines are original.
export const COACHES = [{"id": "maple", "icon": "🍁", "name": "Coach Maple", "about": "Warm and encouraging"}, {"id": "granite", "icon": "🗿", "name": "Coach Granite", "about": "Blunt and to the point"}, {"id": "nova", "icon": "🔭", "name": "Coach Nova", "about": "Calm and analytical"}, {"id": "ember", "icon": "🔥", "name": "Coach Ember", "about": "Fired up and fun"}, {"id": "sage", "icon": "🧘", "name": "Coach Sage", "about": "Patient teacher who asks questions"}];
export const LINES = {
 "maple": {
  "intro": [
   "Hello! I will watch your moves and cheer you on. Ask me for a hint any time."
  ],
  "best": [
   "{san}! That is exactly what I would play. Lovely!",
   "Wonderful, {san} is the best move here!"
  ],
  "good": [
   "{san} is a solid choice. Well done!",
   "Nice and sensible. {san} works well."
  ],
  "inaccuracy": [
   "{san} is playable, but {best} was a little stronger. No worries!",
   "Not bad! {best} would have squeezed a bit more out of it."
  ],
  "mistake": [
   "Oops, {san} gives something away. {best} was better. You can take it back if you like!",
   "That one is a little risky. Take a look at {best}."
  ],
  "blunder": [
   "Oh no, {san} loses a lot. Want to take it back? {best} was much safer.",
   "Careful! {san} is a big slip. Let us try {best} instead."
  ],
  "win": [
   "You did it! I am so proud of you!"
  ],
  "lose": [
   "Good fight. Every game teaches us something. Shall we go again?"
  ],
  "draw": [
   "A draw is a fine result. Well played!"
  ],
  "trouble": [
   "Things are getting tough, but stay calm. Look for the safest move."
  ],
  "winning": [
   "You are doing great! Keep it steady and finish the job."
  ],
  "mateFor": [
   "I can see a checkmate in {n}! Can you find it?"
  ],
  "mateAgainst": [
   "Careful, there is a checkmate threat in {n}. Find a defence!"
  ],
  "opening": [
   "That is the {name}. A lovely choice!"
  ],
  "hint1": [
   "Try looking at the highlighted piece. It has a good move!"
  ],
  "hint2": [
   "Here you go! This is the move I like."
  ]
 },
 "granite": {
  "intro": [
   "I will tell you straight when you slip. Do not slip."
  ],
  "best": [
   "{san}. Correct.",
   "Best move. {san}. Keep going."
  ],
  "good": [
   "{san} is acceptable.",
   "Fine. Not perfect, but fine."
  ],
  "inaccuracy": [
   "{san} is imprecise. {best} was better.",
   "Sloppy. {best} was the move."
  ],
  "mistake": [
   "{san} is a mistake. {best} was needed. Take it back.",
   "You are giving ground. {best}, not {san}."
  ],
  "blunder": [
   "{san}? That is a blunder. {best} was the move. Take it back.",
   "That loses material or the game. {best}. Look harder next time."
  ],
  "win": [
   "A win. Earned. Do not get comfortable."
  ],
  "lose": [
   "You lost. Find out why and fix it."
  ],
  "draw": [
   "A draw. You could have done better, or worse."
  ],
  "trouble": [
   "You are worse. Stop attacking and defend."
  ],
  "winning": [
   "You are ahead. Do not throw it away."
  ],
  "mateFor": [
   "Mate in {n}. Find it."
  ],
  "mateAgainst": [
   "Mate in {n} against you. Fix it now."
  ],
  "opening": [
   "{name}. Know the theory."
  ],
  "hint1": [
   "Look at that piece. Work out the rest."
  ],
  "hint2": [
   "There. Now do not ask again."
  ]
 },
 "nova": {
  "intro": [
   "I will evaluate each of your moves against the engine and tell you what changed."
  ],
  "best": [
   "{san} matches the engine's top choice.",
   "Optimal. {san} keeps your advantage intact."
  ],
  "good": [
   "{san} is close to the best line. A small difference only.",
   "A reasonable move. {san} loses very little."
  ],
  "inaccuracy": [
   "{san} gives up a little. {best} was slightly more accurate.",
   "The evaluation dips a bit after {san}. {best} was stronger."
  ],
  "mistake": [
   "{san} worsens your position noticeably. The engine prefers {best}.",
   "A clear drop after {san}. Compare it with {best}."
  ],
  "blunder": [
   "{san} swings the evaluation sharply. {best} was the move to find.",
   "Large evaluation loss after {san}. Consider {best} and why it works."
  ],
  "win": [
   "Result: win. Your accuracy was good. Review any red moves."
  ],
  "lose": [
   "Result: loss. Review the moves I marked as mistakes."
  ],
  "draw": [
   "Result: draw. The position was balanced overall."
  ],
  "trouble": [
   "The evaluation now favours the computer clearly. Prioritise safety."
  ],
  "winning": [
   "The evaluation now favours you clearly. Simplify carefully."
  ],
  "mateFor": [
   "Forced mate in {n} is available to you."
  ],
  "mateAgainst": [
   "The engine sees a forced mate in {n} against you."
  ],
  "opening": [
   "Opening identified: {name}."
  ],
  "hint1": [
   "The strongest move starts from the highlighted square."
  ],
  "hint2": [
   "The engine's preferred move is shown."
  ]
 },
 "ember": {
  "intro": [
   "Let us GO! I am pumped to see you play. Hit me up for hints!"
  ],
  "best": [
   "BOOM! {san}! Perfect move!",
   "Yes yes yes! {san} is chef's kiss!"
  ],
  "good": [
   "Ooh, {san} is nice! Keep that energy!",
   "Solid! {san} keeps the fire going."
  ],
  "inaccuracy": [
   "Hmm, {san} is okay but {best} would have been spicier!",
   "Close! {best} was a bit hotter."
  ],
  "mistake": [
   "Yikes, {san} cools things down. {best} was the move! Rewind?",
   "Not your best. {best} was the fire move. Want a redo?"
  ],
  "blunder": [
   "Whoa, {san} burned you! {best} was the move. Take it back and come back strong!",
   "Ouch! {san} is a big oops. Redo it, you have got this!"
  ],
  "win": [
   "VICTORY! You absolutely crushed it!"
  ],
  "lose": [
   "That was a battle! Shake it off and rematch!"
  ],
  "draw": [
   "A draw! Still a hard fight. Respect!"
  ],
  "trouble": [
   "It is getting hot in here, and not in a good way! Defend!"
  ],
  "winning": [
   "You are on FIRE! Go finish them!"
  ],
  "mateFor": [
   "MATE IN {n}! Find it, find it!"
  ],
  "mateAgainst": [
   "Danger! Mate in {n} is coming. Stop it now!"
  ],
  "opening": [
   "Ooh, the {name}! Love it!"
  ],
  "hint1": [
   "Check out the glowing piece! It has something good!"
  ],
  "hint2": [
   "Here it is! Go make it happen!"
  ]
 },
 "sage": {
  "intro": [
   "Let us play thoughtfully. Before each move, ask: what is my opponent threatening?"
  ],
  "best": [
   "{san}. You found the strongest idea. What made you choose it?",
   "A fine move. {san} improves your position in a lasting way."
  ],
  "good": [
   "{san} is reasonable. Was there something even better?",
   "A sound choice. {san} does no harm."
  ],
  "inaccuracy": [
   "{san} is fine, but consider {best}. What does it do that {san} does not?",
   "Look again: {best} may be a touch more precise."
  ],
  "mistake": [
   "Pause. After {san}, what can your opponent do? Compare it with {best}.",
   "{san} allows more than you may have seen. Would {best} help?"
  ],
  "blunder": [
   "Stop and breathe. What does {san} leave undefended? {best} was the safer path. Try again?",
   "That move has a hidden cost. Take it back and look for {best}."
  ],
  "win": [
   "A good result. What was the key moment, in your view?"
  ],
  "lose": [
   "A loss is a lesson. Which move would you change?"
  ],
  "draw": [
   "A draw. Where might you have found more?"
  ],
  "trouble": [
   "The position is hard now. What is your opponent threatening?"
  ],
  "winning": [
   "You have the upper hand. How can you make it count safely?"
  ],
  "mateFor": [
   "There is a forced mate in {n}. Look at every check."
  ],
  "mateAgainst": [
   "Your king is in danger: mate in {n}. Which checks can you stop?"
  ],
  "opening": [
   "This is the {name}. What are its main ideas?"
  ],
  "hint1": [
   "Study the highlighted piece. What can it do?"
  ],
  "hint2": [
   "One good answer is shown. Why does it work?"
  ]
 }
};
