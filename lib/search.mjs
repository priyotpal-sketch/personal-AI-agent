import { clean, plan, link, rank, words } from './reason.mjs';

const params = (v) => new URLSearchParams(v).toString();
const tag = (s, key) =>
  clean(s.match(new RegExp('<' + key + '(?: [^>]*)?>([\\s\\S]*?)</' + key + '>', 'i'))?.[1]);
// Bing News sometimes wraps an HTTPS article in an HTTP tracking URL.
// Only keep its validated destination. Never request the redirector.
function articleUrl(raw) {
  try {
    const url = new URL(raw);
    if (url.hostname === 'www.bing.com' && url.pathname === '/news/apiclick.aspx') {
      return link(url.searchParams.get('url'));
    }
    return link(raw);
  } catch {
    return '';
  }
}
function rss(xml, provider, news) {
  return Array.from(xml.matchAll(/<item(?: [^>]*)?>([\s\S]*?)<\/item>/gi), (m) => {
    const s = m[1],
      title = tag(s, 'title'),
      desc = tag(s, 'description');
    return {
      title,
      url: articleUrl(tag(s, 'link')),
      text: desc || title,
      provider: tag(s, 'source') || provider,
      date: news ? tag(s, 'pubDate') : '',
      kind: news ? 'news' : 'web',
    };
  }).slice(0, 12);
}
async function read(net, url, options = {}) {
  const r = await net(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(url.startsWith('https://news.google.com/') ? 10500 : 6200),
    ...options,
    headers: {
      'User-Agent': 'LumenResearch/1.0 (+https://github.com/priyotpal-sketch/personal-AI-agent)',
      ...options.headers,
    },
  });
  if (!r.ok) throw Error('HTTP ' + r.status);
  const reader = r.body.getReader(),
    decoder = new TextDecoder();
  let out = '',
    n = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if ((n += value.length) > 2500000) {
      await reader.cancel();
      throw Error('Large reply');
    }
    out += decoder.decode(value, { stream: true });
  }
  return out + decoder.decode();
}
// Only independently discovered, allowlisted institutional pages are eligible.
// Redirects are disabled so a page cannot forward the request to an unrelated host.
const institutions =
  'nasa.gov nih.gov nist.gov noaa.gov epa.gov energy.gov who.int unesco.org un.org worldbank.org esa.int isro.gov.in iisc.ac.in iitkgp.ac.in mit.edu harvard.edu stanford.edu ox.ac.uk cam.ac.uk developer.mozilla.org docs.python.org nodejs.org w3.org react.dev'.split(
    ' ',
  );
export function eligiblePage(url) {
  if (!link(url)) return false;
  const u = new URL(url);
  return !u.port && institutions.some((h) => u.hostname === h || u.hostname.endsWith('.' + h));
}
async function readPage(source, topic, net) {
  try {
    const html = await read(net, source.url, {
      redirect: 'error',
      signal: AbortSignal.timeout(3500),
    });
    const main = html.replace(/<(script|style|nav|footer|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
    const terms = words(topic);
    const blocks = Array.from(main.matchAll(/<p\b[^>]*>([\s\S]{1,6000}?)<\/p>/gi), (m) =>
      clean(m[1]),
    )
      .filter(
        (s) =>
          s.length >= 60 &&
          !/cookie policy|privacy policy|subscribe to|javascript (?:is|must)|all rights reserved/i.test(
            s,
          ),
      )
      .map((text, i) => ({
        text,
        i,
        score: words(text, 240).filter((t) => terms.includes(t)).length,
      }))
      .filter((p) => p.score)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .sort((a, b) => a.i - b.i);
    if (blocks.length) {
      source.text = blocks
        .map((p) => p.text)
        .join(' ')
        .slice(0, 2700);
      source.provider = new URL(source.url).hostname.replace(/^www\./, '') + ' · page text';
      source.read = true;
    }
  } catch {
    /* A source may permit indexing but decline page requests. Keep its snippet. */
  }
}
export async function search(input, env = {}, net = fetch) {
  const q = input.question.trim(),
    scope = ['web', 'papers', 'news'].includes(input.scope) ? input.scope : 'web';
  const p = plan(q, String(input.previous || '').slice(0, 135), scope);
  const tasks = [],
    deep = input.deep === true;
  if (deep && !p.news && p.terms.length === 1) {
    const focus = words(p.topic).slice(0, 8).join(' ');
    const alt =
      focus && focus !== p.terms[0].toLowerCase()
        ? focus
        : p.topic + (scope === 'papers' ? ' systematic review' : ' evidence review');
    if (alt.trim() && alt !== p.terms[0]) p.terms.push(alt.slice(0, 135));
  }
  const get = async (url) => JSON.parse(await read(net, url));
  const add = (label, fn) =>
    tasks.push(
      Promise.resolve()
        .then(fn)
        .then((results) => ({ label, results, ok: true }))
        .catch(() => ({ label, results: [], ok: false })),
    );
  for (const term of p.terms.slice(0, 2)) {
    const query = term.slice(0, 135);
    if (scope === 'web' && !p.news) {
      add('Wikipedia', async () => {
        const data = await get(
          'https://en.wikipedia.org/w/api.php?' +
            params({
              action: 'query',
              format: 'json',
              formatversion: 2,
              generator: 'search',
              gsrsearch: query,
              gsrnamespace: 0,
              gsrlimit: deep ? 5 : 3,
              prop: 'extracts|info',
              explaintext: 1,
              exintro: 1,
              exlimit: 'max',
              exchars: 2100,
              inprop: 'url',
              origin: '*',
            }),
        );
        return (data.query?.pages || [])
          .filter((d) => !/\bmay refer to\b/i.test(d.extract))
          .map((d) => ({
            title: d.title,
            url: d.fullurl || 'https://en.wikipedia.org/?curid=' + d.pageid,
            text: clean(d.extract),
            kind: 'reference',
            provider: 'Wikipedia',
            direct: d.title.toLowerCase() === query.toLowerCase(),
          }));
      });
      add('Reference articles', async () => {
        const data = await get(
          'https://en.wikipedia.org/api/rest_v1/page/summary/' +
            encodeURIComponent(query.replaceAll(' ', '_')),
        );
        return data.type === 'disambiguation'
          ? []
          : [
              {
                title: data.title,
                url: data.content_urls?.desktop?.page,
                text: clean(data.extract),
                kind: 'reference',
                provider: 'Wikipedia',
                direct: true,
              },
            ];
      });
      if (
        /\b(code|python|programming|react|javascript|css|html|api|java|algorithm|c\+\+|web|typescript|sql|node|array|sort|database|git|linux|software)\b/i.test(
          q,
        )
      ) {
        add('MDN', async () => {
          const d = await get(
            'https://developer.mozilla.org/api/v1/search?' + params({ q: query, locale: 'en-US' }),
          );
          return d.documents
            .slice(0, 5)
            .map((x) => ({
              title: x.title,
              url: 'https://developer.mozilla.org' + x.mdn_url,
              text: clean(x.summary),
              kind: 'docs',
              provider: 'MDN Web Docs',
            }));
        });
        add('Stack Overflow', async () => {
          const d = await get(
            'https://api.stackexchange.com/2.3/search/advanced?' +
              params({
                site: 'stackoverflow',
                q: query,
                accepted: 'True',
                sort: 'relevance',
                pagesize: 3,
                filter: 'withbody',
              }),
          );
          const ids = d.items.map((x) => x.accepted_answer_id).filter(Boolean);
          if (!ids.length) return [];
          const ans = await get(
            'https://api.stackexchange.com/2.3/answers/' +
              ids.join(';') +
              '?site=stackoverflow&filter=withbody',
          );
          return ans.items.map((a) => {
            const item = d.items.find((v) => v.accepted_answer_id === a.answer_id);
            return {
              title: clean(item?.title),
              url: item?.link,
              text: clean(a.body),
              kind: 'community',
              provider: 'Stack Overflow · accepted answer',
            };
          });
        });
      }
    }
    if (scope !== 'papers') {
      add(p.news ? 'Bing News' : 'Bing', async () =>
        rss(
          await read(
            net,
            (p.news ? 'https://www.bing.com/news/search?' : 'https://www.bing.com/search?') +
              params({ q: query, format: 'rss', count: 10, setlang: 'en' }),
          ),
          'Bing',
          p.news,
        ),
      );
      if (p.news || deep)
        add('Google News', async () =>
          rss(
            await read(
              net,
              'https://news.google.com/rss/search?' +
                params({
                  q: query + (p.news ? ' when:7d' : ''),
                  hl: 'en-IN',
                  gl: 'IN',
                  ceid: 'IN:en',
                }),
            ),
            'Google News',
            true,
          ),
        );
    }
    if (!p.news || scope === 'papers') {
      add('Crossref', async () => {
        const d = await get(
          'https://api.crossref.org/works?' +
            params({
              'query.bibliographic': query,
              rows: deep ? 9 : 5,
              select: 'title,DOI,abstract,published,publisher,URL',
              filter: 'has-abstract:true',
            }),
        );
        return d.message.items.map((x) => ({
          title: clean(x.title?.[0]),
          url: 'https://doi.org/' + x.DOI,
          text: clean(x.abstract).replace(/^abstract\s*/i, ''),
          date: String(x.published?.['date-parts']?.[0]?.[0] || ''),
          kind: 'paper',
          provider: clean(x.publisher) || 'Crossref',
        }));
      });
      add('OpenAlex', async () => {
        const d = await get(
          'https://api.openalex.org/works?' +
            params({
              search: query,
              'per-page': 6,
              select: 'display_name,abstract_inverted_index,doi,id,publication_year',
            }),
        );
        return d.results.map((x) => {
          const a = [];
          for (const [w, indexes] of Object.entries(x.abstract_inverted_index || {}))
            for (const i of indexes) if (i >= 0 && i < 900) a[i] = w;
          return {
            title: x.display_name,
            text: clean(a.join(' ')),
            url: x.doi || x.id,
            date: String(x.publication_year || ''),
            kind: 'paper',
            provider: 'OpenAlex',
          };
        });
      });
      if (
        deep ||
        scope === 'papers' ||
        /health|brain|sleep|environment|climate|cancer|medical|disease|vaccine|nutrition|diet|exercise/i.test(
          q,
        )
      ) {
        add('Europe PMC', async () => {
          const d = await get(
            'https://www.ebi.ac.uk/europepmc/webservices/rest/search?' +
              params({
                query: query + ' AND HAS_ABSTRACT:Y',
                resultType: 'core',
                format: 'json',
                pageSize: 6,
              }),
          );
          return d.resultList.result.map((x) => ({
            title: x.title,
            text: clean(x.abstractText),
            url: x.doi
              ? 'https://doi.org/' + x.doi
              : 'https://europepmc.org/article/' + x.source + '/' + x.id,
            date: x.pubYear,
            kind: 'paper',
            provider: x.journalInfo?.journal?.title || 'Europe PMC',
          }));
        });
      }
      if (scope === 'papers' || deep)
        add('arXiv', async () => {
          const xml = await read(
            net,
            'https://export.arxiv.org/api/query?' +
              params({ search_query: 'all:"' + query.replaceAll('"', '') + '"', max_results: 5 }),
          );
          return Array.from(xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g), (m) => ({
            title: tag(m[1], 'title'),
            text: tag(m[1], 'summary'),
            url: tag(m[1], 'id').replace('http:', 'https:'),
            provider: 'arXiv · preprint',
            date: tag(m[1], 'published').slice(0, 10),
            kind: 'paper',
          }));
        });
    }
  }
  if (env.TAVILY_API_KEY && scope !== 'papers')
    add('Tavily', async () => {
      const data = JSON.parse(
        await read(net, 'https://api.tavily.com/search', {
          method: 'POST',
          headers: {
            Authorization: 'Bearer ' + env.TAVILY_API_KEY,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            query: p.terms.join(' vs '),
            topic: p.news ? 'news' : 'general',
            search_depth: deep ? 'advanced' : 'basic',
            max_results: deep ? 10 : 5,
            include_raw_content: false,
          }),
        }),
      );
      return data.results.map((x) => ({
        title: x.title,
        url: x.url,
        text: clean(x.content),
        date: x.published_date,
        provider: 'Tavily',
        kind: p.news ? 'news' : 'web',
      }));
    });
  const batches = await Promise.all(tasks);
  const all = batches.flatMap((x) => x.results).filter((x) => x?.title && link(x.url));
  const dated = all.filter(
    (d) =>
      !p.news ||
      scope === 'papers' ||
      (d.date &&
        Date.parse(d.date) <= Date.now() + 3600000 &&
        Date.parse(d.date) >= Date.now() - 7 * 86400000),
  );
  const select = (s, list, n) =>
    rank(s, list, n).map((d) => ({
      ...d,
      title: clean(d.title).slice(0, 220),
      provider: clean(d.provider).slice(0, 90),
      date: clean(d.date).slice(0, 48),
    }));
  const recent = scope === 'papers' && /\b(latest|recent|new)\b/i.test(q);
  const candidates = recent
    ? dated.filter((x) => Number(x.date?.slice(0, 4)) >= new Date().getFullYear() - 3)
    : dated;
  const relevant = select(p.compare ? p.terms.join(' ') : p.terms[0], candidates, deep ? 12 : 7);
  if (p.compare) {
    const sides = p.terms.slice(0, 2).flatMap((t) => select(t, candidates, 1));
    for (const side of sides.reverse()) {
      const index = relevant.findIndex((x) => x.url === side.url);
      if (index >= 0) relevant.splice(index, 1);
      relevant.unshift(side);
    }
  }
  const sources = relevant.slice(0, deep ? 10 : 6);
  if (!env.CLIENT_FALLBACK)
    await Promise.all(
      sources
        .filter((x) => x.kind === 'web' && eligiblePage(x.url))
        .slice(0, deep ? 4 : 2)
        .map((d) => readPage(d, p.terms.join(' '), net)),
    );
  return {
    sources,
    topic: p.topic,
    terms: p.terms,
    providers: [...new Set(batches.filter((x) => x.ok).map((x) => x.label))],
    failed: [...new Set(batches.filter((x) => !x.ok).map((x) => x.label))],
  };
}
