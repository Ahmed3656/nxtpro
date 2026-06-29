export interface ParsedPostContent {
  title: string;
  body: string;
}

export function parsePostContent(caption?: string | null): ParsedPostContent {
  const raw = (caption ?? '').trim();
  if (!raw) {
    return { title: '', body: '' };
  }

  const blankLineMatch = raw.match(/\n\s*\n/);
  if (blankLineMatch && blankLineMatch.index !== undefined) {
    const splitIndex = blankLineMatch.index;
    const title = raw.slice(0, splitIndex).trim();
    const body = raw.slice(splitIndex).replace(/^\s+/, '').trim();
    return { title, body };
  }

  const firstNewline = raw.indexOf('\n');
  if (firstNewline >= 0) {
    const title = raw.slice(0, firstNewline).trim();
    const body = raw.slice(firstNewline + 1).trim();
    return { title, body };
  }

  return { title: raw, body: '' };
}

export function composePostContent(title?: string, body?: string): string | undefined {
  const safeTitle = (title ?? '').trim();
  const safeBody = (body ?? '').trim();

  if (!safeTitle && !safeBody) {
    return undefined;
  }

  if (safeTitle && safeBody) {
    return `${safeTitle}\n\n${safeBody}`;
  }

  return safeTitle || safeBody;
}
