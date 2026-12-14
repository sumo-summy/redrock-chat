const ignored = new Set(["什么","怎么","如何","哪些","需要","可以","是否","请问","多少","时候","为什么","我们","在哪","哪里"]);
function terms(input: string) {
  const words = input.normalize("NFKC").toLowerCase().match(/[\p{Script=Han}]+|[a-z0-9_]+/gu) ?? [];
  const set = new Set<string>();
  for (const word of words) {
    if (/^[a-z0-9_]/.test(word)) set.add(word);
    else for (let i = 1; i < word.length; i++) {
      const pair = word.slice(i-1,i+1);
      if (!ignored.has(pair)) set.add(pair);
    }
  }
  return set;
}

export type Passage = { id: string; title: string; text: string };
export function passages(id: string, title: string, body: string) {
  const chunks: Passage[] = [];
  const text = body.trim();
  for (let i = 0; i < text.length; i += 360) {
    chunks.push({ id, title, text: text.slice(i, i+420) });
    if (i+420 >= text.length) break;
  }
  return chunks;
}

// Weight rare query terms more heavily. Avoid filling the prompt with one document.
export function retrieve(question: string, chunks: Passage[]) {
  const query = [...terms(question)];
  const df = new Map<string, number>();
  const scored = chunks.map(chunk => {
    const title = terms(chunk.title);
    const body = terms(chunk.text);
    const hits = query.filter(t => title.has(t) || body.has(t));
    for (const t of hits) df.set(t, (df.get(t) ?? 0)+1);
    return { chunk, hits, title, body };
  });
  const ranked = scored.filter(row => row.hits.length && row.hits.length >= Math.min(2, Math.ceil(query.length/5)))
    .map(({chunk, hits, title, body}) => ({
      chunk, score: hits.reduce((sum,t) => sum + Math.log(1 + chunks.length / df.get(t)!) *
        (Number(body.has(t)) + 1.4 * Number(title.has(t))), 0),
    })).sort((a,b) => b.score-a.score);
  const result: Passage[] = [];
  for (const {chunk} of ranked) {
    if (result.filter(r => r.id === chunk.id).length < 2) result.push(chunk);
    if (result.length === 3) break;
  }
  return result;
}
