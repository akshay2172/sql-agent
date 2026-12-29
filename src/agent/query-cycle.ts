// Shared by the original DataQuestionAgent and the authenticated web API.
// All state belongs to one question. The caller supplies the source and model.
interface Step {
  query: string;
  attempts: number;
  assumptions?: string;
}

export function parseAnswer(text: string) {
  const match = /^\s*Assumptions:\s*([\s\S]*?)^\s*Query:\s*/im.exec(text);
  const body = match ? text.slice(match.index + match[0].length) : text;
  const code = /^\s*```(?:\w+)?\s+([\s\S]*?)```\s*$/i.exec(body);
  const query = (code?.[1] ?? body).replace(/^\s*Query:\s*/i, '').trim();
  return { query, assumptions: match?.[1].trim().slice(0, 1000) };
}

export async function runQuestion<T>(
  generate: (previous?: Step) => Promise<string>,
  execute: (query: string) => Promise<T>,
  edited?: string
): Promise<Step & { result: T }> {
  let previous: Step | undefined;
  for (let attempts = 1; attempts <= 3; attempts++) {
    const draft = edited === undefined
      ? parseAnswer(await generate(previous))
      : { query: edited, assumptions: undefined };
    if (/^UNKNOWN\b/i.test(draft.query)) throw Error('Unknown question');
    try {
      if (!/^(SELECT|WITH)\b/i.test(draft.query.trim())) throw Error('Expected a query');
      const result = await execute(draft.query);
      return { ...draft, attempts, result };
    } catch (err) {
      if (edited !== undefined || attempts === 3) throw err;
      previous = { ...draft, attempts };
    }
  }
  throw Error('Could not answer');
}
