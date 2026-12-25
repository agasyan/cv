/** Preview pages and PDFs of every version: in `npm run dev`, and in the throwaway build that `npm run verify` checks. */
export const WITH_PREVIEWS = import.meta.env.DEV || process.env.RESUME_PREVIEWS === '1';
