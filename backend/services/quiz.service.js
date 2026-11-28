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
    question: 'How many mammals lay eggs?',
    answers: [
      { id: 'a', text: '0' },
      { id: 'b', text: '2' },
      { id: 'c', text: '8' },
      { id: 'd', text: '5' },
    ],
    correctAnswerId: 'd',
  },
  {
    id: 'q2',
    question: 'The raven is what type of bird?',
    answers: [
      { id: 'a', text: 'Parrot' },
      { id: 'b', text: 'Corvid' },
      { id: 'c', text: 'Raptor' },
      { id: 'd', text: 'Waterfowl' },
    ],
    correctAnswerId: 'b',
  },
  {
    id: 'q3',
    question: 'What are baby kangaroos the size of at the time of birth?',
    answers: [
      { id: 'a', text: 'Jellybean' },
      { id: 'b', text: 'Pea' },
      { id: 'c', text: 'Pencil' },
      { id: 'd', text: 'Marble' },
    ],
    correctAnswerId: 'a',
  },
  {
    id: 'q4',
    question: 'Which dog was the largest of all time?',
    answers: [
      { id: 'a', text: 'Titan the Great Dane' },
      { id: 'b', text: 'Zeus the Great Dane' },
      { id: 'c', text: 'Zorba the Mastiff' },
      { id: 'd', text: 'Farrell the Irish Wolfhound' },
    ],
    correctAnswerId: 'c',
  },
  {
    id: 'q5',
    question: 'What is the fastest land animal on Earth?',
    answers: [
      { id: 'a', text: 'Cheetah' },
      { id: 'b', text: 'Lion' },
      { id: 'c', text: 'Greyhound' },
      { id: 'd', text: 'Pronghorn' },
    ],
    correctAnswerId: 'a',
  },
  {
    id: 'q6',
    question: 'What is the collective noun for a group of owls?',
    answers: [
      { id: 'a', text: 'A Pod' },
      { id: 'b', text: 'A Murder' },
      { id: 'c', text: 'A Crash' },
      { id: 'd', text: 'A Parliament' },
    ],
    correctAnswerId: 'd',
  },
  {
    id: 'q7',
    question: 'Which mammal is capable of true, sustained flight?',
    answers: [
      { id: 'a', text: 'Flying Squirrel' },
      { id: 'b', text: 'Bat' },
      { id: 'c', text: 'Colugo' },
      { id: 'd', text: 'Sugar Glider' },
    ],
    correctAnswerId: 'b',
  },
  {
    id: 'q8',
    question: 'Which animal is the only marsupial found in North America?',
    answers: [
      { id: 'a', text: 'Opossum' },
      { id: 'b', text: 'Beaver' },
      { id: 'c', text: 'Raccoon' },
      { id: 'd', text: 'Armadillo' },
    ],
    correctAnswerId: 'a',
  },
  {
    id: 'q9',
    question: 'Australia is home to the worlds largest reptile. What is it?',
    answers: [
      { id: 'a', text: 'Frilled Lizard' },
      { id: 'b', text: 'Goanna' },
      { id: 'c', text: 'Saltwater Crocodile' },
      { id: 'd', text: 'Blue-tongued Skink' },
    ],
    correctAnswerId: 'c',
  },
  {
    id: 'q10',
    question: 'Which Caribbean island is famous for its swimming pigs?',
    answers: [
      { id: 'a', text: 'Jamaica' },
      { id: 'b', text: 'Bahamas' },
      { id: 'c', text: 'Barbados' },
      { id: 'd', text: 'St. Lucia' },
    ],
    correctAnswerId: 'b',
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
