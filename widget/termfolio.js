/*! termfolio: a coding-agent style terminal for your personal site. MIT License. */
/* Usage:
     <script type="module" src="termfolio.js"></script>
     <term-folio endpoint="https://your-backend.example/api/chat" name="My Agent" owner="Ada Lovelace"></term-folio>
   See the README for every attribute and for the JSON configuration (commands, strings).

   All output is built with DOM nodes and textContent, never innerHTML, because it
   includes model output and visitor input. */

const STRINGS = {
    en: {
        window_title: '[name] - ask about me',
        welcome: 'Welcome to [name]!',
        intro: 'Ask me anything about [owner].',
        placeholder: 'Ask a question, or type / for commands',
        input_label: 'Question for the agent',
        hint: '/help for commands · AI answers can be wrong',
        thinking: 'Thinking',
        interrupt_hint: 'esc to interrupt',
        interrupted: 'Interrupted by user',
        rate_limited: 'Too many questions for now. Please try again later.',
        quota: "Today's question budget for the whole site is used up. Please come back tomorrow.",
        too_long: 'That question is too long (max [max] characters).',
        error: 'Something went wrong. Please try again later.',
        empty: 'No answer came back. Please try rephrasing.',
        unknown_command: 'Unknown command: [cmd]. Type /help for the list.',
        help_title: 'Commands',
        cmd_help: 'Show this list',
        cmd_clear: 'Clear the screen and the conversation',
        help_footer: 'Anything else is sent to the AI as a question.'
    },
    ja: {
        window_title: '[name] - 私について質問する',
        welcome: '[name] へようこそ！',
        intro: '[owner]について、何でも聞いてください。',
        placeholder: '質問を入力、または / でコマンド一覧',
        input_label: 'エージェントへの質問',
        hint: '/help でコマンド一覧 · AI の回答は誤ることがあります',
        thinking: '考え中',
        interrupt_hint: 'esc で中断',
        interrupted: 'ユーザーにより中断されました',
        rate_limited: '質問の回数が上限に達しました。しばらくしてからお試しください。',
        quota: '本日のサイト全体の質問回数が上限に達しました。また明日お越しください。',
        too_long: '質問が長すぎます（最大 [max] 文字）。',
        error: 'エラーが発生しました。しばらくしてからもう一度お試しください。',
        empty: '回答が得られませんでした。言い方を変えてお試しください。',
        unknown_command: '不明なコマンド：[cmd]。/help で一覧を表示します。',
        help_title: 'コマンド',
        cmd_help: 'この一覧を表示',
        cmd_clear: '画面と会話をクリア',
        help_footer: 'それ以外の入力は質問として AI に送信されます。'
    },
    zh: {
        window_title: '[name] - 向我提问',
        welcome: '欢迎使用 [name]！',
        intro: '关于[owner]的任何问题，都可以问我。',
        placeholder: '输入问题，或输入 / 查看命令',
        input_label: '向 agent 提问',
        hint: '/help 查看命令 · AI 的回答可能有误',
        thinking: '思考中',
        interrupt_hint: 'esc 中断',
        interrupted: '已被用户中断',
        rate_limited: '提问次数已达上限，请稍后再试。',
        quota: '今天全站的提问额度已用完，请明天再来。',
        too_long: '问题太长了（最多 [max] 个字符）。',
        error: '出错了，请稍后再试。',
        empty: '没有得到回答，请换个问法试试。',
        unknown_command: '未知命令：[cmd]。输入 /help 查看列表。',
        help_title: '命令',
        cmd_help: '显示此列表',
        cmd_clear: '清空屏幕和对话',
        help_footer: '其他输入会作为问题发送给 AI。'
    }
};

const CSS = `
:host {
    --tf-bg: #0c0c0c;
    --tf-text: #d0d0d0;
    --tf-dim: #8a8a8a;
    --tf-accent: #e08a5b;
    --tf-strong: #ffffff;
    --tf-link: #7fb4ff;
    --tf-error: #ff7b72;
    --tf-tool: #5fb760;
    --tf-font: ui-monospace, "SFMono-Regular", Menlo, Consolas, "Courier New", monospace;
    --tf-font-size: 14px;
    --tf-max-height: 320px;
    display: block;
    text-align: left;
}
:host([hidden]) { display: none; }
*, *::before, *::after { box-sizing: border-box; }
.window { overflow: hidden; border: 1px solid #3a3a3a; border-radius: 8px; background: var(--tf-bg); }
.titlebar {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    padding: 6px 12px; color: var(--tf-dim); background: #1c1c1c; border-bottom: 1px solid #2c2c2c;
    font: 400 13px/1.3 var(--tf-font);
}
.titlebar-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.titlebar-controls { display: none; }
.screen {
    position: relative; padding: 10px 12px 8px; color: var(--tf-text); background: var(--tf-bg);
    font: 400 var(--tf-font-size)/1.55 var(--tf-font); cursor: text; overflow-wrap: anywhere;
}
::selection { color: #000; background: #c0c0c0; }
.log { max-height: 5.5em; overflow-y: auto; overscroll-behavior: contain; scrollbar-color: #555 var(--tf-bg); }
.log:focus-visible { outline: 1px dotted var(--tf-dim); outline-offset: 2px; }
.open .log { max-height: var(--tf-max-height); }
.log > * + * { margin-top: 8px; }
.welcome { display: inline-block; max-width: 100%; padding: 4px 12px; border: 1px solid var(--tf-accent); }
.accent { color: var(--tf-accent); }
.dim { color: var(--tf-dim); }
.user { color: var(--tf-strong); }
.user::before { content: "> "; color: var(--tf-dim); }
/* Only typed questions and model answers keep their line breaks. */
.user, .answer { white-space: pre-wrap; }
/* Tool lines and answers share the "● text" shape of a coding agent's transcript. */
.tool, .answer, .output { display: grid; grid-template-columns: 2ch minmax(0, 1fr); }
.tool::before, .answer::before, .output::before { content: "●"; }
.tool::before { color: var(--tf-tool); }
.output::before { color: var(--tf-accent); }
.answer.is-error, .answer.is-error::before { color: var(--tf-error); }
.tool.is-error::before { color: var(--tf-error); }
.tool-result { color: var(--tf-dim); }
.tool-result.is-error { color: var(--tf-error); }
.status { color: var(--tf-accent); }
.status .dim { margin-left: 1ch; }
a, a:visited { color: var(--tf-link); }
strong { color: var(--tf-strong); font-weight: 700; }
code { color: var(--tf-accent); font: inherit; }
.table { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 0 2ch; }
.prompt { display: flex; align-items: center; gap: 1ch; margin: 10px 0 0; padding: 5px 10px; border: 1px solid #5a5a5a; }
.prompt:focus-within { border-color: var(--tf-text); }
.input {
    flex: 1 1 auto; min-width: 0; padding: 0; color: var(--tf-strong); background: transparent;
    border: 0; outline: 0; font: inherit; caret-color: var(--tf-accent);
}
.input::placeholder { color: #6e6e6e; opacity: 1; }
.hint { margin-top: 4px; padding: 0 2px; font-size: 0.93em; }
.menu { list-style: none; margin: 8px 0 0; padding: 0; }
.menu li { display: grid; grid-template-columns: 14ch minmax(0, 1fr); padding: 0 10px; color: var(--tf-dim); cursor: pointer; }
.menu li[aria-selected="true"] { color: var(--tf-accent); }

/* theme="win98": a Windows 9x "MS-DOS Prompt" window around the same terminal. */
:host([theme="win98"]) .window {
    padding: 3px; border: 2px solid; border-color: #fff #111 #111 #fff; border-radius: 0; background: #c0c0c0;
    box-shadow: inset -1px -1px #808080, inset 1px 1px #dfdfdf;
}
:host([theme="win98"]) .titlebar {
    padding: 3px 4px 3px 8px; color: #fff; background: linear-gradient(90deg, #000080, #1084d0); border: 0;
    font-family: inherit; font-size: 1em; font-weight: 700; line-height: 1.3;
}
:host([theme="win98"]) .titlebar-controls { display: flex; gap: 2px; flex: 0 0 auto; }
:host([theme="win98"]) .titlebar-controls span {
    display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 18px;
    color: #111; background: #c0c0c0; border: 1px solid; border-color: #fff #111 #111 #fff;
    box-shadow: inset -1px -1px #808080; font: 400 12px/1 var(--tf-font);
}
:host([theme="win98"]) .screen { margin-top: 3px; border: 2px solid; border-color: #808080 #fff #fff #808080; }

@media (max-width: 767px) {
    .screen { padding: 8px 8px 6px; font-size: calc(var(--tf-font-size) - 1px); }
    .menu li { grid-template-columns: 12ch minmax(0, 1fr); }
}
/* 16px keeps iOS from zooming the page when the input gets focus. */
@media (pointer: coarse) { .input { font-size: 16px; } }
@media print { :host { display: none; } }
`;

// **bold**, `code`, [text](url), bare URLs. Links are limited to http(s) and mailto.
const INLINE = /\*\*([^*\n]+)\*\*|`([^`\n]+)`|\[([^\]\n]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)|(https?:\/\/[^\s<>"')\]]+)/g;
const SAFE_URL = /^(https?:\/\/|mailto:|\/(?!\/)|#)/i;
// The backend accepts at most 20 messages, the last one being the new question.
const MAX_HISTORY = 18;
const SPINNER = ['✻', '✽', '✶', '✳', '✢', '·'];

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
}

function link(text, url) {
    if (!SAFE_URL.test(url)) return el('span', null, text);
    const a = el('a', null, text);
    a.href = url;
    if (/^https?:/i.test(url)) {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
    }
    return a;
}

function renderInline(parent, text) {
    let last = 0;
    let match;
    INLINE.lastIndex = 0;
    while ((match = INLINE.exec(text))) {
        if (match.index > last) parent.append(text.slice(last, match.index));
        if (match[1] != null) parent.append(el('strong', null, match[1]));
        else if (match[2] != null) parent.append(el('code', null, match[2]));
        else if (match[3] != null) parent.append(link(match[3], match[4]));
        else {
            // Sentence punctuation right after a bare URL is not part of it.
            const url = match[5].replace(/[.,;:!?。、，]+$/, '');
            parent.append(link(url, url));
            INLINE.lastIndex = match.index + url.length;
        }
        last = INLINE.lastIndex;
    }
    if (last < text.length) parent.append(text.slice(last));
}

function renderMarkdown(parent, text) {
    parent.textContent = '';
    text.split('\n').forEach((line, i) => {
        if (i > 0) parent.append('\n');
        renderInline(parent, line.replace(/^(\s*)[-*]\s+/, '$1• ').replace(/^#+\s+/, ''));
    });
}

// Reads the backend's event stream, calling onText for each piece of the answer and
// onTool for each tool event. Resolves with an error code, or null when the stream
// ended normally.
async function readStream(response, onText, onTool) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let error = null;
    const handle = (line) => {
        if (!line.startsWith('data:')) return;
        const payload = line.slice(5).trim();
        if (payload === '[DONE]') return;
        let event;
        try { event = JSON.parse(payload); } catch { return; }
        if (event.error) error = event.error;
        else if (event.tool) onTool(event.tool);
        else if (event.text) onText(event.text);
    };
    for (;;) {
        const { value, done } = await reader.read();
        buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
        const lines = buffer.split('\n');
        buffer = lines.pop();
        lines.forEach(handle);
        if (done) break;
    }
    handle(buffer);
    return error;
}

class TermFolio extends HTMLElement {
    connectedCallback() {
        if (this.shadowRoot) return;
        const config = this.readConfig();
        const lang = this.getAttribute('lang') || this.closest('[lang]')?.lang || document.documentElement.lang || 'en';
        this.lang = lang;
        this.endpoint = this.getAttribute('endpoint') || '';
        this.maxInput = Number(this.getAttribute('max-input')) || 500;
        const name = this.getAttribute('name') || 'termfolio';
        const owner = this.getAttribute('owner') || '';
        this.S = { ...STRINGS.en, ...(STRINGS[lang.toLowerCase().split('-')[0]] || {}), ...(config.strings || {}) };
        const fill = (text) => text.replace('[name]', name).replace('[owner]', owner);

        this.messages = [];      // conversation sent to the backend: {role, text}
        this.inputHistory = [];  // what the visitor typed, for the arrow keys
        this.historyIndex = -1;
        this.draft = '';
        this.controller = null;  // AbortController of the request in flight
        this.menuIndex = 0;
        this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.commands = [
            { name: '/help', description: this.S.cmd_help, run: () => this.showHelp() },
            ...(config.commands || []).filter((c) => c && typeof c.name === 'string' && c.name.startsWith('/')),
            { name: '/clear', description: this.S.cmd_clear, run: () => this.clear() }
        ];

        const root = this.attachShadow({ mode: 'open' });
        root.append(el('style', null, CSS));
        this.window = el('div', 'window');
        const titlebar = el('div', 'titlebar');
        titlebar.append(el('span', 'titlebar-text', fill(this.S.window_title)));
        const controls = el('span', 'titlebar-controls');
        controls.setAttribute('aria-hidden', 'true');
        controls.append(el('span', null, '_'), el('span', null, '□'), el('span', null, '×'));
        titlebar.append(controls);

        this.screen = el('div', 'screen');
        this.log = el('div', 'log');
        this.log.setAttribute('role', 'log');
        this.log.setAttribute('aria-live', 'polite');
        this.log.tabIndex = 0;
        this.welcome = el('div', 'welcome');
        const first = el('div');
        first.append(el('span', 'accent', '✻'), ' ' + fill(this.S.welcome));
        this.welcome.append(first, el('div', 'dim', fill(this.getAttribute('intro') || this.S.intro)));
        this.log.append(this.welcome.cloneNode(true));

        this.menu = el('ul', 'menu');
        this.menu.setAttribute('role', 'listbox');
        this.menu.hidden = true;

        this.form = el('form', 'prompt');
        this.form.autocomplete = 'off';
        const mark = el('span', 'dim', '>');
        mark.setAttribute('aria-hidden', 'true');
        this.input = el('input', 'input');
        this.input.type = 'text';
        this.input.maxLength = this.maxInput;
        this.input.enterKeyHint = 'send';
        this.input.autocapitalize = 'off';
        this.input.spellcheck = false;
        this.input.placeholder = this.S.placeholder;
        this.input.setAttribute('aria-label', this.S.input_label);
        this.form.append(mark, this.input);

        this.screen.append(this.log, this.menu, this.form, el('div', 'hint dim', this.S.hint));
        this.window.append(titlebar, this.screen);
        root.append(this.window);
        this.bind();
    }

    // Configuration that does not fit in attributes lives in a child
    // <script type="application/json">: {"commands": [...], "strings": {...}}.
    readConfig() {
        const script = this.querySelector('script[type="application/json"]');
        if (!script) return {};
        try {
            return JSON.parse(script.textContent) || {};
        } catch (error) {
            console.error('term-folio: invalid JSON configuration', error);
            return {};
        }
    }

    append(node) {
        this.log.append(node);
        this.scrollToEnd();
        return node;
    }

    scrollToEnd() {
        this.log.scrollTop = this.log.scrollHeight;
    }

    open() {
        this.window.classList.add('open');
    }

    /* ---- Local commands ---- */

    output() {
        const row = el('div', 'output');
        const body = el('div');
        row.append(body);
        this.append(row);
        return body;
    }

    table(body, rows) {
        const grid = el('div', 'table');
        rows.forEach((row) => grid.append(row[0], row[1]));
        body.append(grid);
    }

    showHelp() {
        const body = this.output();
        body.append(el('div', null, this.S.help_title));
        this.table(body, this.commands.map((c) => [el('span', 'accent', c.name), el('span', null, c.description || '')]));
        body.append(el('div', 'dim', this.S.help_footer));
    }

    // A command with `links` prints them as they are: contact details should
    // not be paraphrased by a model.
    showLinks(links) {
        this.table(this.output(), links.map((item) => [
            el('span', 'dim', item.label || ''),
            item.url ? link(item.text || item.url, item.url) : el('span', null, item.text || '')
        ]));
    }

    clear() {
        if (this.controller) this.controller.abort();
        this.messages = [];
        this.log.textContent = '';
        this.log.append(this.welcome.cloneNode(true));
    }

    /* ---- Slash-command menu ---- */

    menuMatches() {
        const value = this.input.value;
        if (value[0] !== '/' || /\s/.test(value)) return [];
        return this.commands.filter((c) => c.name.startsWith(value));
    }

    updateMenu() {
        const matches = this.menuMatches();
        this.menu.textContent = '';
        this.menu.hidden = matches.length === 0;
        if (this.menuIndex >= matches.length) this.menuIndex = 0;
        matches.forEach((command, i) => {
            const item = el('li');
            item.setAttribute('role', 'option');
            item.setAttribute('aria-selected', String(i === this.menuIndex));
            item.append(el('span', null, command.name), el('span', null, command.description || ''));
            // mousedown, not click: a click would first blur the input.
            item.addEventListener('mousedown', (event) => {
                event.preventDefault();
                this.input.value = command.name;
                this.submit();
            });
            this.menu.append(item);
        });
    }

    /* ---- Asking the backend ---- */

    status() {
        const row = el('div', 'status');
        const mark = el('span', null, SPINNER[0]);
        row.append(mark, ' ' + this.S.thinking + '…', el('span', 'dim', '(' + this.S.interrupt_hint + ')'));
        this.append(row);
        let frame = 0;
        const timer = this.reducedMotion ? null : setInterval(() => {
            frame = (frame + 1) % SPINNER.length;
            mark.textContent = SPINNER[frame];
        }, 140);
        return {
            row,
            remove() {
                clearInterval(timer);
                row.remove();
            }
        };
    }

    async ask(question) {
        // Marks where this exchange starts, to tell whether /clear wiped it meanwhile.
        const questionRow = this.log.lastElementChild;
        const status = this.status();
        const removeStatus = status.remove;
        const row = el('div', 'answer');
        const body = el('div');
        row.append(body);
        let answer = '';
        const request = new AbortController();
        this.controller = request;
        const show = () => {
            if (!row.parentNode) {
                removeStatus();
                this.append(row);
            }
        };
        // One "● name(argument)" line per tool the model decided to call, with the
        // outcome underneath once it is back. They stay above the spinner.
        const toolRows = new Map();
        const onTool = (tool) => {
            if (tool.status === 'running') {
                const toolRow = el('div', 'tool');
                const toolBody = el('div');
                const arg = Object.values(tool.args || {})[0];
                toolBody.append(el('span', null, `${tool.name}(${arg == null ? '' : String(arg).slice(0, 120)})`));
                toolRow.append(toolBody);
                toolRows.set(tool.id, toolBody);
                if (status.row.parentNode) status.row.before(toolRow);
                else if (row.parentNode) row.before(toolRow);
                else this.log.append(toolRow);
            } else if (toolRows.has(tool.id)) {
                const result = el('div', tool.status === 'error' ? 'tool-result is-error' : 'tool-result', '⎿ ' + (tool.summary || tool.status));
                toolRows.get(tool.id).append(result);
                if (tool.status === 'error') toolRows.get(tool.id).parentNode.classList.add('is-error');
            }
            this.scrollToEnd();
        };
        const fail = (code) => {
            show();
            row.classList.add('is-error');
            body.textContent = this.S[code] || this.S.error;
            this.scrollToEnd();
        };

        try {
            const response = await fetch(this.endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    lang: this.lang,
                    messages: this.messages.slice(-MAX_HISTORY).concat([{ role: 'user', text: question }])
                }),
                signal: request.signal
            });
            let error;
            if (response.ok) {
                error = await readStream(response, (text) => {
                    answer += text;
                    show();
                    renderMarkdown(body, answer);
                    this.scrollToEnd();
                }, onTool);
            } else {
                error = (await response.json().catch(() => ({}))).error || 'error';
            }
            if (answer) {
                this.messages.push({ role: 'user', text: question }, { role: 'assistant', text: answer.slice(0, 4000) });
            } else fail(error || 'empty');
        } catch (error) {
            if (error && error.name === 'AbortError') {
                // Nothing to add if /clear wiped the screen in the meantime. Otherwise a
                // partial answer stays visible but out of the history, which must alternate.
                if (this.log.contains(questionRow)) this.append(el('div', 'dim', '⎿ ' + this.S.interrupted));
            } else fail('error');
        } finally {
            removeStatus();
            if (this.controller === request) this.controller = null;
        }
    }

    /* ---- Input handling ---- */

    submit() {
        const value = this.input.value.trim();
        if (!value || this.controller) return;
        this.input.value = '';
        this.menuIndex = 0;
        this.updateMenu();
        this.open();
        this.inputHistory.push(value);
        this.historyIndex = -1;

        if (value[0] === '/') {
            const command = this.commands.find((c) => c.name === value.toLowerCase());
            if (command && command.name === '/clear') return this.clear();
            this.append(el('div', 'user', value));
            if (!command) this.append(el('div', 'dim', this.S.unknown_command.replace('[cmd]', value)));
            else if (command.run) command.run();
            else if (Array.isArray(command.links)) this.showLinks(command.links);
            // A command with a prompt is a question in disguise: the model writes the answer.
            else if (typeof command.prompt === 'string') this.ask(command.prompt.slice(0, this.maxInput));
            this.scrollToEnd();
            return;
        }
        this.append(el('div', 'user', value));
        if (Array.from(value).length > this.maxInput) {
            this.append(el('div', 'dim', this.S.too_long.replace('[max]', this.maxInput)));
            return;
        }
        this.ask(value);
    }

    recall(step) {
        if (!this.inputHistory.length) return;
        if (this.historyIndex === -1) {
            if (step > 0) return;
            this.draft = this.input.value;
            this.historyIndex = this.inputHistory.length;
        }
        this.historyIndex += step;
        if (this.historyIndex >= this.inputHistory.length) {
            this.historyIndex = -1;
            this.input.value = this.draft;
        } else {
            this.historyIndex = Math.max(0, this.historyIndex);
            this.input.value = this.inputHistory[this.historyIndex];
        }
        this.updateMenu();
    }

    bind() {
        const input = this.input;
        this.form.addEventListener('submit', (event) => {
            event.preventDefault();
            this.submit();
        });
        input.addEventListener('input', () => {
            this.menuIndex = 0;
            this.updateMenu();
        });
        input.addEventListener('keydown', (event) => {
            // Keys pressed while an IME is composing (Japanese, Chinese) belong to the IME.
            if (event.isComposing || event.keyCode === 229) return;
            const matches = this.menuMatches();
            if (event.key === 'Escape') {
                if (this.controller) this.controller.abort();
                else if (matches.length) { input.value = ''; this.updateMenu(); }
                return;
            }
            if (matches.length) {
                if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                    event.preventDefault();
                    this.menuIndex = (this.menuIndex + (event.key === 'ArrowDown' ? 1 : matches.length - 1)) % matches.length;
                    this.updateMenu();
                } else if (event.key === 'Tab' || event.key === 'Enter') {
                    event.preventDefault();
                    input.value = matches[this.menuIndex].name;
                    if (event.key === 'Enter') this.submit();
                    else this.updateMenu();
                }
                return;
            }
            if (event.key === 'ArrowUp') { event.preventDefault(); this.recall(-1); }
            else if (event.key === 'ArrowDown') { event.preventDefault(); this.recall(1); }
        });
        input.addEventListener('focus', () => {
            this.open();
            this.updateMenu();
        });
        input.addEventListener('blur', () => { this.menu.hidden = true; });
        // Clicking anywhere in the terminal focuses the prompt, unless text is being selected.
        this.screen.addEventListener('click', (event) => {
            if (event.target.closest('a, li, input')) return;
            if (String(window.getSelection())) return;
            input.focus({ preventScroll: true });
        });
    }
}

if (!customElements.get('term-folio')) customElements.define('term-folio', TermFolio);
