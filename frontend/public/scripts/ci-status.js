// CI status pills on the project cards: shows the latest GitHub Actions run for
// each project, fetched through the backend (/api/ci), which caches GitHub's answer.
// Projects that allow it also get a "Run the tests" button that starts a new run.
document.addEventListener('DOMContentLoaded', function () {
  // Where the API lives: same site by default, or another server (set at build time)
  var API_BASE = (document.querySelector('meta[name="api-base"]') || {}).content || '';
  var pills = document.querySelectorAll('[data-ci]');
  if (!pills.length) return;

  var LABELS = {
    passing: 'Build passing',
    failing: 'Build failing',
    running: 'Build running',
    unknown: 'Build status unavailable',
  };
  var ERRORS = {
    409: 'A build is already running.',
    429: 'A build was started recently. Try again in a few minutes.',
    502: 'GitHub didn’t start the build. Try again later.',
    503: 'Running builds from the site isn’t available right now.',
  };
  var SLOW_MS = 2 * 60 * 1000;   // normal refresh
  var FAST_MS = 15 * 1000;       // while a build is running
  var relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  var latest = {};               // project -> last status from the API
  var timer = null;

  // "5 minutes ago", "yesterday", "3 days ago"
  function timeAgo(iso) {
    var seconds = (new Date(iso).getTime() - Date.now()) / 1000;
    if (!isFinite(seconds)) return '';
    var units = [['day', 86400], ['hour', 3600], ['minute', 60]];
    for (var i = 0; i < units.length; i++) {
      if (Math.abs(seconds) >= units[i][1]) {
        return relative.format(Math.round(seconds / units[i][1]), units[i][0]);
      }
    }
    return 'just now';
  }

  function find(attr, project) {
    return document.querySelector('[' + attr + '="' + project + '"]');
  }

  function renderPill(pill, status) {
    var state = LABELS[status.state] ? status.state : 'unknown';
    pill.className = 'ci ci--' + state;
    if (/^https:\/\/github\.com\//.test(status.url)) pill.href = status.url;
    pill.title = 'Latest GitHub Actions run on the main branch';
    pill.textContent = '';

    var dot = document.createElement('span');
    dot.className = 'ci-dot';
    dot.setAttribute('aria-hidden', 'true');
    pill.appendChild(dot);
    pill.appendChild(document.createTextNode(LABELS[state]));

    if (status.updatedAt && state !== 'unknown') {
      var time = document.createElement('time');
      time.className = 'ci-time';
      time.dateTime = status.updatedAt;
      time.textContent = timeAgo(status.updatedAt);
      pill.appendChild(time);
    }
    pill.hidden = false;
  }

  function renderButton(status) {
    var button = find('data-ci-run', status.project);
    if (!button) return;
    if (!status.canRun) { button.hidden = true; return; }

    var waitMs = status.nextRunAt ? new Date(status.nextRunAt).getTime() - Date.now() : 0;
    if (status.state === 'running') {
      button.disabled = true;
      button.textContent = 'Tests running…';
    } else if (waitMs > 0) {
      button.disabled = true;
      button.textContent = 'Run again in ' + Math.ceil(waitMs / 60000) + ' min';
    } else {
      button.disabled = false;
      button.textContent = 'Run the tests';
    }
    button.hidden = false;
  }

  function render(status) {
    latest[status.project] = status;
    var pill = find('data-ci', status.project);
    if (pill) renderPill(pill, status);
    renderButton(status);
  }

  // Refresh faster while anything is running, so visitors see it finish
  function schedule() {
    clearTimeout(timer);
    var running = Object.keys(latest).some(function (p) { return latest[p].state === 'running'; });
    timer = setTimeout(function () {
      if (document.hidden) schedule();
      else load();
    }, running ? FAST_MS : SLOW_MS);
  }

  function load() {
    fetch(API_BASE + '/api/ci')
      .then(function (res) { return res.ok ? res.json() : Promise.reject(res.status); })
      .then(function (body) { (body.data || []).forEach(render); })
      .catch(function () {
        // Leave the pills hidden: the cards read fine without them
      })
      .then(schedule);
  }

  function setMessage(project, text) {
    var msg = find('data-ci-msg', project);
    if (msg) msg.textContent = text;
  }

  document.querySelectorAll('[data-ci-run]').forEach(function (button) {
    button.addEventListener('click', function () {
      var project = button.dataset.ciRun;
      button.disabled = true;
      button.textContent = 'Starting…';
      setMessage(project, '');

      fetch(API_BASE + '/api/ci/' + encodeURIComponent(project) + '/run', {
        method: 'POST',
        headers: { 'X-Requested-With': 'portfolio' },
      })
        .then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (body) {
            if (res.status === 202 && body.data) {
              render(body.data);
              setMessage(project, 'Started. The contract tests take about a minute on GitHub.');
              schedule();
            } else {
              setMessage(project, ERRORS[res.status] || 'Couldn’t start the build. Try again later.');
              load();
            }
          });
        })
        .catch(function () {
          setMessage(project, 'Couldn’t reach the server. Try again later.');
          if (latest[project]) renderButton(latest[project]);
        });
    });
  });

  load();
});
