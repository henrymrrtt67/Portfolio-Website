const items = [];
module.exports = {
  findAll: async () => ({ items, total: items.length }),
  findById: async (id) => items.find((i) => i.id === id),
  create: async (data) => { const item = { id: String(Date.now()), ...data }; items.push(item); return item; },
  update: async (id, data) => { const i = items.find((x) => x.id === id); return i && Object.assign(i, data); },
  remove: async (id) => { const idx = items.findIndex((x) => x.id === id); return idx !== -1 && items.splice(idx, 1); },
};

// ---------------------------------------------------------------------------
// Multiple-choice questions
// Each question has exactly 4 answers; `correctAnswerId` marks the right one.
// ---------------------------------------------------------------------------

const questions = [
  {
    id: 'q1',
    question: 'What is the capital of Australia?',
    answers: [
      { id: 'a', text: 'Sydney' },
      { id: 'b', text: 'Canberra' },
      { id: 'c', text: 'Melbourne' },
      { id: 'd', text: 'Perth' },
    ],
    correctAnswerId: 'b',
  },
  {
    id: 'q2',
    question: 'Which HTTP status code means "Not Found"?',
    answers: [
      { id: 'a', text: '200' },
      { id: 'b', text: '301' },
      { id: 'c', text: '404' },
      { id: 'd', text: '500' },
    ],
    correctAnswerId: 'c',
  },
  {
    id: 'q3',
    question: 'Which keyword declares a block-scoped constant in JavaScript?',
    answers: [
      { id: 'a', text: 'var' },
      { id: 'b', text: 'let' },
      { id: 'c', text: 'static' },
      { id: 'd', text: 'const' },
    ],
    correctAnswerId: 'd',
  },
];

/** Fisher–Yates shuffle (returns a new array). */
const shuffle = (arr) => {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

/** Public view of a question: answers shuffled, correct answer stripped. */
const toPublicQuestion = ({ id, question, answers }) => ({
  id,
  question,
  answers: shuffle(answers),
});

/**
 * Picks a random question the player hasn't seen yet.
 * Returns { question, total, remaining } where `question` is null once every
 * question has been asked, and `remaining` counts those left after this one.
 */
module.exports.getRandomQuestion = async (excludeIds = []) => {
  const exclude = new Set(excludeIds);
  const pool = questions.filter((q) => !exclude.has(q.id));
  const total = questions.length;

  if (pool.length === 0) return { question: null, total, remaining: 0 };

  const question = pool[Math.floor(Math.random() * pool.length)];
  return { question: toPublicQuestion(question), total, remaining: pool.length - 1 };
};

/**
 * Returns { correct, correctAnswerId } or null if the question doesn't exist.
 */
module.exports.checkAnswer = async (questionId, answerId) => {
  const question = questions.find((x) => x.id === questionId);
  if (!question) return null;
  return { correct: question.correctAnswerId === answerId, correctAnswerId: question.correctAnswerId };
};
