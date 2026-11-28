// Quiz widget: fetches a question with 4 answers and checks the chosen one
// against the API. The correct answer is never sent with the question.
document.addEventListener('DOMContentLoaded', function () {
  // Where the API lives: same site by default, or another server (set at build time)
  var API_BASE = (document.querySelector('meta[name="api-base"]') || {}).content || '';
  var API = API_BASE + '/api/quizzes/questions';

  var questionEl = document.getElementById('quiz-question');
  var answersEl = document.getElementById('quiz-answers');
  var feedbackEl = document.getElementById('quiz-feedback');
  var nextBtn = document.getElementById('quiz-next');
  var scoreEl = document.getElementById('quiz-score-value');
  var box = document.getElementById('quiz-app');
  var scoreBar = document.getElementById('quiz-score');
  if (!questionEl || !answersEl) return;

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // Runs `change` (which alters the box's content) and animates the box's
  // height from its old size to its new one instead of jumping.
  function resizeBox(change) {
    var start = box.offsetHeight;
    change();
    if (reduceMotion.matches) return;

    var end = box.offsetHeight;
    if (start === end) return;

    box.style.height = start + 'px';
    void box.offsetHeight;               // force reflow so the start height sticks
    box.classList.add('is-resizing');
    box.style.height = end + 'px';

    var done = function () {
      clearTimeout(fallback);
      box.removeEventListener('transitionend', onEnd);
      box.classList.remove('is-resizing');
      box.style.height = '';             // back to natural height
    };
    var onEnd = function (e) {
      if (e.target === box && e.propertyName === 'height') done();
    };
    var fallback = setTimeout(done, 700); // in case transitionend never fires
    box.addEventListener('transitionend', onEnd);
  }

  var current = null;
  var asked = [];                       // ids of questions already shown
  var total = 0;
  var remaining = 0;
  var score = { correct: 0, answered: 0 };

  function updateScore() {
    if (scoreEl) scoreEl.textContent = score.correct + ' / ' + score.answered;
  }

  function setButtonsDisabled(disabled) {
    answersEl.querySelectorAll('button').forEach(function (b) { b.disabled = disabled; });
  }

  function loadQuestion() {
    current = null;
    questionEl.textContent = 'Loading question…';
    answersEl.innerHTML = '';
    feedbackEl.textContent = '';
    nextBtn.hidden = true;
    answersEl.hidden = false;

    var url = API + '/random';
    if (asked.length) url += '?exclude=' + asked.map(encodeURIComponent).join(',');

    fetch(url)
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (body) {
        total = body.meta.total;
        remaining = body.meta.remaining;
        if (body.data) render(body.data);
        else finish();
      })
      .catch(function () {
        questionEl.textContent = 'Couldn’t load a question right now.';
        nextBtn.textContent = 'Try again';
        nextBtn.hidden = false;
      });
  }

  function finish() {
    current = null;
    resizeBox(function () {
      answersEl.hidden = true;
      questionEl.textContent = 'Quiz complete!';
      feedbackEl.textContent = 'You scored ' + score.correct + ' out of ' + total + '.';
      nextBtn.textContent = 'Play again';
      nextBtn.hidden = false;
    });
    if (scoreBar) scoreBar.hidden = true;  // final score is shown in the box instead
  }

  function restart() {
    asked = [];
    score = { correct: 0, answered: 0 };
    updateScore();
    if (scoreBar) scoreBar.hidden = false;
    resizeBox(loadQuestion);             // grows back to the answer square
  }

  function render(q) {
    current = q;
    asked.push(q.id);
    questionEl.textContent = q.question;
    q.answers.forEach(function (a) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quiz-answer';
      btn.textContent = a.text;           // textContent avoids injecting HTML
      btn.dataset.answerId = a.id;
      btn.addEventListener('click', function () { choose(btn); });
      answersEl.appendChild(btn);
    });
  }

  function choose(btn) {
    if (!current) return;
    setButtonsDisabled(true);
    feedbackEl.textContent = 'Checking…';

    fetch(API + '/' + encodeURIComponent(current.id) + '/answer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answerId: btn.dataset.answerId }),
    })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (body) {
        var result = body.data;
        score.answered++;
        if (result.correct) score.correct++;
        updateScore();
        btn.classList.add(result.correct ? 'correct' : 'wrong');
        // Highlight the right answer too, if the API reveals it
        if (!result.correct && result.correctAnswerId) {
          var right = answersEl.querySelector('[data-answer-id="' + CSS.escape(result.correctAnswerId) + '"]');
          if (right) right.classList.add('correct');
        }
        feedbackEl.textContent = result.correct ? 'Correct!' : 'Not quite.';
        nextBtn.textContent = remaining > 0 ? 'Next question' : 'See final score';
        nextBtn.hidden = false;
      })
      .catch(function () {
        feedbackEl.textContent = 'Couldn’t check that answer. Try again.';
        setButtonsDisabled(false);
      });
  }

  nextBtn.addEventListener('click', function () {
    // After the final screen the button restarts; otherwise it moves on
    if (!current && answersEl.hidden) restart();
    else loadQuestion();
  });
  loadQuestion();
});
