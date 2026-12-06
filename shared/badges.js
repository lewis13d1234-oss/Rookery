// Community badges: given by the owner or an admin as a thank-you. They are NOT staff roles and carry no powers.
// Add new badges here with each release (see the project notes). tone picks the colour: green (testing), orange (bugs), blue (community), purple (creative), gold (play), pink (fun)
export const BADGES = [
  { id: 'founder', icon: '🏛', name: 'Founding Member', tone: 'gold', desc: 'Was here at the very beginning.' },
  { id: 'tester', icon: '🧪', name: 'Tester', tone: 'green', desc: 'Helps test new features before everyone else.' },
  { id: 'beta', icon: '🚀', name: 'Beta Tester', tone: 'green', desc: 'Tried early builds and gave feedback.' },
  { id: 'playtester', icon: '🎮', name: 'Playtester', tone: 'green', desc: 'Played a lot of games to shake out the rough edges.' },
  { id: 'bugfixer', icon: '🔧', name: 'Bug Fixer', tone: 'orange', desc: 'Helped fix a bug on Rookery.' },
  { id: 'bughunter', icon: '🐛', name: 'Bug Hunter', tone: 'orange', desc: 'Found and reported a real bug.' },
  { id: 'squasher', icon: '💥', name: 'Bug Squasher', tone: 'orange', desc: 'Reported lots of bugs that got fixed.' },
  { id: 'security', icon: '🛡', name: 'Security Friend', tone: 'orange', desc: 'Reported a security problem responsibly.' },
  { id: 'helper', icon: '🤝', name: 'Helper', tone: 'blue', desc: 'Goes out of their way to help other players.' },
  { id: 'mentor', icon: '🎓', name: 'Mentor', tone: 'blue', desc: 'Teaches newer players how to improve.' },
  { id: 'goodsport', icon: '💚', name: 'Good Sport', tone: 'blue', desc: 'Always kind, win or lose.' },
  { id: 'welcomer', icon: '👋', name: 'Welcomer', tone: 'blue', desc: 'Makes new players feel at home.' },
  { id: 'translator', icon: '🌐', name: 'Translator', tone: 'blue', desc: 'Helped translate Rookery.' },
  { id: 'ideas', icon: '💡', name: 'Idea Spark', tone: 'purple', desc: 'Suggested a feature that was added.' },
  { id: 'designer', icon: '🎨', name: 'Designer', tone: 'purple', desc: 'Made art, themes or designs for Rookery.' },
  { id: 'writer', icon: '✍', name: 'Writer', tone: 'purple', desc: 'Wrote lessons, guides or articles.' },
  { id: 'creator', icon: '🎥', name: 'Content Creator', tone: 'purple', desc: 'Makes videos or posts about Rookery.' },
  { id: 'streamer', icon: '📡', name: 'Streamer', tone: 'purple', desc: 'Streams games on Rookery.' },
  { id: 'organiser', icon: '🎪', name: 'Event Host', tone: 'blue', desc: 'Runs tournaments and community events.' },
  { id: 'captain', icon: '⚓', name: 'Club Captain', tone: 'blue', desc: 'Leads an active club.' },
  { id: 'champion', icon: '🏆', name: 'Champion', tone: 'gold', desc: 'Won a Rookery community tournament.' },
  { id: 'puzzler', icon: '🧩', name: 'Puzzle Master', tone: 'gold', desc: 'Solves puzzles like nobody else.' },
  { id: 'analyst', icon: '🔍', name: 'Analyst', tone: 'gold', desc: 'Shares great game analysis.' },
  { id: 'veteran', icon: '🎖', name: 'Veteran', tone: 'gold', desc: 'Has been around for a long time.' },
  { id: 'nightowl', icon: '🦉', name: 'Night Owl', tone: 'pink', desc: 'Plays at all hours.' },
  { id: 'streak', icon: '🔥', name: 'On Fire', tone: 'pink', desc: 'Famous for long winning streaks.' },
  { id: 'gambit', icon: '♞', name: 'Gambit Lord', tone: 'pink', desc: 'Sacrifices material for the attack.' },
  { id: 'meme', icon: '😂', name: 'Meme Lord', tone: 'pink', desc: 'Keeps the community laughing.' },
  { id: 'teamplayer', icon: '\ud83e\udd1d', name: 'Team Player', tone: 'blue', desc: 'Loves 2v2 team chess and plays well with teammates.' },
  { id: 'variants', icon: '\ud83e\udded', name: 'Variant Explorer', tone: 'purple', desc: 'Tries every game mode: Chess960, King of the Hill, Three-check and more.' },
  { id: 'chess960', icon: '\ud83c\udfb2', name: 'Chess960 Fan', tone: 'pink', desc: 'Loves shuffled starting positions.' },
  { id: 'dropper', icon: '\ud83e\ude82', name: 'Crazyhouse Fan', tone: 'pink', desc: 'Loves dropping captured pieces back onto the board.' },
  { id: 'racer', icon: '\ud83c\udfc1', name: 'Racing Kings Fan', tone: 'pink', desc: 'Races kings across the board without ever giving check.' },
  { id: 'stylist', icon: '\ud83c\udfa8', name: 'Style Scout', tone: 'purple', desc: 'Spotted something that could look nicer and helped polish it.' },
  { id: 'sparring', icon: '\ud83e\udd1d', name: 'Sparring Partner', tone: 'gold', desc: 'Took on the computer in Crazyhouse or Racing Kings.' },
  { id: 'friend', icon: '⭐', name: 'Friend of Rookery', tone: 'blue', desc: 'A big thank-you for supporting Rookery.' },
];
export const BADGE_IDS = new Set(BADGES.map((b) => b.id));
export const badgeInfo = (id) => BADGES.find((b) => b.id === id) || null;
/** Puts badge ids in catalogue order and drops unknown ones. */
export const sortBadges = (ids) => BADGES.filter((b) => (ids || []).includes(b.id)).map((b) => b.id);
