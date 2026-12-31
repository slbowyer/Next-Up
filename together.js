/* Next Up: shared sessions. Name, status and timer are shared. A task name is sent only when you link it. */
(function () {
    // Paste your two values from the Supabase dashboard here.
    var SUPABASE_URL = 'https://hhuvhlsiltvmuiqmtvgo.supabase.co';
    var SUPABASE_KEY = 'sb_publishable_toPQLL3rJjSwmwITNKj5Mg_Y3rZTAqA';

    var panel = document.createElement('div');
    panel.className = 'panel';
    panel.innerHTML =
      '<div class="tg-head"><h2>Work together</h2><div id="tgHead" style="display:none">' +
    '<button class="btn btn-outline btn-sm" id="tgCopy">Copy invite link</button>' +
    '<button class="btn btn-danger btn-sm" id="tgLeave">Leave</button></div></div>' +
      '<div id="tgJoin" class="form-grid">' +
        '<input type="text" id="tgName" maxlength="24" placeholder="Your name" aria-label="Your name">' +
        '<input type="text" id="tgCode" maxlength="12" placeholder="Room code (leave blank to start one)" aria-label="Room code">' +
        '<button class="btn btn-primary" id="tgGo">Join session</button>' +
      '</div>' +
      '<div id="tgRoom" style="display:none">' +
        '<p class="data-note" id="tgInfo"></p><div id="tgList"></div>' +
        '<div id="tgInvites"></div>' +
      '<div class="form-grid" style="margin:14px 0"><label for="tgMins">Group block (minutes)</label>' +
      '<input type="number" id="tgMins" min="1" max="180" value="25">' +
      '<button class="btn btn-primary" id="tgStart">Start together</button></div>' +
        '<div class="tg-section"><h3>Link a task</h3><select id="tgTask" aria-label="Task to link"></select>' +
        '<div id="tgPeople"></div><button class="btn btn-primary" id="tgLink">Send invite</button></div>' +
        
      '</div>' +
      '<button class="how-it-works-link" id="tgUnlink">Remove all my task links</button>' +
    '<p class="data-status" id="tgMsg"></p>';
    var decision = document.getElementById('decisionPanel');
    decision.parentNode.insertBefore(panel, decision.nextSibling);
  
    function $(id) { return document.getElementById(id); }
    function say(text, bad) { $('tgMsg').textContent = text; $('tgMsg').className = 'data-status' + (bad ? ' error' : ''); }
  
    var client, channel, me, code, roomStart, ticker;
    var myId = Math.random().toString(36).slice(2, 10);
    var links = {}; // link id -> task name
  var partners = {}; // link id -> names of people who accepted
  var STORE = 'nextup.links.v1', missingSince = 0;
  try {
    var saved = JSON.parse(localStorage.getItem(STORE)) || {};
    links = saved.links || {};
    partners = saved.partners || {};
  } catch (e) {}
  function saveLinks() {
    try { localStorage.setItem(STORE, JSON.stringify({ links: links, partners: partners })); } catch (e) {}
  }

  function people() {
    return channel ? Object.values(channel.presenceState()).map(function (v) { return v[v.length - 1]; }) : [];
  }

  // A linked task is only pickable when every partner is here and free.
  window.nextUpAllowed = function (task) {
    var here = people();
    var ok = Object.keys(links).every(function (id) {
      if (links[id] !== task || !partners[id]) return true;
      return partners[id].every(function (name) {
        return here.some(function (p) { return p.name === name && p.status === 'idle' && (p.holds || []).indexOf(id) > -1; });
      });
    });
    if (!ok) say('“' + task + '” is locked until everyone linked is here and free.');
    return ok;
  };

  window.nextUpOnDone = function (task) {
    Object.keys(links).forEach(function (id) {
      if (links[id] === task) send('done', { id: id });
    });
  };

  // Stop my timer if a partner isn't working on the same task.
  function checkPartners() {
    var alone = $('timerDisplay') && activeLinks().some(function (id) {
      return (partners[id] || []).some(function (name) {
        return !people().some(function (p) { return p.name === name && (p.links || []).indexOf(id) > -1; });
      });
    });
    if (!alone) { missingSince = 0; return; }
    missingSince = missingSince || Date.now();
    if (Date.now() - missingSince > 6000) {
      missingSince = 0;
      window.nextUpStop();
      say('Stopped: a linked partner isn’t working on it.', true);
    }
  }

  function unlinkAll() {
    links = {};
    partners = {};
    saveLinks();
    decorate();
    publish(true);
    say('All your links are removed.');
  }

  var style = document.createElement('style');
  style.textContent = [
    '[data-linked]::after{content:"Linked with " attr(data-linked);display:table;margin:6px 0 0;padding:3px 10px;border-radius:99px;background:var(--accent-soft);color:var(--accent);font:600 .75rem/1.4 Inter,system-ui,sans-serif}',
    '.assigned-name[data-linked]::after{margin:10px auto 0}',
    '.tg-section{border-top:1px solid var(--border);margin-top:18px;padding-top:18px;display:grid;gap:12px}',
    '.tg-section h3{margin:0;font:600 1rem Fraunces,serif}',
    '#tgPeople{display:flex;flex-wrap:wrap;gap:8px;font-size:.85rem;color:var(--text-muted)}',
    '#tgPeople label{margin:0;padding:7px 14px;border:1px solid var(--border);border-radius:99px;color:var(--text);cursor:pointer}',
    '#tgPeople label:has(:checked){background:var(--accent-soft);border-color:var(--accent)}',
    '#tgPeople input{position:absolute;opacity:0}',
    '#tgPeople label:has(:checked)::before{content:"✓ ";color:var(--accent)}',
    '#tgPeople label:has(:focus-visible){outline:2px solid var(--accent);outline-offset:2px}',
    '.tg-invite{margin-top:14px;padding:14px;border:1px solid var(--accent);border-radius:10px;background:var(--accent-soft);font-size:.9rem}',
    '.tg-invite span{display:flex;gap:8px;margin-top:10px}',
    '.tg-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:16px}',
    '.tg-head h2{margin:0}',
    '#tgHead{gap:8px}',
    '#tgHead .btn{padding:9px 16px;font-size:.9rem}',
    '#tgLeave{background:rgba(201,80,72,.12)}'
  ].join('');
  document.head.appendChild(style);

  // Label linked tasks without changing their stored names.
  function decorate() {
    saveLinks();
    document.querySelectorAll('.assigned-name, .task-name').forEach(function (el) {
      var names = [];
      Object.keys(links).forEach(function (id) {
        if (links[id] === el.textContent) names = names.concat(partners[id] || []);
      });
      var text = Array.from(new Set(names)).join(', ');
      if (!text) el.removeAttribute('data-linked');
      else if (el.getAttribute('data-linked') !== text) el.setAttribute('data-linked', text);
    });
  }

  function send(event, payload) {
    if (channel) channel.send({ type: 'broadcast', event: event, payload: payload });
  }

  function addPartner(msg) {
    var p = msg.payload;
    if (!links[p.id]) return;
    partners[p.id] = partners[p.id] || [];
    if (partners[p.id].indexOf(p.name) < 0) partners[p.id].push(p.name);
    if (!p.reply) send('accept', { id: p.id, name: me.name, reply: true });
    decorate();
  }

  // When I'm assigned a linked task, my partners get it too.
  window.nextUpOnAssign = function (task, ms) {
    Object.keys(links).forEach(function (id) {
      if (links[id] === task && partners[id]) send('assign', { id: id, ms: ms, from: me.name });
    });
  };

  function joinTask(msg) {
    var p = msg.payload, task = links[p.id];
    if (!task) return;
    var ok = window.nextUpStart(p.ms, task, true);
    say(ok ? p.from + ' started “' + task + '” with you.'
      : p.from + ' started “' + task + '”, but you’re busy or on a break.', !ok);
  }
    var peopleKey = '';
  
    function myTasks() {
      try { return JSON.parse(localStorage.getItem('nextup.tasks.v1')).tasks || []; }
      catch (e) { return []; }
    }
  
    // Link ids for the task I'm on now (ids only, no task names).
    function activeLinks() {
      var title = decision.querySelector('.assigned-name');
      if (!title || !($('timerDisplay') || $('nextStepEdit'))) return [];
      return Object.keys(links).filter(function (id) { return links[id] === title.textContent; });
    }
  
    // Refresh the task and people pickers without losing what's selected.
    function drawPickers(people) {
      var select = $('tgTask'), chosen = select.value;
      var names = myTasks().map(function (t) { return t.name; });
      if (JSON.stringify(names) !== select.dataset.key) {
        select.dataset.key = JSON.stringify(names);
        select.textContent = '';
        names.forEach(function (n) { select.add(new Option(n, n)); });
        if (names.indexOf(chosen) > -1) select.value = chosen;
      }
      var others = people.filter(function (p) { return p.id !== myId; });
      var key = JSON.stringify(others.map(function (p) { return [p.id, p.name]; }));
      if (key === peopleKey) return;
      peopleKey = key;
      var box = $('tgPeople');
      var ticked = Array.from(box.querySelectorAll('input:checked')).map(function (i) { return i.value; });
      box.textContent = others.length ? '' : 'No one else is here yet.';
      others.forEach(function (p) {
        var label = document.createElement('label'), input = document.createElement('input');
        input.type = 'checkbox';
        input.value = p.id;
        input.checked = ticked.indexOf(p.id) > -1;
        label.append(input, ' ' + p.name);
        box.appendChild(label);
      });
    }
  
    function sendLink() {
      var task = $('tgTask').value;
      var to = Array.from($('tgPeople').querySelectorAll('input:checked')).map(function (i) { return i.value; });
      if (!task || !to.length) return say('Pick a task and at least one person.', true);
      var id = Object.keys(links).find(function (k) { return links[k] === task; }) ||
        Math.random().toString(36).slice(2, 10);
      links[id] = task;
      channel.send({ type: 'broadcast', event: 'link', payload: { id: id, task: task, from: me.name, to: to } });
      publish(true);
      say('Invite sent.');
    }
  
    function addCopy(name) {
      if (myTasks().some(function (t) { return t.name === name; })) return true;
      if ($('taskName').value || $('cancelEditBtn').style.display !== 'none') {
        say('Finish or clear the task form first, then accept.', true);
        return false;
      }
      $('taskName').value = name;
      $('addTaskBtn').click(); // uses the form's default settings
      return true;
    }
  
    // People pick one after another, so linked partners can't land on different tasks.
  function startBlock(minutes, who) {
    var turn = Object.keys(channel.presenceState()).length ? Object.values(channel.presenceState())
      .map(function (v) { return v[v.length - 1].id; }).sort().indexOf(myId) : 0;
    setTimeout(function () {
      if (!channel || activeLinks().length) return;
      var ok = window.nextUpStart(minutes * 60000);
      say(ok ? who + ' started a ' + minutes + '-minute block.'
        : who + ' started a block, but you’re busy, on a break or have no tasks waiting.', !ok);
    }, Math.max(0, turn) * 700);
  }

  function startTogether() {
    var minutes = Math.min(180, Math.max(1, parseInt($('tgMins').value, 10) || 25));
    channel.send({ type: 'broadcast', event: 'start', payload: { minutes: minutes, from: me.name } });
    startBlock(minutes, me.name);
  }

  function showInvite(msg) {
      var data = msg.payload;
      if (data.to.indexOf(myId) < 0) return;
      var row = document.createElement('div');
      row.className = 'tg-invite';
    row.textContent = data.from + ' wants to link “' + data.task + '” with you';
      var actions = document.createElement('span');
      ['Accept', 'Decline'].forEach(function (text) {
        var b = document.createElement('button');
        b.className = 'btn btn-sm ' + (text === 'Accept' ? 'btn-primary' : 'btn-outline');
        b.textContent = text;
        b.onclick = function () {
          if (text === 'Accept') {
            if (!addCopy(data.task)) return;
            links[data.id] = data.task;
          partners[data.id] = [data.from];
          send('accept', { id: data.id, name: me.name });
          publish(true);
          decorate();
          }
          row.remove();
        };
        actions.appendChild(b);
      });
      row.appendChild(actions);
      $('tgInvites').appendChild(row);
    }
  
    // Work out my status from what the timer panel is showing.
    function readStatus() {
      var timer = $('timerDisplay');
      if ($('breakDisplay')) return { status: 'break' };
      if ($('nextStepEdit')) return { status: 'timeup' };
      if (!timer) return { status: 'idle' };
      var p = timer.textContent.split(':');
      var ms = (Number(p[0]) * 60 + Number(p[1])) * 1000;
      return $('progressFill')
        ? { status: 'working', endsAt: Date.now() + ms }
        : { status: 'overtime', since: Date.now() - ms };
    }
  
    function publish(force) {
      if (!channel) return;
      var now = readStatus();
      var changed = now.status !== me.status ||
        Math.abs((now.endsAt || 0) - (me.endsAt || 0)) > 2000 ||
        String(activeLinks()) !== String(me.links || []) ||
      String(Object.keys(links)) !== String(me.holds || []);
      if (!changed && !force) return;
      me = { id: myId, holds: Object.keys(links), links: activeLinks(), name: me.name, status: now.status, endsAt: now.endsAt, since: now.since, roomStart: roomStart };
      channel.track(me);
    }
  
    function clock(ms) {
      var s = Math.max(0, Math.ceil(ms / 1000));
      return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    }
  
    function draw() {
      if (!channel) return;
      var people = Object.values(channel.presenceState()).map(function (v) { return v[v.length - 1]; });
      people.forEach(function (p) { if (p.roomStart < roomStart) roomStart = p.roomStart; });
      drawPickers(people);
      $('tgInfo').textContent = 'Room ' + code + ' · together for ' + clock(Date.now() - roomStart);
      var list = $('tgList');
      list.textContent = '';
      people.forEach(function (p) {
        var label = { idle: 'Between tasks', break: 'On a break', timeup: 'Time’s up' }[p.status];
        if (p.status === 'working') label = p.endsAt > Date.now() ? 'Working · ' + clock(p.endsAt - Date.now()) : 'Time’s up';
        if (p.status === 'overtime') label = 'Still going · ' + clock(Date.now() - p.since);
        var shared = p.id !== myId && (p.links || []).find(function (id) { return links[id]; });
        if (shared) label += ' · on “' + links[shared] + '” with you';
        var row = document.createElement('div');
        row.className = 'log-row';
        [p.name, label || ''].forEach(function (text) {
          var span = document.createElement('span');
          span.textContent = text; // textContent keeps other people's input harmless
          row.appendChild(span);
        });
        list.appendChild(row);
      });
    }
  
    function join() {
      var name = $('tgName').value.trim();
      if (!name) return say('Enter your name first.', true);
      if (!window.supabase || SUPABASE_URL.indexOf('YOUR-') > -1) return say('Supabase isn’t set up yet.', true);
      code = $('tgCode').value.trim().toUpperCase() || Math.random().toString(36).slice(2, 8).toUpperCase();
      client = client || window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
      me = { name: name };
      roomStart = Date.now();
      channel = client.channel('nextup-' + code);
      channel.on('presence', { event: 'sync' }, draw);
      channel.on('broadcast', { event: 'link' }, showInvite);
    channel.on('broadcast', { event: 'accept' }, addPartner);
    channel.on('broadcast', { event: 'assign' }, joinTask);
    channel.on('broadcast', { event: 'done' }, function (m) {
      if (links[m.payload.id]) window.nextUpDone(links[m.payload.id]);
    });
    channel.on('broadcast', { event: 'start' }, function (m) { startBlock(m.payload.minutes, m.payload.from); });
      say('Connecting…');
      channel.subscribe(function (state) {
        if (state === 'SUBSCRIBED') {
          say('');
          $('tgJoin').style.display = 'none';
          $('tgRoom').style.display = 'block';
        $('tgHead').style.display = 'flex';
          publish(true);
          clearInterval(ticker);
          ticker = setInterval(function () { publish(false); draw(); checkPartners(); }, 1000);
        } else if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT') {
          say('Connection problem. Check your internet and Supabase values.', true);
        }
      });
    }
  
    function leave() {
      clearInterval(ticker);
      client.removeChannel(channel);
      channel = null;
      if ($('timerDisplay') && activeLinks().length) window.nextUpStop();
    peopleKey = '';
      $('tgInvites').textContent = '';
      $('tgRoom').style.display = 'none';
    $('tgHead').style.display = 'none';
      $('tgJoin').style.display = '';
      say('');
    }
  
    $('tgGo').onclick = join;
    $('tgLink').onclick = sendLink;
  $('tgStart').onclick = startTogether;
  $('tgUnlink').onclick = unlinkAll;
  decorate();
    $('tgLeave').onclick = leave;
    $('tgCopy').onclick = function () {
      var link = location.href.split('#')[0] + '#' + code;
      navigator.clipboard.writeText(link).then(
        function () { say('Link copied.'); },
        function () { say('Copy this link: ' + link); });
    };
    $('tgCode').value = location.hash.slice(1);
    new MutationObserver(function () { publish(false); })
      .observe(decision, { childList: true });
  new MutationObserver(decorate).observe(document.getElementById('taskList'), { childList: true });
  new MutationObserver(decorate).observe(decision, { childList: true, subtree: true });
  })();