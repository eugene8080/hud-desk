// Types for reader-structure-core.mjs (Markdown heading contents; shared by the bridge and the app).
export const MAX_CONTENTS: number;
export const MAX_LINKS: number;
export function markdownStructure(text: string): {
  pages: number[];
  contents: { title: string; level: number; offset: number }[];
  links: { title?: string; offset: number; target: number }[];
};
