// TurboDB extension for TurboWarp
// Add it in TurboWarp: Extensions -> Add extension -> Custom -> paste:
//   https://turbodb-web.vercel.app/turbodb.js
(function (Scratch) {
  'use strict';

  if (!Scratch.extensions.unsandboxed) {
    throw new Error('TurboDB must run unsandboxed (load it from its URL in TurboWarp).');
  }

  const ORIGIN = 'https://turbodb-web.vercel.app';
  const PAGE = ORIGIN + '/embed.html';
  const TIMEOUT_MS = 10000;

  const cache = Object.create(null); // key -> last loaded value
  const waiters = new Map();         // requestId -> resolve
  const queue = [];                  // messages waiting for the iframe to load
  let nextRequestId = 1;
  let frame = null;
  let frameReady = false;
  let projectId = '';
  let playerName = '';
  let loggedIn = false;
  let lastOk = true;
  let lastError = '';

  function postRaw(msg) {
    if (frame && frame.contentWindow) frame.contentWindow.postMessage(msg, ORIGIN);
  }

  function send(msg) {
    if (frameReady) postRaw(msg);
    else queue.push(msg);
  }

  function onMessage(event) {
    if (!frame || event.source !== frame.contentWindow || event.origin !== ORIGIN) return;
    const data = event.data;
    if (data === 'Leave') {
      frame.style.display = 'none';
      return;
    }
    if (!data || typeof data !== 'object') return;
    if (data.type === 'name') {
      playerName = data.name || '';
      loggedIn = !!data.loggedIn;
      return;
    }
    if (data.type === 'result') {
      const resolve = waiters.get(data.requestId);
      if (resolve) {
        waiters.delete(data.requestId);
        resolve(data);
      }
    }
  }

  function ensureFrame() {
    if (frame) return frame;
    frame = document.createElement('iframe');
    frame.src = PAGE;
    frame.title = 'TurboDB';
    frame.style.cssText =
      'position:fixed;right:12px;bottom:12px;width:380px;height:340px;' +
      'border:0;z-index:9999;display:none;background:transparent;';
    frame.addEventListener('load', () => {
      frameReady = true;
      if (projectId) postRaw({ type: 'init', projectId });
      postRaw('Name?');
      while (queue.length) postRaw(queue.shift());
    });
    document.body.appendChild(frame);
    window.addEventListener('message', onMessage);
    return frame;
  }

  // Sends a get/set request and resolves with the server reply (or an error after a timeout).
  function request(type, key, value) {
    return new Promise((resolve) => {
      if (!projectId) {
        resolve({ ok: false, error: 'not connected: use "connect to project" first' });
        return;
      }
      ensureFrame();
      const requestId = nextRequestId++;
      const timer = setTimeout(() => {
        waiters.delete(requestId);
        resolve({ ok: false, error: 'timeout' });
      }, TIMEOUT_MS);
      waiters.set(requestId, (res) => {
        clearTimeout(timer);
        resolve(res);
      });
      const msg = { type, key: String(key), requestId };
      if (type === 'set') msg.value = value;
      send(msg);
    });
  }

  function applyResult(res, key) {
    lastOk = !!res.ok;
    lastError = res.ok ? '' : String(res.error || res.message || 'error');
    if (res.ok && 'value' in res) cache[key] = res.value;
  }

  // Turns text from Scratch into a value: JSON objects/arrays become real data, everything else stays as is.
  function parseValue(text) {
    if (typeof text !== 'string') return text;
    const t = text.trim();
    if (t.startsWith('{') || t.startsWith('[')) {
      try { return JSON.parse(t); } catch { /* plain text */ }
    }
    return text;
  }

  function show(value) {
    if (value === undefined || value === null) return '';
    return typeof value === 'object' ? JSON.stringify(value) : value;
  }

  class TurboDB {
    getInfo() {
      return {
        id: 'turbodb',
        name: 'TurboDB',
        color1: '#111111',
        color2: '#e11d2e',
        blocks: [
          {
            opcode: 'connect',
            blockType: Scratch.BlockType.COMMAND,
            text: 'connect to project [ID]',
            arguments: { ID: { type: Scratch.ArgumentType.STRING, defaultValue: '' } },
          },
          { opcode: 'showPanel', blockType: Scratch.BlockType.COMMAND, text: 'show login panel' },
          { opcode: 'hidePanel', blockType: Scratch.BlockType.COMMAND, text: 'hide login panel' },
          { opcode: 'requestName', blockType: Scratch.BlockType.COMMAND, text: 'refresh player info' },
          '---',
          {
            opcode: 'save',
            blockType: Scratch.BlockType.COMMAND,
            text: 'save [KEY] = [VALUE]',
            arguments: {
              KEY: { type: Scratch.ArgumentType.STRING, defaultValue: 'score' },
              VALUE: { type: Scratch.ArgumentType.STRING, defaultValue: '0' },
            },
          },
          {
            opcode: 'load',
            blockType: Scratch.BlockType.COMMAND,
            text: 'load [KEY]',
            arguments: { KEY: { type: Scratch.ArgumentType.STRING, defaultValue: 'score' } },
          },
          {
            opcode: 'loaded',
            blockType: Scratch.BlockType.REPORTER,
            text: 'loaded value of [KEY]',
            arguments: { KEY: { type: Scratch.ArgumentType.STRING, defaultValue: 'score' } },
          },
          '---',
          { opcode: 'playerName', blockType: Scratch.BlockType.REPORTER, text: 'player name' },
          { opcode: 'loggedIn', blockType: Scratch.BlockType.BOOLEAN, text: 'player logged in?' },
          { opcode: 'lastOk', blockType: Scratch.BlockType.BOOLEAN, text: 'last request ok?' },
          { opcode: 'lastError', blockType: Scratch.BlockType.REPORTER, text: 'last error' },
        ],
      };
    }

    connect(args) {
      projectId = String(args.ID).trim();
      ensureFrame();
      frame.style.display = 'block';
      if (frameReady) {
        postRaw({ type: 'init', projectId });
        postRaw('Name?');
      }
    }

    showPanel() {
      ensureFrame();
      frame.style.display = 'block';
    }

    hidePanel() {
      if (frame) frame.style.display = 'none';
    }

    requestName() {
      if (projectId) { ensureFrame(); send('Name?'); }
    }

    save(args) {
      return request('set', args.KEY, parseValue(args.VALUE)).then((res) => applyResult(res, args.KEY));
    }

    load(args) {
      return request('get', args.KEY).then((res) => applyResult(res, args.KEY));
    }

    loaded(args) {
      return show(cache[String(args.KEY)]);
    }

    playerName() {
      return playerName;
    }

    loggedIn() {
      return loggedIn;
    }

    lastOk() {
      return lastOk;
    }

    lastError() {
      return lastError;
    }
  }

  Scratch.extensions.register(new TurboDB());
})(Scratch);
