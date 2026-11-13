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

    fetch(API + '/random')
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (body) { render(body.data); })
      .catch(function () {
        questionEl.textContent = 'Couldn’t load a question right now.';
        nextBtn.textContent = 'Try again';
        nextBtn.hidden = false;
      });
  }

  function render(q) {
    current = q;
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
        nextBtn.textContent = 'Next question';
        nextBtn.hidden = false;
      })
      .catch(function () {
        feedbackEl.textContent = 'Couldn’t check that answer. Try again.';
        setButtonsDisabled(false);
      });
  }

  nextBtn.addEventListener('click', loadQuestion);
  loadQuestion();
});
