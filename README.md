# Lumen · Personal AI Agent

<p align="center"><img src="public/landscape.svg" width="460" alt="Lumen, a sunrise over the mountains"></p>

Lumen researches questions on the web, finds papers, searches your documents and keeps a record of the evidence behind an answer. For writing, programming help and synthesis, enable an AI engine in Settings. Search and arithmetic work without a model.

## Quick start

Use Node.js 24 or newer. The compiled interface is included, so you can launch the app on Windows, macOS or Linux without installing npm packages.

```sh
git clone https://github.com/priyotpal-sketch/personal-AI-agent.git
cd personal-AI-agent
node server.mjs
```

Open the address printed by the server, usually [http://127.0.0.1:5193](http://127.0.0.1:5193). Start with a web question such as **How do black holes form?** Select any numbered citation to inspect its evidence. Use **Settings** to choose an AI model for generated answers.

## Start on Windows without Git

1. Use Node.js 24 LTS from [nodejs.org](https://nodejs.org/). Check your version in PowerShell with `node -v`.
2. On this GitHub page select **Code → Download ZIP**. Extract the entire ZIP to a writable folder. Open the extracted folder and double-click **Start-Lumen.cmd**. It starts a local server, opens the browser and prints the address. No administrator access or package installation is needed to run this build.
3. Keep the terminal open. To stop the application, press Ctrl+C in that window. Closing the window also stops it. Restart with the same launcher.
4. If your browser does not open, visit the exact address shown in the terminal. The usual address is [http://127.0.0.1:5193/](http://127.0.0.1:5193/). If that port is busy, Lumen picks a free one.
5. The terminal alternative is `node server.mjs` from the extracted project directory. The browser interface needs the local server. Opening index.html alone will not start it.

## First five minutes

- Ask “What is binary search?” in Web. Open a numbered citation and check which part of the source supports the answer. Then ask “What is its time complexity?”
- Try “Compare solar energy and wind energy”. Check the search queries above the answer. Turn on Deep research to broaden retrieval, including academic indexes.
- In Papers, try “sleep and memory consolidation”. Check the abstracts, dates and preprint labels. In News, try a current event. Results depend on which providers respond.
- In Files, attach a text document or PDF, ask about a specific phrase and open the page reference. Add the original files again after a reload to search their entire contents.
- Ask “20% of 500” to try the local calculator. In Chat with a model enabled, try “Teach me breadth-first search with a small C++ example and a trace of the queue.”
- Save a conversation with the bookmark. Press Ctrl+K to find it later. Export copies the conversation and references into a Markdown download. Use Temporary before starting a chat to skip history.

## Get generated answers

Open **Lumen Auto** or **Settings**. Choose one engine, activate it and ask a fresh question or retry the last one. The choice resets on page reload. No API keys or model weights ship with this project.

| Engine | Behavior |
| --- | --- |
| Automatic | Uses the browser LanguageModel API if it already reports a ready model. Otherwise selects relevant passages and adds citations. |
| Source excerpts | Shows ranked text selected from sources. There is no generative model in this mode. |
| Browser AI | Asks a compatible browser to load its own model. Availability varies by device, browser, language and settings. |
| Local Qwen | Loads Qwen 2.5 1.5B Instruct via WebLLM. Requires WebGPU, sufficient memory and an initial download above 1 GB. Model files can be cached by the browser. A small model can miss details. |
| Gemini | Enter your own Gemini API key in Settings and choose an available model that supports the Interactions API. Web mode requests Google Search grounding. The key stays in tab memory and is only used for Google requests. Quotas and charges may apply. Use a restricted key, avoid shared devices and reload to clear it. |

For model-based writing, editing, translation, study plans, code or brainstorming without web search, choose Chat. The assistant can write code but never runs generated code. For sourced factual questions, choose Web. If the model lacks evidence or providers fail, read the message under the response and inspect the original sources. No search system can guarantee coverage or factual accuracy. A numbered citation identifies a source and does not prove the claim is true.

## How it works

1. **Conversation and planning** — React keeps the current question, selected mode and recent conversation. The planner recognizes comparisons, time-sensitive queries and follow-ups. A recursive arithmetic parser handles parentheses, powers, division and percentages directly.
2. **Retrieval** — The HTTP backend queries relevant indexes concurrently, with bounded responses and deadlines. Options include Bing RSS, Wikipedia, Google News, Crossref, OpenAlex, Europe PMC, arXiv, MDN and Stack Overflow. Some indexes may restrict access, change format or throttle. The browser retries compatible public indexes when no result arrives. An optional TAVILY_API_KEY environment variable enables another provider on the server.
3. **Source selection** — Keyword coverage, inverse document frequency, title matches and publisher diversity inform ranking. Selected institutional HTTPS pages can be read directly through a fixed host list with redirects disabled. Other results may be reference introductions, search snippets, abstracts or headlines. Text overlap reduces duplicates. Deep research expands the query and raises retrieval limits. These are search heuristics, not a peer-review or truth score.
4. **Generation** — Browser models receive the question, recent context and a bounded set of retrieved passages. Gemini Web uses the provider’s Google Search tool and citation annotations. Unsupported numeric citations are removed from prose. Language models can still misinterpret passages. Without a model the answer is assembled from matched source sentences. News includes items from a seven-day window when available. Recent papers use a publication-year cutoff.
5. **Storage** — The Windows server binds to loopback. SQLite uses parameterized queries. Chat history is stored on your computer in the ignored data directory. Each saved turn records the question, answer, engine, search terms, timestamp and retrieved excerpts.

## Privacy and limits

- This desktop edition is a single-user application. Anyone with access to this Windows account may be able to read the unencrypted local database. Do not expose the server on a public network. Ignore the data folder and any secrets when sharing your code. The release excludes private chat history.
- Web, Papers and News send query text, and sometimes the preceding topic, to external providers. Selected web pages may be read over the network. Browser speech recognition may also use an external service. Temporary mode skips saving in the app, and provider processing can still occur.
- Files mode extracts text locally with PDF.js or plain text readers. It does not perform OCR. Up to five files of 25 MB each are accepted. Retrieved file excerpts are included in saved chats and, if using Gemini, in model input. For confidential material use Files with a local model and Temporary mode.
- Search questions have a limit of 3,500 characters. Long chats can reach the 180-turn or 1.4 MB save limit sooner when many sources are included. Export your work and start another chat if the save warning appears. The sidebar lists up to 300 recent chats.
- First checks for network issues include opening a source in a normal browser, trying another mode, and checking internet access. The local model may require a current Chrome or Edge browser with hardware acceleration.

## Developer guide

The prebuilt interface is in **web/**. To develop, install Node.js 24, open a terminal in the project directory, run `npm install`, then `npm run build` and restart with `npm start`. Source changes require rebuilding the interface. Run `npm test` for the offline regression suite. Tests use synthetic responses where an external service or model would normally be required.

| Path | Responsibility |
| --- | --- |
| app/Lumen.jsx and app/lumen.css | Accessible chat controls, source reader, history, file picker, voice, settings and export |
| lib/agent.mjs | Routing, model adapters, evidence prompts, citation handling, PDFs and cancellation |
| lib/reason.mjs | Query planning, math parser, ranking, page chunks and excerpt selection |
| lib/search.mjs | Provider adapters, timeouts, allowlisted page retrieval and evidence filtering |
| lib/service.mjs | Request validation and conversation API |
| server.mjs and lib/database.mjs | Loopback server and SQLite persistence |
| test/ | Search, privacy, API, model adapter and persistence regression tests |

The API accepts POST /api/search with a JSON question, scope, previous topic and optional deep flag. GET /api/chats lists conversations. GET, POST and DELETE /api/chats/<id> load, save and delete a chat. Avoid passing any credentials as message text.

## What to discuss in an interview

Demonstrate a follow-up, open its sources and explain why ranking a relevant passage matters. Compare the same question with and without an enabled model. Then run the tests for partial outages, rejected source URLs and scoped chat access. To evaluate future improvements, collect a set of questions with known sources and measure relevant-source recall, citation accuracy, response latency and cost per answer.
