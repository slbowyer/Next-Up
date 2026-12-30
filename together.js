/* Next Up: shared sessions. Only name, status and timer are shared, never tasks. */
(function () {
    // Paste your two values from the Supabase dashboard here.
    var SUPABASE_URL = 'https://hhuvhlsiltvmuiqmtvgo.supabase.co';
    var SUPABASE_KEY = 'sb_publishable_toPQLL3rJjSwmwITNKj5Mg_Y3rZTAqA';
  
    var panel = document.createElement('div');
    panel.className = 'panel';
    panel.innerHTML =
      '<h2>Work together</h2>' +
      '<div id="tgJoin" class="form-grid">' +
        '<input type="text" id="tgName" maxlength="24" placeholder="Your name" aria-label="Your name">' +
        '<input type="text" id="tgCode" maxlength="12" placeholder="Room code (leave blank to start one)" aria-label="Room code">' +
        '<button class="btn btn-primary" id="tgGo">Join session</button>' +
      '</div>' +
      '<div id="tgRoom" style="display:none">' +
        '<p class="data-note" id="tgInfo"></p><div id="tgList"></div>' +
        '<div class="btn-row"><button class="btn btn-outline btn-sm" id="tgCopy">Copy invite link</button>' +
        '<button class="btn btn-outline btn-sm" id="tgLeave">Leave</button></div>' +
      '</div>' +
      '<p class="data-status" id="tgMsg"></p>';
    var decision = document.getElementById('decisionPanel');
    decision.parentNode.insertBefore(panel, decision.nextSibling);
  
    function $(id) { return document.getElementById(id); }
    function say(text, bad) { $('tgMsg').textContent = text; $('tgMsg').className = 'data-status' + (bad ? ' error' : ''); }
  
    var client, channel, me, code, roomStart, ticker;
  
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
        Math.abs((now.endsAt || 0) - (me.endsAt || 0)) > 2000;
      if (!changed && !force) return;
      me = { name: me.name, status: now.status, endsAt: now.endsAt, since: now.since, roomStart: roomStart };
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
      $('tgInfo').textContent = 'Room ' + code + ' · together for ' + clock(Date.now() - roomStart);
      var list = $('tgList');
      list.textContent = '';
      people.forEach(function (p) {
        var label = { idle: 'Between tasks', break: 'On a break', timeup: 'Time’s up' }[p.status];
        if (p.status === 'working') label = p.endsAt > Date.now() ? 'Working · ' + clock(p.endsAt - Date.now()) : 'Time’s up';
        if (p.status === 'overtime') label = 'Still going · ' + clock(Date.now() - p.since);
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
      say('Connecting…');
      channel.subscribe(function (state) {
        if (state === 'SUBSCRIBED') {
          say('');
          $('tgJoin').style.display = 'none';
          $('tgRoom').style.display = 'block';
          publish(true);
          clearInterval(ticker);
          ticker = setInterval(function () { publish(false); draw(); }, 1000);
        } else if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT') {
          say('Connection problem. Check your internet and Supabase values.', true);
        }
      });
    }
  
    function leave() {
      clearInterval(ticker);
      client.removeChannel(channel);
      channel = null;
      $('tgRoom').style.display = 'none';
      $('tgJoin').style.display = '';
      say('');
    }
  
    $('tgGo').onclick = join;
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
  })();