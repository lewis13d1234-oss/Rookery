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
  { id: 'swarm', icon: '\ud83c\udf0a', name: 'Horde Hunter', tone: 'pink', desc: 'Faced down a wave of 36 pawns in Horde chess.' },
  { id: 'guide', icon: '\ud83d\udcd6', name: 'Rules Reader', tone: 'teal', desc: 'Read the game modes guide before trying something new.' },
  { id: 'allrounder', icon: '\ud83c\udf08', name: 'All-Rounder', tone: 'blue', desc: 'Played three or more different game modes.' },
  { id: 'explorer', icon: '\ud83e\udded', name: 'Mode Explorer', tone: 'green', desc: 'Tried the game mode of the day.' },
  { id: 'trailblazer', icon: '\ud83d\udd25', name: 'Trailblazer', tone: 'orange', desc: 'Jumped straight into a new game mode from the guide.' },
  { id: 'variantnerd', icon: '\ud83d\udd2c', name: 'Variant Analyst', tone: 'purple', desc: 'Reviewed a Crazyhouse, Racing Kings or Horde game with the engine.' },
  { id: 'eagleeye', icon: '\ud83e\udd85', name: 'Eagle Eye', tone: 'gold', desc: 'Spotted a design problem and helped get it fixed.' },
  { id: 'tastemaker', icon: '\ud83d\udc8e', name: 'Tastemaker', tone: 'purple', desc: 'Shared design ideas that shaped how Rookery looks.' },
  { id: 'brandeye', icon: '\ud83d\udd8c', name: 'Brand Eye', tone: 'orange', desc: 'Noticed the new Rookery logo and gave design feedback.' },
  { id: 'tidy', icon: '\ud83e\uddf9', name: 'Tidy Eyes', tone: 'teal', desc: 'Helped smooth out the small details in Rookery\'s layout.' },
  { id: 'endgamer', icon: '\u265f', name: 'Endgame Grinder', tone: 'green', desc: 'Practises technique in the endgame gym.' },
  { id: 'catperson', icon: '\ud83d\udc31', name: 'Cat Person', tone: 'orange', desc: 'Plays with the cat pieces and listens to every meow.' },
  { id: 'blindfolder', icon: '\ud83d\udd76', name: 'Blindfold Boss', tone: 'purple', desc: 'Trains visualisation with blindfold mode.' },
  { id: 'confettikid', icon: '\ud83c\udf89', name: 'Confetti Kid', tone: 'orange', desc: 'Celebrates every win with a shower of confetti.' },
  { id: 'snapshot', icon: '\ud83d\udcf8', name: 'Snapshot Artist', tone: 'teal', desc: 'Saves boards as images to share with friends.' },
  { id: 'cornerking', icon: '\ud83d\udc51', name: 'Corner Crusher', tone: 'green', desc: 'Knows how to trap a king in the corner.' },
  { id: 'bookworm', icon: '\ud83d\udcda', name: 'Bookworm', tone: 'teal', desc: 'Memorises opening lines in the opening trainer.' },
  { id: 'theorist', icon: '\ud83e\uddea', name: 'Theory Nerd', tone: 'purple', desc: 'Knows the book moves ten moves deep.' },
  { id: 'gymregular', icon: '\ud83c\udfcb', name: 'Gym Regular', tone: 'green', desc: 'Shows up for endgame practice again and again.' },
  { id: 'visionary', icon: '\ud83d\udc41', name: 'Board Visionary', tone: 'blue', desc: 'Knows every square without looking at the labels.' },
  { id: 'quickfinger', icon: '\u26a1', name: 'Quick Fingers', tone: 'gold', desc: 'Finds squares at lightning speed in the vision trainer.' },
  { id: 'sentinel', icon: '\ud83d\udd2d', name: 'Site Sentinel', tone: 'orange', desc: 'Spotted something wrong early and flagged it so it could be fixed.' },
  { id: 'piecesmith', icon: '\ud83d\udd28', name: 'Piece Smith', tone: 'orange', desc: 'Designed their own chess piece in the mod workshop.' },
  { id: 'modmaster', icon: '\ud83e\uddd9', name: 'Mod Master', tone: 'purple', desc: 'Invents pieces so strange the computer needs a minute.' },
  { id: 'ruleseer', icon: '\ud83d\udcdc', name: 'Rule Weaver', tone: 'teal', desc: 'Writes clever move rules and shares them with others.' },
  { id: 'devotee', icon: '\ud83d\udcc5', name: 'Daily Devotee', tone: 'green', desc: 'Solved all seven daily puzzles in one week. Earned automatically.' },
  { id: 'correspondent', icon: '\u2709\ufe0f', name: 'Correspondent', tone: 'blue', desc: 'Played a Daily game of ten moves or more through to the end. Earned automatically.' },
  { id: 'weekchamp', icon: '\ud83c\udfc6', name: 'Weekly Champion', tone: 'gold', desc: 'Topped the weekly daily-puzzle table.' },
  { id: 'catwhisper', icon: '\ud83d\udc08', name: 'Cat Whisperer', tone: 'orange', desc: 'Can tell a queen\'s meow from a pawn\'s.' },
  { id: 'friend', icon: '⭐', name: 'Friend of Rookery', tone: 'blue', desc: 'A big thank-you for supporting Rookery.' },
];
export const BADGE_IDS = new Set(BADGES.map((b) => b.id));
export const badgeInfo = (id) => BADGES.find((b) => b.id === id) || null;
/** Puts badge ids in catalogue order and drops unknown ones. */
export const sortBadges = (ids) => BADGES.filter((b) => (ids || []).includes(b.id)).map((b) => b.id);

/** Categories for browsing and for the owner badge picker. Every badge sits in exactly one group (checked by the tests);
 *  a new badge that is not listed here still shows up, under "More". */
export const BADGE_GROUPS = [
  { id: 'founders', name: 'Founders and supporters', icon: '\ud83c\udfdb', desc: 'People who were here first or backed Rookery.', ids: ['founder', 'friend'] },
  { id: 'testing', name: 'Testing', icon: '\ud83e\uddea', desc: 'Helping try out new builds.', ids: ['tester', 'beta', 'playtester'] },
  { id: 'bugs', name: 'Bugs and security', icon: '\ud83d\udc1b', desc: 'Finding and fixing problems.', ids: ['bughunter', 'bugfixer', 'squasher', 'security', 'sentinel'] },
  { id: 'community', name: 'Community', icon: '\ud83e\udd1d', desc: 'Looking after other players and clubs.', ids: ['helper', 'mentor', 'welcomer', 'goodsport', 'teamplayer', 'captain', 'organiser', 'translator'] },
  { id: 'creative', name: 'Creative', icon: '\ud83c\udfa8', desc: 'Ideas, art, words and design.', ids: ['ideas', 'designer', 'writer', 'creator', 'streamer', 'stylist', 'tastemaker', 'brandeye', 'tidy', 'snapshot', 'piecesmith', 'modmaster', 'ruleseer'] },
  { id: 'skill', name: 'Skill and play', icon: '\u265a', desc: 'Strong, steady or stylish chess.', ids: ['champion', 'puzzler', 'analyst', 'veteran', 'streak', 'gambit', 'sparring', 'eagleeye', 'cornerking'] },
  { id: 'modes', name: 'Game modes', icon: '\ud83c\udfb2', desc: 'Trying every way to play.', ids: ['variants', 'chess960', 'dropper', 'racer', 'swarm', 'guide', 'allrounder', 'explorer', 'trailblazer', 'variantnerd'] },
  { id: 'learning', name: 'Learning', icon: '\ud83d\udcda', desc: 'Practice, openings and endgames.', ids: ['correspondent', 'devotee', 'weekchamp', 'bookworm', 'theorist', 'endgamer', 'gymregular', 'visionary', 'quickfinger'] },
  { id: 'fun', name: 'Just for fun', icon: '\ud83c\udf89', desc: 'Memes, cats and good vibes.', ids: ['meme', 'catperson', 'catwhisper', 'confettikid', 'nightowl', 'blindfolder'] },
];
/** Groups with their badge objects, in order. Badges missing from every group land in a final "More" group. */
export function groupedBadges() {
  const used = new Set(BADGE_GROUPS.flatMap((g) => g.ids)); const out = BADGE_GROUPS.map((g) => ({ ...g, badges: g.ids.map(badgeInfo).filter(Boolean) }));
  const rest = BADGES.filter((b) => !used.has(b.id)); if (rest.length) out.push({ id: 'more', name: 'More', icon: '\u2728', desc: 'Everything else.', ids: rest.map((b) => b.id), badges: rest });
  return out.filter((g) => g.badges.length);
}
