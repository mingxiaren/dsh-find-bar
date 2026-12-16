window.__ModuleLoader__.load({
  id: '@mingxiaren/dsh-find-bar',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const NS = 'findBar';
    const HIGHLIGHT = 'dsh-find-bar-match';
    const HIGHLIGHT_ACTIVE = 'dsh-find-bar-active';
    const MAX_MATCHES = 800;
    const SEARCH_DEBOUNCE_MS = 120;
    const BLOCK_SELECTOR = 'p,li,h1,h2,h3,h4,h5,h6,td,th,pre,blockquote,dt,dd,figcaption,summary';

    const zh = {
      placeholder: '在当前页面查找',
      previous: '上一个匹配 (Shift+Enter)',
      next: '下一个匹配 (Enter)',
      close: '关闭 (Esc)',
      noResults: '无结果',
      count: '{current}/{total}',
    };
    const en = {
      placeholder: 'Find in page',
      previous: 'Previous match (Shift+Enter)',
      next: 'Next match (Enter)',
      close: 'Close (Esc)',
      noResults: 'No results',
      count: '{current}/{total}',
    };
    const ja = {
      placeholder: 'ページ内を検索',
      previous: '前の一致 (Shift+Enter)',
      next: '次の一致 (Enter)',
      close: '閉じる (Esc)',
      noResults: '一致なし',
      count: '{current}/{total}',
    };

    function createStore(initial) {
      let state = initial;
      const listeners = new Set();
      return {
        get: () => state,
        set(patch) {
          state = Object.assign({}, state, patch);
          for (const listener of listeners) listener();
        },
        subscribe(listener) {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        },
      };
    }

    function clearHighlights() {
      if (typeof CSS === 'undefined' || CSS.highlights === undefined) return;
      CSS.highlights.delete(HIGHLIGHT);
      CSS.highlights.delete(HIGHLIGHT_ACTIVE);
    }

    function paint(ranges, activeIndex) {
      if (typeof CSS === 'undefined' || CSS.highlights === undefined || typeof Highlight === 'undefined') return;
      CSS.highlights.set(HIGHLIGHT, new Highlight(...ranges));
      if (activeIndex >= 0 && ranges[activeIndex] !== undefined) {
        CSS.highlights.set(HIGHLIGHT_ACTIVE, new Highlight(ranges[activeIndex]));
      } else {
        CSS.highlights.delete(HIGHLIGHT_ACTIVE);
      }
    }

    /** Center the match itself, not its whole block: a long <p> centred wholesale can leave the hit off screen. */
    function scrollToRange(range) {
      const rect = range.getBoundingClientRect();
      const start = range.startContainer;
      let element = start.nodeType === Node.ELEMENT_NODE ? start : start.parentElement;
      let scroller = element;
      while (scroller !== null && scroller !== document.body && scroller !== document.documentElement) {
        const style = getComputedStyle(scroller);
        if (/(auto|scroll)/.test(style.overflowY) && scroller.scrollHeight > scroller.clientHeight + 1) break;
        scroller = scroller.parentElement;
      }
      const centered = (box, viewportHeight) => rect.top - box - (viewportHeight - rect.height) / 2;
      if (scroller === null || scroller === document.body || scroller === document.documentElement) {
        window.scrollBy({ top: centered(0, window.innerHeight), behavior: 'smooth' });
        return;
      }
      if (typeof scroller.scrollBy === 'function') {
        scroller.scrollBy({ top: centered(scroller.getBoundingClientRect().top, scroller.clientHeight), behavior: 'smooth' });
      } else {
        scroller.scrollTop += centered(scroller.getBoundingClientRect().top, scroller.clientHeight);
      }
    }

    function positionAt(group, offset) {
      for (const entry of group.nodes) {
        if (offset < entry.end) return { node: entry.node, offset: Math.max(0, offset - entry.start) };
      }
      const last = group.nodes[group.nodes.length - 1];
      if (last === undefined) return null;
      return { node: last.node, offset: last.node.nodeValue.length };
    }

    function escapeRegExp(text) {
      return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    function isHidden(element) {
      if (element.closest('[hidden]') !== null) return true;
      const style = getComputedStyle(element);
      return style.display === 'none' || style.visibility === 'hidden';
    }

    function collectRanges(query) {
      const ranges = [];
      if (query === '') return ranges;
      let pattern;
      try {
        pattern = new RegExp(escapeRegExp(query), 'giu');
      } catch (error) {
        return ranges;
      }
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          const parent = node.parentElement;
          if (parent === null) return NodeFilter.FILTER_REJECT;
          if (node.nodeValue === null || node.nodeValue.trim() === '') return NodeFilter.FILTER_REJECT;
          const tag = parent.tagName;
          if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'TEXTAREA' || tag === 'OPTION') {
            return NodeFilter.FILTER_REJECT;
          }
          if (parent.closest('[data-dsh-find-bar]') !== null) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        },
      });
      const groups = new Map();
      for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
        const element = node.parentElement;
        if (element === null) continue;
        const block = element.closest(BLOCK_SELECTOR) ?? element;
        let group = groups.get(block);
        if (group === undefined) {
          if (isHidden(block)) continue;
          group = { text: '', nodes: [] };
          groups.set(block, group);
        }
        const start = group.text.length;
        group.text += node.nodeValue;
        group.nodes.push({ node, start, end: start + node.nodeValue.length });
      }
      for (const group of groups.values()) {
        pattern.lastIndex = 0;
        let match = pattern.exec(group.text);
        while (match !== null && ranges.length < MAX_MATCHES) {
          const start = positionAt(group, match.index);
          const end = positionAt(group, match.index + match[0].length);
          if (start !== null && end !== null) {
            const range = document.createRange();
            try {
              range.setStart(start.node, start.offset);
              range.setEnd(end.node, end.offset);
              if (range.getClientRects().length > 0) ranges.push(range);
            } catch (error) {
              /* a stale node during a re-render: skip this match */
            }
          }
          match = pattern.exec(group.text);
        }
        if (ranges.length >= MAX_MATCHES) break;
      }
      return ranges;
    }

    function clamp(value, total) {
      if (total <= 0) return -1;
      if (!Number.isInteger(value) || value < 0) return 0;
      return value >= total ? 0 : value;
    }

    function createFindBar(store, inputRef, t) {
      return function FindBar() {
        const [state, setState] = React.useState(store.get);
        React.useEffect(() => store.subscribe(() => setState(store.get())), []);
        const rangesRef = React.useRef([]);
        const lastKeyRef = React.useRef('');
        const [revision, setRevision] = React.useState(0);

        // The text box is a plain, uncontrolled DOM input: typing and pasting never depend on a React
        // re-render, so no state update can erase what the user typed.
        const elRef = React.useRef(null);
        React.useEffect(() => {
          const element = elRef.current;
          if (element === null) return undefined;
          inputRef.current = element;
          const read = () => store.set({ query: element.value, active: 0 });
          element.addEventListener('input', read);
          element.addEventListener('compositionend', read);
          element.focus({ preventScroll: true });
          element.select();
          return () => {
            element.removeEventListener('input', read);
            element.removeEventListener('compositionend', read);
            if (inputRef.current === element) inputRef.current = null;
          };
        }, [state.open]);

        const onInputKeyDown = (event) => {
          if (event.nativeEvent !== undefined && event.nativeEvent.isComposing === true) return;
          if (event.key === 'Enter') {
            event.preventDefault();
            go(event.shiftKey ? -1 : 1);
          } else if (event.key === 'Escape') {
            event.preventDefault();
            close();
          }
        };

        React.useEffect(() => {
          if (!state.open) {
            rangesRef.current = [];
            lastKeyRef.current = '';
            clearHighlights();
            return undefined;
          }
          const timer = setTimeout(() => {
            const ranges = collectRanges(state.query);
            rangesRef.current = ranges;
            const total = ranges.length;
            const active = clamp(state.active, total);
            paint(ranges, active);
            const key = state.open + '\u0000' + state.query;
            if (key !== lastKeyRef.current) {
              lastKeyRef.current = key;
              if (active >= 0) scrollToRange(ranges[active]);
            }
            if (total !== state.total || active !== state.active) store.set({ total, active });
          }, SEARCH_DEBOUNCE_MS);
          return () => clearTimeout(timer);
        }, [state.open, state.query, revision]);

        // Selection prefill arrives together with `open`; typing is never overwritten afterwards.
        React.useEffect(() => {
          if (!state.open) return;
          const element = inputRef.current;
          if (element === null || element === undefined) return;
          if (element.value !== state.query) {
            element.value = state.query;
            element.select();
          }
        }, [state.open]);

        React.useEffect(() => {
          if (!state.open) return undefined;
          let timer = null;
          const inside = (node) => {
            const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
            return element !== null && element.closest('[data-dsh-find-bar]') !== null;
          };
          const observer = new MutationObserver((records) => {
            for (const record of records) {
              if (!inside(record.target)) {
                if (timer !== null) clearTimeout(timer);
                timer = setTimeout(() => setRevision((value) => value + 1), 350);
                return;
              }
            }
          });
          observer.observe(document.body, { childList: true, subtree: true, characterData: true });
          return () => {
            observer.disconnect();
            if (timer !== null) clearTimeout(timer);
          };
        }, [state.open]);

        const go = (delta) => {
          const ranges = rangesRef.current;
          if (ranges.length === 0) return;
          const base = store.get().active < 0 ? 0 : store.get().active;
          const next = (base + delta + ranges.length) % ranges.length;
          paint(ranges, next);
          store.set({ active: next });
          scrollToRange(ranges[next]);
        };

        const close = () => {
          clearHighlights();
          store.set({ open: false, total: 0, active: -1 });
        };

        if (!state.open) return null;

        let count = '';
        if (state.query !== '') {
          if (state.total === 0) count = t('noResults');
          else {
            const total = state.total >= MAX_MATCHES ? String(MAX_MATCHES) + '+' : String(state.total);
            count = t('count').replace('{current}', String(state.active + 1)).replace('{total}', total);
          }
        }

        const button = (label, title, onClick, disabled) =>
          h('button', {
            type: 'button',
            title,
            'aria-label': title,
            disabled,
            onMouseDown: (event) => event.preventDefault(),
            onClick,
            style: {
              width: '26px',
              height: '26px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: 'none',
              borderRadius: '7px',
              background: 'transparent',
              color: disabled === true ? 'var(--dsw-alias-label-secondary, #999)' : 'var(--dsw-alias-label-primary, #333)',
              cursor: disabled === true ? 'default' : 'pointer',
              fontSize: '14px',
              lineHeight: '1',
              padding: '0',
              opacity: disabled === true ? 0.45 : 1,
            },
          }, label);

        const desktopTitlebar = document.documentElement.hasAttribute('data-windows-titlebar');

        return h('div', {
          'data-dsh-find-bar': '',
          role: 'search',
          'aria-label': t('placeholder'),
          style: {
            position: 'fixed',
            top: 'calc(var(--dsh-frame-top-clearance, 0px) + ' + (desktopTitlebar ? '44px' : '10px') + ')',
            right: '24px',
            zIndex: 10,
            pointerEvents: 'auto',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            padding: '5px 6px 5px 10px',
            borderRadius: '10px',
            background: 'var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-base, #fff))',
            border: '.5px solid var(--dsw-alias-border-l2, rgba(0,0,0,.15))',
            boxShadow: 'var(--dsw-elevation-prominent, 0 8px 28px rgba(0,0,0,.18))',
            color: 'var(--dsw-alias-label-primary, #1a1a1a)',
            fontSize: '13px',
            fontFamily: 'inherit',
            boxSizing: 'border-box',
            WebkitAppRegion: 'no-drag',
          },
        },
        h('input', {
          ref: elRef,
          defaultValue: '',
          type: 'text',
          spellCheck: false,
          autoComplete: 'off',
          placeholder: t('placeholder'),
          'aria-label': t('placeholder'),
          onKeyDown: onInputKeyDown,
          style: {
            width: '210px',
            border: 'none',
            outline: 'none',
            background: 'transparent',
            color: 'inherit',
            fontSize: '13px',
            fontFamily: 'inherit',
            padding: '2px 0',
            WebkitAppRegion: 'no-drag',
            userSelect: 'text',
            cursor: 'text',
          },
        }),
        h('span', {
          'aria-live': 'polite',
          'aria-atomic': 'true',
          style: {
            minWidth: '58px',
            textAlign: 'center',
            color: 'var(--dsw-alias-label-secondary, #666)',
            fontVariantNumeric: 'tabular-nums',
            fontSize: '12px',
            whiteSpace: 'nowrap',
          },
        }, count),
        button('↑', t('previous'), () => go(-1), state.total === 0),
        button('↓', t('next'), () => go(1), state.total === 0),
        button('✕', t('close'), close, false));
      };
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const store = createStore({ open: false, query: '', total: 0, active: -1 });
        const inputRef = { current: null };

        let bound = null;
        try {
          if (ctx.locale !== undefined && typeof ctx.locale.bind === 'function') bound = ctx.locale.bind(NS);
        } catch (error) {
          bound = null;
        }
        const t = (key) => {
          if (typeof bound === 'function') {
            try {
              const value = bound(key);
              if (typeof value === 'string' && value !== key) return value;
            } catch (error) {
              /* fall through to the local dictionary */
            }
          }
          const lang = String(document.documentElement.lang || navigator.language || 'zh').toLowerCase();
          const dict = lang.startsWith('en') ? en : lang.startsWith('ja') ? ja : zh;
          return dict[key] ?? key;
        };

        try {
          if (ctx.locale !== undefined && typeof ctx.locale.register === 'function') {
            ctx.effect(() => ctx.locale.register(NS, { zh, en, ja }), 'find-bar: dictionaries');
          }
        } catch (error) {
          /* a missing locale service only costs the translations */
        }

        ctx.effect(() => {
          const style = document.createElement('style');
          style.textContent =
            '::highlight(' + HIGHLIGHT + '){background-color:rgba(255,196,0,.34);}' +
            '::highlight(' + HIGHLIGHT_ACTIVE + '){background-color:#ffb300;color:#1a1a1a;}';
          document.head.appendChild(style);
          return () => style.remove();
        }, 'find-bar: highlight styles');

        const open = () => {
          const current = store.get();
          if (current.open) {
            const element = inputRef.current;
            if (element !== null && element !== undefined) element.focus({ preventScroll: true });
            return;
          }
          const selection = window.getSelection();
          const selected = selection === null ? '' : selection.toString().trim();
          store.set({ open: true, query: selected !== '' && selected.length <= 120 ? selected : '', active: 0, total: 0 });
        };

        const close = () => {
          if (!store.get().open) return;
          clearHighlights();
          store.set({ open: false, total: 0, active: -1 });
        };

        ctx.effect(() => {
          const onKeyDown = (event) => {
            if (event.defaultPrevented || event.isComposing) return;
            const mod = event.ctrlKey || event.metaKey;
            if (mod && !event.altKey && (event.key === 'f' || event.key === 'F')) {
              const target = event.target;
              if (target instanceof Element && target.closest('[role="dialog"], [aria-modal="true"]') !== null) return;
              event.preventDefault();
              event.stopPropagation();
              open();
              return;
            }
            if (event.key === 'Escape' && store.get().open) {
              const active = document.activeElement;
              const inside = active instanceof Element && active.closest('[data-dsh-find-bar]') !== null;
              if (!inside) return;
              event.preventDefault();
              event.stopPropagation();
              close();
            }
          };
          window.addEventListener('keydown', onKeyDown, true);
          return () => {
            window.removeEventListener('keydown', onKeyDown, true);
            clearHighlights();
          };
        }, 'find-bar: keyboard');

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'find-bar',
          order: 10,
          locale: NS,
        }, createFindBar(store, inputRef, t)));
      },
    };
  },
});
