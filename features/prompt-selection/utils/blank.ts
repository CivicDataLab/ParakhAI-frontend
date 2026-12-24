// Characters that show nothing and that trim() leaves in place
const INVISIBLE = /[\u200b\u200c\u200d\u2060\ufeff]/g;

/** True when the text would show as nothing. */
export const isBlank = (text?: string | null) => !text?.replace(INVISIBLE, '').trim();
