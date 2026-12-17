'use client';
import React, { useState as state, useEffect, useRef } from 'react';
import Markdown from 'react-markdown';
import gfm from 'remark-gfm';
import {
  Plus,
  PanelLeft,
  Search,
  Bookmark,
  Compass,
  Settings2,
  ChevronDown,
  Check,
  Copy,
  Volume2,
  VolumeX,
  RotateCw,
  BookOpen,
  Mic,
  Paperclip,
  Globe2,
  Newspaper,
  MessageCircle,
  GraduationCap,
  Files,
  Square,
  Send,
  Download,
  X,
  Trash2,
  Clock3,
  History,
  PencilLine,
  Lightbulb,
  SlidersHorizontal,
  FileText,
  CircleHelp,
  ListFilter,
  Scale,
  Layers3,
  Telescope,
  LockKeyhole,
  BookMarked,
  BrainCircuit,
  LoaderCircle,
  CloudOff,
  MessageCircleDashed,
  AudioLines,
  Code2,
  SquarePen,
  ChevronRight,
  ExternalLink,
  ChevronLeft,
  MoreHorizontal,
  ScrollText,
  Library,
  NotebookPen,
  AlertCircle,
  Atom,
} from 'lucide-react';
import { runAgent, browserModel, localEngine, closeModel, pdfPages } from '../lib/agent.mjs';

const scopes = {
  web: [Globe2, 'Web', 'Search websites and reference sources'],
  papers: [GraduationCap, 'Papers', 'Search scholarly articles and preprints'],
  news: [Newspaper, 'News', 'Search headlines from the last week'],
  files: [Files, 'Files', 'Search attached documents only'],
  chat: [MessageCircle, 'Chat', 'Write, code or brainstorm without web search'],
};
const modes = {
  auto: 'Automatic',
  extract: 'Source excerpts',
  device: 'Browser AI',
  gpu: 'Local Qwen',
  gemini: 'Gemini',
};
const starts = [
  [Scale, 'Compare', 'Compare solar energy and wind energy', 'web'],
  [GraduationCap, 'Find papers', 'Find recent papers on solid-state batteries', 'papers'],
  [Lightbulb, 'Explain', 'How does quantum computing work?', 'web'],
  [
    NotebookPen,
    'Summarize',
    'Summarize the key findings and explain the limitations of the attached document.',
    'files',
  ],
];
const explore = [
  ['Science', 'How do black holes form?', 'web'],
  ['Technology', 'What is retrieval augmented generation?', 'web'],
  ['Environment', 'Compare solar energy and wind energy', 'web'],
  ['Neuroscience', 'How does sleep affect memory?', 'papers'],
  ['Programming', 'Explain binary search', 'web'],
  ['Astronomy', 'Space exploration', 'news'],
];
const blank = () => ({ id: null, title: 'New chat', turns: [], saved: false });
const iconsize = { size: 18, strokeWidth: 1.75 };
function Sun({ size = 29 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      stroke="#da5728"
      strokeWidth="3.15"
      strokeLinecap="round"
      aria-hidden
    >
      {Array.from({ length: 16 }, (_, i) => (
        <path
          key={i}
          d={'M20 ' + (i % 2 ? 4 : 2) + 'V12.7'}
          transform={'rotate(' + i * 22.5 + ' 20 20)'}
        />
      ))}
    </svg>
  );
}
function Icon({ name, children, onClick, active = false, disabled = false }) {
  return (
    <button
      type="button"
      className={'icon ' + (active ? 'tint' : '')}
      onClick={onClick}
      aria-label={name}
      title={name}
      disabled={disabled}
    >
      {children}
    </button>
  );
}
async function request(path, method = 'GET', body, signal) {
  const res = await fetch(path, {
    method,
    body: body ? JSON.stringify(body) : undefined,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    signal,
  });
  const result = await res
    .json()
    .catch(() => ({ error: 'Lumen could not reach the server. Try refreshing.' }));
  if (result.error || !res.ok) throw Error(result.error || 'Request failed.');
  return result;
}
function Modal({ name, onClose, children }) {
  const el = useRef(null);
  useEffect(() => {
    const d = el.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={el}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === el.current) onClose();
      }}
      aria-label={name}
    >
      <div className="modal">
        <div className="modalTitle">
          <h2>{name}</h2>
          <Icon name="Close" onClick={onClose}>
            <X />
          </Icon>
        </div>
        {children}
      </div>
    </dialog>
  );
}
function citationLinks(text) {
  return text
    .split(/(\x60{3}[\s\S]*?\x60{3}|\x60[^\x60]*\x60)/g)
    .map((s, i) =>
      i % 2 ? s : s.replace(/(?<![\p{L}\p{N}_\\])\[(\d+)\](?!\()/gu, '[$1](#cite-$1)'),
    )
    .join('');
}
function host(s) {
  if (s.kind === 'file') return s.title + ' · page ' + s.page;
  try {
    return new URL(s.url).hostname.replace(/^www\./, '');
  } catch {
    return s.provider;
  }
}
function formatTurn(t) {
  return (
    '## ' +
    t.q +
    '\n\n' +
    t.answer +
    '\n\n' +
    t.engine +
    '\n\n' +
    (t.notice || '') +
    (t.sources.length
      ? '\n\n### Sources\n\n' +
        t.sources
          .map((s, i) => i + 1 + '. ' + s.title + ' — ' + (s.url || 'page ' + s.page))
          .join('\n')
      : '')
  );
}
function saveFile(doc) {
  const url = URL.createObjectURL(
    new Blob(['# ' + doc.title + '\n\n' + doc.turns.map(formatTurn).join('\n\n---\n\n')], {
      type: 'text/markdown',
    }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Lumen-research.md';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
export default function Lumen() {
  const [doc, D] = state(blank),
    [recent, R] = state([]),
    [input, I] = state(''),
    [scope, S] = state('web'),
    [deep, H] = state(false),
    [menu, M] = state(''),
    [modal, B] = state(''),
    [side, A] = state(false),
    [compact, C] = state(false),
    [busy, W] = state(''),
    [pending, P] = state(''),
    [error, E] = state(''),
    [message, T] = state(''),
    [term, F] = state(''),
    [temp, J] = state(false),
    [files, U] = state([]),
    [noSync, Z] = state(false),
    [recording, V] = state(false),
    [talk, K] = state(-1),
    [engine, G] = state({ engine: 'auto', key: '', model: 'gemini-4-hydrogen' }),
    [draft, L] = state(engine),
    [status, O] = state(''),
    [loading, Y] = state(false),
    [source, Q] = state(null),
    [rename, N] = state('');
  const editor = useRef(null),
    attach = useRef(null),
    ctrl = useRef(null),
    bottom = useRef(null),
    timer = useRef(null),
    listener = useRef(null),
    current = useRef(null),
    writes = useRef(Promise.resolve());
  const home = doc.turns.length === 0 && !pending,
    Scope = scopes[scope][0];
  const toast = (t) => {
    clearTimeout(timer.current);
    T(t);
    timer.current = setTimeout(() => T(''), 3600);
  };
  const history = async () => {
    try {
      const x = await request('/api/chats');
      R(x.items);
      Z(false);
    } catch {
      Z(true);
    }
  };
  useEffect(() => {
    history();
    const close = (e) => {
      if (!e.target.closest('.menuWrap')) M('');
    };
    const keys = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        F('');
        B('search');
      }
      if (e.key === 'Escape') {
        M('');
        A(false);
      }
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', keys);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', keys);
      window.speechSynthesis?.cancel();
    };
  }, []);
  useEffect(() => {
    let el = editor.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = Math.min(180, el.scrollHeight) + 'px';
    }
  }, [input, home]);
  useEffect(() => {
    if (pending) bottom.current?.scrollIntoView({ block: 'end' });
    else if (doc.turns.length)
      current.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [doc.turns.length, pending]);
  function pane(name) {
    M('');
    A(false);
    F('');
    if (name === 'settings') {
      L(engine);
      O('');
    }
    B(name);
  }
  function settings() {
    pane('settings');
  }
  function cancel() {
    ctrl.current?.abort();
    ctrl.current = null;
    W('');
    P('');
    listener.current?.abort();
    window.speechSynthesis?.cancel();
    K(-1);
  }
  function reset(temporary = false) {
    cancel();
    D(blank());
    S('web');
    H(false);
    J(temporary);
    U([]);
    B('');
    M('');
    A(false);
    I('');
    E('');
    setTimeout(() => editor.current?.focus(), 50);
  }
  async function open(id) {
    cancel();
    A(false);
    M('');
    B('');
    E('');
    J(false);
    I('');
    U([]);
    const ac = new AbortController();
    ctrl.current = ac;
    try {
      await writes.current;
      const x = await request('/api/chats/' + id, 'GET', null, ac.signal);
      ac.signal.throwIfAborted();
      D(x);
      S(scopes[x.turns.at(-1)?.scope] ? x.turns.at(-1).scope : 'web');
    } catch (e) {
      if (!ac.signal.aborted) toast(e.message);
    }
  }
  function save(next) {
    D(next);
    if (temp) return;
    writes.current = writes.current
      .then(async () => {
        await request('/api/chats/' + next.id, 'POST', next);
        await history();
      })
      .catch((e) => {
        Z(true);
        toast('Could not save. ' + e.message);
      });
  }
  async function remove() {
    try {
      await writes.current;
      await request('/api/chats/' + doc.id, 'DELETE');
      reset();
      history();
      toast('Conversation deleted');
    } catch (e) {
      toast(e.message);
    }
  }
  async function send(value = input, again = false, override) {
    if (busy || loading || !value.trim()) return;
    if (value.length > 3500) return toast('Please shorten the message to 3,500 characters.');
    const q = value.trim(),
      mode = override || scope;
    if (
      mode === 'files' &&
      !files.length &&
      !doc.turns.at(-1)?.sources.some((x) => x.kind === 'file')
    ) {
      I(q);
      attach.current.click();
      return;
    }
    const ac = new AbortController();
    ctrl.current = ac;
    const turns = again ? doc.turns.slice(0, -1) : doc.turns;
    E('');
    M('');
    B('');
    I('');
    P(q);
    W('Working on your question');
    try {
      const t = await runAgent({
        q,
        scope: mode,
        deep,
        history: turns,
        settings: engine,
        files,
        signal: ac.signal,
        request,
        notify: (m) => {
          if (!ac.signal.aborted) W(m);
        },
      });
      ac.signal.throwIfAborted();
      save({
        ...doc,
        id: doc.id || crypto.randomUUID(),
        updated: Date.now(),
        title: doc.id ? doc.title : q.replace(/\s+/g, ' ').slice(0, 85),
        turns: [...turns, t],
      });
    } catch (e) {
      if (!ac.signal.aborted) {
        E(e.message || 'The request failed. Please retry.');
        I(q);
      }
    } finally {
      if (ctrl.current === ac) {
        P('');
        W('');
        ctrl.current = null;
      }
    }
  }
  function choose(text, mode) {
    B('');
    A(false);
    S(mode);
    I(text);
    setTimeout(() => editor.current?.focus(), 30);
    if (mode === 'files' && !files.length) attach.current.click();
  }
  async function addFiles(list) {
    if (!list.length || busy) return;
    const a = new AbortController();
    ctrl.current = a;
    try {
      const selected = [...files];
      for (const f of list) {
        if (selected.length === 5) throw Error('Attach up to five documents per chat.');
        W('Reading ' + f.name);
        const pages = await pdfPages(f, (m) => {
          if (!a.signal.aborted) W(m);
        });
        a.signal.throwIfAborted();
        selected.push({ name: f.name, pages });
      }
      U(selected);
      S('files');
      E('');
      toast('Files mode is on. Search queries stay out of web search.');
    } catch (e) {
      if (!a.signal.aborted) toast(e.message);
    } finally {
      if (ctrl.current === a) {
        W('');
        ctrl.current = null;
      }
    }
  }
  function voice() {
    if (recording) {
      listener.current?.stop();
      return;
    }
    const Recognizer = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognizer) return toast('Speech recognition is unavailable. Try Chrome or Edge.');
    try {
      const r = new Recognizer();
      listener.current = r;
      r.lang = navigator.language || 'en-IN';
      r.onresult = (event) => I((input + ' ' + event.results[0][0].transcript).trim());
      r.onerror = (event) => {
        if (event.error !== 'aborted') toast('Microphone unavailable. Check speech permissions.');
      };
      r.onend = () => V(false);
      r.start();
      V(true);
    } catch {
      V(false);
      toast('Could not start voice input.');
    }
  }
  function speak(t, i) {
    if (!window.speechSynthesis) return toast('Read aloud is unavailable in this browser.');
    speechSynthesis.cancel();
    if (talk === i) {
      K(-1);
      return;
    }
    const line = new SpeechSynthesisUtterance(t.answer.replace(/[*#\x60]|\[\d+\]/g, ''));
    line.onend = () => K(-1);
    line.onerror = () => K(-1);
    K(i);
    speechSynthesis.speak(line);
  }
  async function copy(value) {
    try {
      await navigator.clipboard.writeText(value);
      toast('Copied');
    } catch {
      toast('Select the answer text to copy it.');
    }
  }
  function showSources(t, index = -1) {
    Q({ turn: t, index });
    pane('sources');
  }
  async function setEngine() {
    Y(true);
    O('');
    try {
      if (draft.engine === 'gemini' && (!draft.key.trim() || !draft.model.trim()))
        throw Error('Enter your own Gemini API key and model ID.');
      if (draft.engine === 'gpu') await localEngine(O);
      if (draft.engine === 'device') {
        const lm = browserModel();
        if (!lm || (await lm.availability()) === 'unavailable')
          throw Error('Browser AI is unavailable on this device. Try local Qwen or Gemini.');
        O('Preparing your browser model…');
        const session = await lm.create({
          monitor(m) {
            m.addEventListener('downloadprogress', (e) =>
              O('Downloading · ' + Math.round(e.loaded * 100) + '%'),
            );
          },
        });
        session.destroy();
      }
      if (draft.engine !== 'gpu' && engine.engine === 'gpu') await closeModel();
      const ready = { ...draft, key: draft.engine === 'gemini' ? draft.key.trim() : '' };
      G(ready);
      L(ready);
      B('');
      toast(modes[draft.engine] + ' selected');
    } catch (e) {
      O(e.message || 'Unable to start model. Choose another engine.');
    } finally {
      Y(false);
    }
  }
  const nav = (icon, title, handler, hint) => (
    <button className="nav" onClick={handler}>
      {icon}
      {title}
      {hint && <kbd>{hint}</kbd>}
    </button>
  );
  const chatItem = (x) => (
    <button
      key={x.id}
      className={'chatItem ' + (x.id === doc.id ? 'current' : '')}
      onClick={() => open(x.id)}
    >
      {x.saved ? <Bookmark size={15} /> : null}
      <span>{x.title}</span>
    </button>
  );
  const composer = (
    <div className="promptArea">
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      <div
        className="composer"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          addFiles(e.dataTransfer.files);
        }}
      >
        {!!files.length && (
          <div className="files">
            {files.map((x, i) => (
              <span key={i}>
                <FileText size={15} />
                {x.name}
                <button
                  onClick={() => {
                    U(files.filter((_, j) => j !== i));
                    if (files.length === 1) S('web');
                  }}
                  aria-label={'Remove ' + x.name}
                >
                  <X size={14} />
                </button>
              </span>
            ))}
          </div>
        )}
        <textarea
          aria-label="Ask Lumen"
          ref={editor}
          value={input}
          onChange={(e) => I(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
          rows="1"
          maxLength="3500"
          placeholder={
            recording
              ? 'Listening…'
              : scope === 'files'
                ? 'Ask about your files…'
                : scope === 'papers'
                  ? 'Find studies, authors, or a research topic…'
                  : scope === 'news'
                    ? 'Search recent news…'
                    : scope === 'chat'
                      ? 'What can I help you with?'
                      : home
                        ? 'Ask anything or attach a file…'
                        : 'Ask a follow-up…'
          }
        />
        <div className="tools">
          <input
            type="file"
            hidden
            multiple
            ref={attach}
            accept=".txt,.md,.csv,.pdf,.cpp,.js,.json,.ts,.py,.java"
            onChange={(e) => {
              addFiles([...e.target.files]);
              e.target.value = '';
            }}
          />
          <Icon name="Attach files" onClick={() => attach.current.click()} disabled={!!busy}>
            <Plus size={21} />
          </Icon>
          <div className="menuWrap">
            <button
              className="scope"
              aria-label={'Search mode · ' + scopes[scope][1]}
              aria-expanded={menu === 'mode'}
              onClick={() => M(menu === 'mode' ? '' : 'mode')}
            >
              <Scope size={17} />
              {scopes[scope][1]}
              <ChevronDown size={14} />
            </button>
            {menu === 'mode' && (
              <div className="popup mode">
                {Object.entries(scopes).map(([k, [I, label, about]]) => (
                  <button
                    key={k}
                    onClick={() => {
                      S(k);
                      M('');
                    }}
                  >
                    <I {...iconsize} />
                    <span>
                      {label}
                      <small>{about}</small>
                    </span>
                    {scope === k && <Check size={16} />}
                  </button>
                ))}
              </div>
            )}
          </div>
          {['web', 'papers', 'news'].includes(scope) && (
            <button
              className={'deep ' + (deep ? 'active' : '')}
              onClick={() => H(!deep)}
              aria-pressed={deep}
              title="Search more sources and return a longer synthesis"
            >
              <Telescope size={18} />
              <span>Deep research</span>
            </button>
          )}
          <div className="push" />
          <Icon
            name={recording ? 'Stop voice input' : 'Voice input'}
            active={recording}
            onClick={voice}
          >
            <Mic size={19} />
          </Icon>
          {busy ? (
            <button
              aria-label="Stop"
              className="send"
              onClick={() => {
                I(pending);
                cancel();
              }}
            >
              <Square size={15} fill="currentColor" />
            </button>
          ) : (
            <button
              className="send"
              aria-label="Send message"
              disabled={!input.trim() || loading}
              onClick={() => send()}
            >
              <Send size={19} />
            </button>
          )}
        </div>
      </div>
      {home && (
        <div className="starters">
          {starts.map(([I, label, text, mode]) => (
            <button key={label} onClick={() => choose(text, mode)}>
              <I size={16} />
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
  const foot = (
    <div className="disclaimer">Lumen can make mistakes. Check important information.</div>
  );
  return (
    <div className={'shell ' + (side ? 'expanded ' : '') + (compact ? 'compact' : '')}>
      {side && <button className="veil" aria-label="Close navigation" onClick={() => A(false)} />}
      <aside>
        <div className="brand">
          <Sun size={32} />
          <span>Lumen</span>
          <div className="push" />
          <Icon
            name="Collapse sidebar"
            onClick={() => {
              C(true);
              A(false);
            }}
          >
            <PanelLeft size={18} />
          </Icon>
        </div>
        <button className="new" onClick={() => reset()}>
          <Plus size={19} />
          New chat
        </button>
        <div className="navs">
          {nav(<Search {...iconsize} />, 'Search chats', () => pane('search'), 'Ctrl K')}
          {nav(<Compass {...iconsize} />, 'Discover', () => pane('explore'))}
          {nav(<Bookmark {...iconsize} />, 'Saved', () => pane('saved'))}
        </div>
        <div className="divider" />
        <div className="recTitle">Recent</div>
        <div className="recents">
          {recent.length ? (
            recent.slice(0, 30).map(chatItem)
          ) : (
            <p>
              {noSync
                ? 'History unavailable on this device.'
                : 'Your recent chats will appear here.'}
            </p>
          )}
        </div>
        <div className="sidefoot">
          {nav(<Settings2 {...iconsize} />, 'Settings', settings)}
          {nav(<CircleHelp {...iconsize} />, 'Help & shortcuts', () => pane('help'))}
        </div>
      </aside>
      <main>
        <header>
          <button
            aria-label="Open navigation"
            className="expand icon"
            onClick={() => {
              A(true);
              C(false);
            }}
          >
            <PanelLeft size={20} />
          </button>
          <button className="engine" onClick={settings}>
            <span>{engine.engine === 'auto' ? 'Lumen' : modes[engine.engine]}</span>
            {engine.engine === 'auto' && <span className="auto">Auto</span>}
            <ChevronDown size={15} />
          </button>
          <div className="push" />
          {noSync && (
            <span className="sync" title="History could not be synced">
              <CloudOff size={17} /> Unsaved
            </span>
          )}
          {!home && doc.id && (
            <>
              {!temp && (
                <Icon
                  name={doc.saved ? 'Unsave chat' : 'Save chat'}
                  active={doc.saved}
                  onClick={() => {
                    save({ ...doc, saved: !doc.saved });
                    toast(doc.saved ? 'Removed from saved' : 'Saved');
                  }}
                >
                  <Bookmark size={18} fill={doc.saved ? 'currentColor' : 'none'} />
                </Icon>
              )}
              <Icon name="Export research" onClick={() => saveFile(doc)}>
                <Download size={18} />
              </Icon>
              {!temp && (
                <div className="menuWrap">
                  <Icon name="More actions" onClick={() => M(menu === 'more' ? '' : 'more')}>
                    <MoreHorizontal size={19} />
                  </Icon>
                  {menu === 'more' && (
                    <div className="popup more">
                      <button
                        onClick={() => {
                          N(doc.title);
                          pane('rename');
                        }}
                      >
                        <PencilLine {...iconsize} />
                        Rename
                      </button>
                      <button onClick={() => pane('delete')}>
                        <Trash2 {...iconsize} />
                        Delete chat
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
          {home && (
            <button
              className={'private ' + (temp ? 'active' : '')}
              onClick={() => J(!temp)}
              aria-pressed={temp}
              title="Temporary chats stay out of history"
            >
              <MessageCircleDashed size={18} />
              <span>Temporary{temp ? ' on' : ''}</span>
            </button>
          )}
        </header>
        {home ? (
          <section className="welcome">
            <div className="intro">
              <img className="art" src="/landscape.svg" alt="" />
              <h1>
                What would you like to <em>explore?</em>
              </h1>
              {temp && (
                <p className="tempNotice">This conversation won’t be saved in your history.</p>
              )}
              {composer}
              {busy && (
                <div className="loading">
                  <LoaderCircle size={17} />
                  {busy}
                </div>
              )}
            </div>
            {foot}
          </section>
        ) : (
          <>
            <div className="thread">
              <div className="turns">
                {doc.turns.map((t, i) => (
                  <article key={i} ref={i === doc.turns.length - 1 ? current : null}>
                    <div className="userBubble">{t.q}</div>
                    <div className="byline">
                      <Sun size={24} />
                      <strong>Lumen</strong>
                      <span>{t.engine}</span>
                    </div>
                    {!!t.queries?.length && (
                      <details className="trail">
                        <summary>
                          <Search size={14} />
                          Searched{' '}
                          {t.queries.length === 1
                            ? 'for ' + t.queries[0]
                            : t.queries.length + ' queries'}
                          <ChevronDown size={13} />
                        </summary>
                        {t.queries.map((s, i) => (
                          <div key={i}>{s}</div>
                        ))}
                      </details>
                    )}
                    <div className="answer">
                      <Markdown
                        remarkPlugins={[gfm]}
                        components={{
                          img: () => null,
                          a: ({ href, children }) => {
                            const n = Number(href?.match(/^#cite-(\d+)$/)?.[1]);
                            return t.sources[n - 1] ? (
                              <button
                                className="cite"
                                title={t.sources[n - 1].title}
                                onClick={() => showSources(t, n - 1)}
                              >
                                {n}
                              </button>
                            ) : href?.startsWith('https://') ? (
                              <a href={href} rel="noreferrer noopener" target="_blank">
                                {children}
                              </a>
                            ) : (
                              <span>{children}</span>
                            );
                          },
                          pre: ({ children }) => (
                            <div className="code">
                              <button
                                onClick={(e) => copy(e.currentTarget.nextElementSibling.innerText)}
                              >
                                <Copy size={14} />
                                Copy
                              </button>
                              <pre>{children}</pre>
                            </div>
                          ),
                        }}
                      >
                        {t.sources.length ? citationLinks(t.answer) : t.answer}
                      </Markdown>
                    </div>
                    {t.notice && <p className="warning">{t.notice}</p>}
                    {t.widgets?.map((html, k) => (
                      <iframe
                        key={k}
                        sandbox="allow-popups allow-popups-to-escape-sandbox"
                        title="Google Search suggestions"
                        srcDoc={html}
                      />
                    ))}
                    {t.engine?.endsWith('excerpts') && i === doc.turns.length - 1 && (
                      <button className="upgrade" onClick={settings}>
                        <BrainCircuit size={15} /> Choose an AI model, then retry for a written
                        answer <ChevronRight size={14} />
                      </button>
                    )}
                    {(t.needsModel || t.engine === 'Model needed') && (
                      <button className="action" onClick={settings}>
                        Choose a model
                      </button>
                    )}
                    {!!t.sources.length && (
                      <button className="sources" onClick={() => showSources(t)}>
                        <Layers3 size={17} />
                        {t.sources.length} {t.sources.length === 1 ? 'source' : 'sources'}
                        <span>{[...new Set(t.sources.map(host))].slice(0, 2).join(' · ')}</span>
                        <ChevronRight size={15} />
                      </button>
                    )}
                    <div className="actions">
                      <Icon name="Copy answer and sources" onClick={() => copy(formatTurn(t))}>
                        <Copy size={16} />
                      </Icon>
                      <Icon
                        name={talk === i ? 'Stop reading' : 'Read aloud'}
                        onClick={() => speak(t, i)}
                      >
                        {talk === i ? <VolumeX size={17} /> : <Volume2 size={17} />}
                      </Icon>
                      <Icon name="Edit question" onClick={() => choose(t.q, t.scope || 'web')}>
                        <PencilLine size={16} />
                      </Icon>
                      {i === doc.turns.length - 1 && (
                        <Icon
                          name="Retry last question"
                          disabled={!!busy}
                          onClick={() => send(t.q, true)}
                        >
                          <RotateCw size={16} />
                        </Icon>
                      )}
                    </div>
                  </article>
                ))}
                {pending && (
                  <article>
                    <div className="userBubble">{pending}</div>
                    <div className="loading">
                      <Sun size={22} />
                      {busy}
                    </div>
                  </article>
                )}
                <div ref={bottom} />
              </div>
            </div>
            <div className="dock">
              {composer}
              {foot}
            </div>
          </>
        )}
      </main>
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
      {['search', 'saved'].includes(modal) && (
        <Modal name={modal === 'search' ? 'Search chats' : 'Saved chats'} onClose={() => B('')}>
          <input
            autoFocus
            type="search"
            placeholder="Search by title"
            value={term}
            onChange={(e) => F(e.target.value)}
          />
          <div className="results">
            {(() => {
              const items = recent.filter(
                (x) =>
                  (modal === 'search' || x.saved) &&
                  x.title.toLowerCase().includes(term.toLowerCase()),
              );
              return items.length ? (
                items.map(chatItem)
              ) : (
                <p>
                  {modal === 'saved'
                    ? 'Use the bookmark above a conversation to save it here.'
                    : 'No matching conversations.'}
                </p>
              );
            })()}
          </div>
        </Modal>
      )}
      {modal === 'explore' && (
        <Modal name="Discover" onClose={() => B('')}>
          <p>Choose a starting question, then edit it or send it as it is.</p>
          <div className="explore">
            {explore.map(([t, q, s]) => (
              <button key={t} onClick={() => choose(q, s)}>
                <small>{t}</small>
                {q}
              </button>
            ))}
          </div>
        </Modal>
      )}
      {modal === 'sources' && (
        <Modal name="Sources" onClose={() => B('')}>
          <div className="references">
            {source.turn.sources.map((s, i) => (
              <details
                key={i}
                open={source.index === i || (source.index === -1 && i === 0)}
                ref={(el) => {
                  if (el && source.index === i)
                    setTimeout(() => el.scrollIntoView({ block: 'nearest' }), 60);
                }}
              >
                <summary>
                  <b>{i + 1}</b>
                  <span>
                    {s.title}
                    <small>
                      {host(s)} {s.date ? ' · ' + s.date : ''}
                      {s.read
                        ? ' · Page text'
                        : s.kind === 'paper'
                          ? ' · Abstract'
                          : s.kind === 'web' && !s.provider?.startsWith('Google Search')
                            ? ' · Search excerpt'
                            : ''}
                    </small>
                  </span>
                  <ChevronDown size={15} />
                </summary>
                <p>{s.text}</p>
                {s.url && (
                  <a rel="noreferrer noopener" target="_blank" href={s.url}>
                    Open source <ExternalLink size={14} />
                  </a>
                )}
                <small>{s.provider}</small>
              </details>
            ))}
          </div>
        </Modal>
      )}
      {modal === 'settings' && (
        <Modal name="Answer engine" onClose={() => !loading && B('')}>
          <p>
            Web, News and Papers use public search providers. Choose a language model for synthesis,
            writing and code.
          </p>
          <div className="engines">
            {Object.entries(modes).map(([k, name], i) => (
              <button
                key={k}
                disabled={loading}
                className={draft.engine === k ? 'choice' : ''}
                onClick={() => {
                  L({ ...draft, engine: k });
                  O('');
                }}
              >
                <span>
                  <strong>{name}</strong>
                  <small>
                    {
                      [
                        'Use browser AI if ready, otherwise show ranked source excerpts.',
                        'Search and read key passages without downloading a model.',
                        'Use a compatible browser’s AI. A model download may be required.',
                        'Download Qwen 2.5 1.5B to this browser. Requires WebGPU and over 1 GB of free space.',
                        'Connect your Google AI account for chat and Google Search.',
                      ][i]
                    }
                  </small>
                </span>
                {draft.engine === k && <Check size={16} />}
              </button>
            ))}
          </div>
          {draft.engine === 'gemini' && (
            <div className="credentials">
              <label>
                Gemini API key
                <input
                  autoComplete="off"
                  type="password"
                  value={draft.key}
                  onChange={(e) => L({ ...draft, key: e.target.value })}
                />
              </label>
              <label>
                Model ID
                <input
                  value={draft.model}
                  onChange={(e) => L({ ...draft, model: e.target.value })}
                />
              </label>
              <small>
                Your key stays in memory until you switch models or reload. Prompts, recent chat
                context and selected excerpts go directly to Google. Its API fees and terms may
                apply.{' '}
                <a href="https://aistudio.google.com/apikey" rel="noreferrer" target="_blank">
                  Google AI Studio
                </a>
              </small>
            </div>
          )}
          {status && <p className="warning">{status}</p>}
          <div className="modalFoot">
            <button className="action" onClick={setEngine} disabled={loading}>
              {loading
                ? 'Preparing…'
                : draft.engine === 'gpu'
                  ? 'Load local model'
                  : 'Use this engine'}
            </button>
          </div>
        </Modal>
      )}
      {modal === 'help' && (
        <Modal name="Using Lumen" onClose={() => B('')}>
          <h3>Ask and verify</h3>
          <p>
            Web searches public indexes. If the server cannot find results your browser may contact
            those indexes directly. Deep research adds more sources. Papers prioritizes abstracts
            and preprints. News looks for recent headlines. Select a citation to read the supporting
            passage or open the source. Indexes can miss relevant results.
          </p>
          <h3>Chat and documents</h3>
          <p>
            Choose a model for free-form chat. Attach up to five PDFs or text files, up to 25 MB
            each. Files mode searches their text on this device. Scans without text need OCR.
            Switching to Web sends your question to search providers.
          </p>
          <h3>Privacy</h3>
          <p>
            Normal chats save questions, answers and cited excerpts. Original files stay in this
            tab. Temporary chats skip history. Your chosen AI or speech provider may process your
            input. Avoid sharing sensitive information.
          </p>
          <p>Enter sends a message. Shift + Enter starts a line. Ctrl + K searches chats.</p>
        </Modal>
      )}
      {modal === 'delete' && (
        <Modal name="Delete this chat?" onClose={() => B('')}>
          <p>This removes the saved conversation and its cited excerpts from your history.</p>
          <div className="modalFoot">
            <button onClick={() => B('')}>Cancel</button>
            <button className="action danger" onClick={remove}>
              Delete chat
            </button>
          </div>
        </Modal>
      )}
      {modal === 'rename' && (
        <Modal name="Rename chat" onClose={() => B('')}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (rename.trim()) {
                save({ ...doc, title: rename.trim() });
                B('');
              }
            }}
          >
            <input autoFocus maxLength={100} value={rename} onChange={(e) => N(e.target.value)} />
            <div className="modalFoot">
              <button className="action" disabled={!rename.trim()}>
                Save
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
