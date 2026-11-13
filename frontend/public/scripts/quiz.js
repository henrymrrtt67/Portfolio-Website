// Quiz widget: fetches a question with 4 answers and checks the chosen one
// against the API. The correct answer is never sent with the question.
document.addEventListener('DOMContentLoaded', function () {
  var API = '/api/quizzes/questions';

  var questionEl = document.getElementById('quiz-question');
  var answersEl = document.getElementById('quiz-answers');
  var feedbackEl = document.getElementById('quiz-feedback');
  var nextBtn = document.getElementById('quiz-next');
  var scoreEl = document.getElementById('quiz-score-value');
  if (!questionEl || !answersEl) return;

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
    answersEl.hidden = true;
    questionEl.textContent = 'Quiz complete!';
    feedbackEl.textContent = 'You scored ' + score.correct + ' out of ' + total + '.';
    nextBtn.textContent = 'Play again';
    nextBtn.hidden = false;
  }

  function restart() {
    asked = [];
    score = { correct: 0, answered: 0 };
    updateScore();
    loadQuestion();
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
