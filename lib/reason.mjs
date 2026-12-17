// The retrieval pipeline is shared between the Worker, the browser and Node.
export const clean = (s) =>
  String(s ?? '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<\/?[^>]+>/g, ' ')
    .replace(/&(?:quot|#34);/g, '"')
    .replace(/&(?:apos|#39|#x27);/gi, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d{1,6});/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();
export function link(s) {
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' || u.username || u.password || u.href.length > 3000) return '';
    return u.href;
  } catch {
    return '';
  }
}
const skip = new Set(
  'a an about after all also am and any are as at be been before between both by can could current did do does each explain find first for from give get had has have he help her here how i if in into is it its latest like make me more most much my new of on or our please recent research show so some tell than that the their them then these they this to today us use was we were what when where which who why will with would you your simple terms papers paper using example examples describe summarize list compare difference vs versus main best related studies study sources just only now'.split(
    ' ',
  ),
);
export function words(s, limit = 32) {
  return [
    ...new Set(
      (s.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}#+-]*/gu) || [])
        .filter((x) => !skip.has(x))
        .map((w) => (w.length > 4 ? w.replace(/ies$/, 'y').replace(/(?<![sui])s$/, '') : w)),
    ),
  ].slice(0, limit);
}
export function plan(question, previous = '', scope = 'web') {
  const q = question
    .trim()
    .replace(/[?!.,]+$/, '')
    .replace(/\s+/g, ' ');
  const compare =
    q.match(
      /^(?:(?:what(?:'s| is) (?:the )?)?(?:differences? between|compare|contrast)\s+)?(.{2,80}?)\s+(?:vs\.?|versus|compared (?:with|to))\s+(.{2,80})$/i,
    ) ||
    q.match(
      /^(?:(?:what(?:'s| is| are) (?:the )?)?(?:differences? between|compare|contrast|distinguish between))\s+(.{2,80}?)\s+(?:and|with|to)\s+(.{2,80})$/i,
    );
  const news =
    scope === 'news' ||
    (scope === 'web' &&
      /\b(latest|yesterday|today|breaking|this week|recent news|updates? on|current events?)\b/i.test(
        q,
      ));
  const follow =
    !!previous &&
    (/\b(it|its|they|them|these|this|those|that|their|he|she|his|her|former|latter|above)\b/i.test(
      q,
    ) ||
      /^(and |what about|why\b|more\b|examples?\b|go deeper|continue|explain further|summari[zs]e|give me (?:an )?example|in simple|elaborate)/i.test(
        q,
      ));
  const direct =
    q
      .replace(
        /^(please |could you |can you |help me |i want to know |tell me (?:more )?about |explain |describe |search (?:the web )?for |show me |find (?:me )?|give me |what(?:'s| is| are| was| were) |who (?:is|are|was) |how (?:does|do|did|can|is) |why (?:is|does|do) |(?:a |an |the )|(?:latest |recent |new )?(?:news|papers|studies|research|articles|updates) (?:about |on |in |for ))+/i,
        '',
      )
      .replace(
        /\s+(?:in simple terms|in detail|in brief|with examples?|for beginners|step by step|work|works)$/i,
        '',
      )
      .trim() || q;
  const topic = (follow ? previous : direct).slice(0, 135);
  const focus = follow
    ? [previous, ...words(q).filter((w) => !words(previous).includes(w))].join(' ')
    : topic;
  const terms = [
    ...(compare ? [compare[1], compare[2]] : [focus]),
    ...(follow && focus !== topic ? [topic] : []),
  ]
    .map((x) => x.trim().slice(0, 140))
    .filter(Boolean);
  return { topic, terms, news, follow, compare: !!compare, scope };
}
export function segments(text) {
  return String(text)
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.?!。])\s+(?=[\p{Lu}\d“"‘(])/u)
    .filter(Boolean);
}
function grams(s) {
  return new Set(words(s, 450));
}
function similarity(a, b) {
  if (!a.size || !b.size) return 0;
  let hits = 0;
  for (const w of a) if (b.has(w)) hits++;
  return hits / Math.sqrt(a.size * b.size);
}
export function rank(query, docs, n = 8) {
  const terms = words(query),
    freq = new Map(),
    used = new Set();
  const pool = docs
    .filter((d) => d?.title && (d.kind === 'file' || link(d.url)) && d.text && d.text.length > 12)
    .map((d) => {
      const title = grams(d.title),
        bag = grams(d.title + ' ' + d.text.slice(0, 1600));
      for (const x of bag) freq.set(x, (freq.get(x) || 0) + 1);
      return { ...d, bag, titleTerms: title };
    });
  const picks = [];
  for (const d of pool) {
    let hits = 0,
      relevance = 0;
    for (const w of terms) {
      if (!d.bag.has(w) && !d.titleTerms.has(w)) continue;
      hits++;
      relevance +=
        (1 + Math.log((1 + pool.length) / (1 + freq.get(w)))) * (d.titleTerms.has(w) ? 2.4 : 1);
    }
    if (terms.length && !hits && !d.direct) continue;
    const src = String(d.url || '').split('/')[2] || d.title;
    const boost =
      /\.(?:gov|edu)(?:\.\w+)?$|\.gov\.in$|\.ac\.in$|who\.int$|mozilla\.org$|w3\.org$|\.ac\.uk$|\.nasa\.gov$|docs\.python\.org$/.test(
        src,
      )
        ? 2
        : d.kind === 'paper'
          ? 1
          : 0;
    d.score =
      relevance +
      boost +
      (d.kind === 'reference' ? 1.6 : 0) +
      (d.kind === 'web' && d.title.toLowerCase().startsWith('what') ? 1 : 0) +
      (hits / Math.max(terms.length, 1)) * 3 +
      (d.direct ? 2 : 0) +
      (d.text.length > 160 ? 0.5 : 0);
    d.host = src;
  }
  const eligible = pool.filter((d) => d.score);
  while (picks.length < n && eligible.length) {
    let best,
      score = -Infinity;
    for (const d of eligible) {
      let adj = d.score - 2 * picks.filter((p) => p.host === d.host && d.kind !== 'file').length;
      for (const p of picks) adj -= 2 * similarity(p.titleTerms, d.titleTerms);
      if (adj > score) {
        best = d;
        score = adj;
      }
    }
    eligible.splice(eligible.indexOf(best), 1);
    const key = (best.url || best.title + '#' + best.page + '#' + best.offset).split('?utm_')[0];
    if (used.has(key) || picks.some((p) => p.text.slice(0, 110) === best.text.slice(0, 110)))
      continue;
    used.add(key);
    picks.push(best);
  }
  return picks.map(({ score, bag, titleTerms, host, ...d }) => ({
    ...d,
    text: d.text.slice(0, 2900),
  }));
}
export function fileMatches(files, q) {
  const docs = [];
  for (const f of files)
    for (const [i, page] of f.pages.entries()) {
      for (let start = 0; start < page.length; start += 1180) {
        const part = page.slice(start, start + 1400);
        if (part.trim().length > 12)
          docs.push({
            kind: 'file',
            title: f.name,
            page: i + 1,
            offset: start,
            text: part,
            provider: 'Attachment',
          });
      }
    }
  if (!words(q).length || /summari[zs]e|overview|main ideas|key (?:points|takeaways)/i.test(q)) {
    return docs.length <= 8
      ? docs
      : Array.from({ length: 8 }, (_, i) => docs[Math.round((i * (docs.length - 1)) / 7)]);
  }
  return rank(q, docs, 8);
}
// Re-rank using actual passages after page reading. A word in the title alone
// is weaker evidence than a sentence that also covers the follow-up question.
export function prioritize(query, docs, focus = '') {
  const topic = words(query),
    specific = words(focus);
  const score = (d) => {
    const sections = segments(d.text);
    const quality = d.read ? 2 : d.kind === 'reference' ? 1.75 : d.kind === 'paper' ? -2 : 0;
    const match = sections.map((s) => {
      const bag = grams(s);
      const full = topic.filter((t) => bag.has(t)).length / Math.max(topic.length, 1);
      const exact = specific.filter((t) => bag.has(t)).length / Math.max(specific.length, 1);
      return full * 6 + exact * 3;
    });
    return quality + Math.max(0, ...match);
  };
  return docs
    .map((d, i) => ({ d, weight: score(d) - i * 0.32 }))
    .sort((a, b) => b.weight - a.weight)
    .map((x) => x.d);
}
export function evidence(q, sources, deep = false, context = '') {
  if (!sources.length) return '';
  const terms = grams(context + ' ' + q),
    taken = [],
    focus = grams(q);
  const comparison = plan(q).compare;
  const definition =
    !context && /^(?:what(?:'s| is| are)|who (?:is|was)|explain|define|describe)\b/i.test(q.trim());
  const lines = sources.slice(0, deep ? 6 : 4).map((d, i) => {
    const ss = segments(d.text).filter((x) => x.length > 28 && x.length < 540);
    const candidates = ss
      .map((s, k) => ({
        s,
        value:
          similarity(terms, grams(s)) * 6 +
          similarity(focus, grams(s)) * 4 +
          (definition && k === 0 && d.kind === 'reference' ? 6 : 1) / (1 + k) -
          (/fascinating|we conclude|our findings|this article describes|in this paper|we study/i.test(
            s,
          )
            ? 1.6
            : 0) -
          Math.max(0, ...taken.map((t) => similarity(grams(t), grams(s)))) * 2,
      }))
      .sort((a, b) => b.value - a.value);
    let line = candidates[0]?.s || d.text.slice(0, 350) + (d.text.length > 350 ? '…' : '');
    taken.push(line);
    line = line.replace(/([\\*_~#<>\x60\[\]])/g, '\\$1');
    const label =
      comparison && i < 2 ? '**' + d.title.replace(/[*_#><\x60\[\]]/g, '') + '**\n\n' : '';
    return (i && !(comparison && i === 1) ? '- ' : '') + label + line + ' [' + (i + 1) + ']';
  });
  if (comparison && lines.length > 1)
    return (
      lines.slice(0, 2).join('\n\n') +
      (lines.length > 2 ? '\n\n**Additional evidence**\n\n' + lines.slice(2).join('\n') : '')
    );
  return (
    lines[0] +
    (lines.length > 1 ? '\n\n**More from the sources**\n\n' + lines.slice(1).join('\n') : '')
  );
}
export function calculator(input) {
  const s = input
    .trim()
    .replace(/^(?:calculate|evaluate|solve|what is|what's)\s+/i, '')
    .replace(/[?=]$/, '')
    .replace(/(\d)\s*%\s+of\s+(\d)/gi, '$1/100*$2')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/\s+/g, '');
  if (!/^[0-9.+*/^()-]{1,160}$/.test(s) || !/[+*/^-]/.test(s)) return null;
  const t = s.match(/\d*\.?\d+|[()+*^/-]/g) || [];
  if (t.join('') !== s) return null;
  let p = 0;
  function parse(min = 0) {
    const a = t[p++];
    let value;
    if (a === '(') {
      value = parse();
      if (t[p++] !== ')') throw Error();
    } else if (a === '-') value = -parse(3);
    else if (a === '+') value = parse(3);
    else {
      value = Number(a);
      if (!Number.isFinite(value)) throw Error();
    }
    for (;;) {
      const op = t[p],
        prec = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 3 }[op];
      if (!prec || prec < min) break;
      p++;
      const y = parse(prec + (op === '^' ? 0 : 1));
      value =
        op === '+'
          ? value + y
          : op === '-'
            ? value - y
            : op === '*'
              ? value * y
              : op === '/'
                ? value / y
                : value ** y;
    }
    return value;
  }
  try {
    const v = parse();
    if (p !== t.length) return null;
    return Number.isFinite(v)
      ? s + ' = **' + String(Number(v.toPrecision(14))) + '**'
      : 'This expression has no finite real result.';
  } catch {
    return null;
  }
}
export function validateCitations(s, n) {
  return s
    .split(/(\x60{3}[\s\S]*?\x60{3}|\x60[^\x60]*\x60)/g)
    .map((part, k) =>
      k % 2
        ? part
        : part.replace(/(?<![\p{L}\p{N}_\\])\[(\d{1,5})\](?!\()/gu, (m, i) =>
            +i > 0 && +i <= n ? m : '',
          ),
    )
    .join('')
    .trim();
}
