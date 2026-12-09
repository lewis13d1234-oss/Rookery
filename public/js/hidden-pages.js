// Pages that are switched off for everyone. The code stays in the repository: remove a name from this list to bring its page back.
// Hidden pages answer "This square is empty" (the normal not-found page) and every link to them disappears.
export const HIDDEN_PAGES = ['variants', 'endgames', 'train', 'vision', 'badges'];
export const shown = (name) => !HIDDEN_PAGES.includes(name);
