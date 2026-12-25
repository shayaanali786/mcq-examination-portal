// Hardcoded Host Credentials
const HOST_USER = "host";
const HOST_PASS = "host123";

// State Management
let currentStudent = null;
let currentQuestionIndex = 0;
let userAnswers = {};
let expiredQuestions = {}; // Tracks questions whose timers have run out
let questionTimerInterval = null;
let questionTimeLeft = 0;
let singleMcqDuration = 30; // Default 30 seconds per question

// LocalStorage Keys
const STORAGE_KEYS = {
  STUDENTS: 'mcq_students',
  QUESTIONS: 'mcq_questions',
  RESULTS: 'mcq_results',
  SETTINGS: 'mcq_settings'
};

// Toggle Password Visibility
function togglePasswordVisibility(inputId, btn) {
  const input = document.getElementById(inputId);
  if (input.type === "password") {
    input.type = "text";
    btn.innerText = "🙈";
  } else {
    input.type = "password";
    btn.innerText = "👁️";
  }
}

// Initialize Storage
function getStorage(key) {
  return JSON.parse(localStorage.getItem(key)) || null;
}

function setStorage(key, data) {
  localStorage.setItem(key, JSON.stringify(data));
}

// --- USB Data Portability (Export & Import) ---
function exportData() {
  const data = {
    students: getStorage(STORAGE_KEYS.STUDENTS) || [],
    questions: getStorage(STORAGE_KEYS.QUESTIONS) || [],
    results: getStorage(STORAGE_KEYS.RESULTS) || [],
    settings: getStorage(STORAGE_KEYS.SETTINGS) || { timePerMcq: 30 }
  };

  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(data, null, 2));
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute("href", dataStr);
  downloadAnchor.setAttribute("download", "mcq_portal_backup.json");
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

function importData(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const backup = JSON.parse(e.target.result);
      if (backup.students) setStorage(STORAGE_KEYS.STUDENTS, backup.students);
      if (backup.questions) setStorage(STORAGE_KEYS.QUESTIONS, backup.questions);
      if (backup.results) setStorage(STORAGE_KEYS.RESULTS, backup.results);
      if (backup.settings) setStorage(STORAGE_KEYS.SETTINGS, backup.settings);
      
      alert('Data imported successfully!');
      renderHostData();
    } catch (err) {
      alert('Invalid backup file format!');
    }
  };
  reader.readAsText(file);
}

// Navigation Helper
function showScreen(screenId) {
  const screens = ['selection-screen', 'host-login-screen', 'student-login-screen', 'host-dashboard', 'exam-screen', 'result-screen'];
  screens.forEach(id => {
    document.getElementById(id).classList.add('hidden');
  });
  document.getElementById(screenId).classList.remove('hidden');
}

// --- Host Authentication & Dashboard ---
function loginHost() {
  const u = document.getElementById('host-user').value.trim();
  const p = document.getElementById('host-pass').value.trim();

  if (u === HOST_USER && p === HOST_PASS) {
    document.getElementById('host-user').value = '';
    document.getElementById('host-pass').value = '';
    showScreen('host-dashboard');
    renderHostData();
  } else {
    alert('Invalid Host Credentials!');
  }
}

function saveSettings() {
  const timeInput = parseInt(document.getElementById('setting-time-per-mcq').value);
  if (isNaN(timeInput) || timeInput < 5) {
    return alert('Please enter a valid time (at least 5 seconds per MCQ).');
  }
  setStorage(STORAGE_KEYS.SETTINGS, { timePerMcq: timeInput });
  alert(`Time setting saved! Each MCQ is now allocated ${timeInput} seconds.`);
}

function addStudent() {
  const nameInput = document.getElementById('new-student-name');
  const passInput = document.getElementById('new-student-pass');
  const username = nameInput.value.trim();
  const password = passInput.value.trim();

  if (!username || !password) return alert('Fill in all student fields!');

  const students = getStorage(STORAGE_KEYS.STUDENTS) || [];
  if (students.some(s => s.username === username)) {
    return alert('Student already exists!');
  }

  students.push({ username, password });
  setStorage(STORAGE_KEYS.STUDENTS, students);
  nameInput.value = '';
  passInput.value = '';
  renderHostData();
}

function deleteStudent(index) {
  let students = getStorage(STORAGE_KEYS.STUDENTS) || [];
  if (confirm(`Are you sure you want to delete student "${students[index].username}"?`)) {
    students.splice(index, 1);
    setStorage(STORAGE_KEYS.STUDENTS, students);
    renderHostData();
  }
}

function deleteQuestion(index) {
  let questions = getStorage(STORAGE_KEYS.QUESTIONS) || [];
  if (confirm(`Are you sure you want to delete question #${index + 1}?`)) {
    questions.splice(index, 1);
    setStorage(STORAGE_KEYS.QUESTIONS, questions);
    renderHostData();
  }
}

function deleteResult(index) {
  let results = getStorage(STORAGE_KEYS.RESULTS) || [];
  if (confirm(`Are you sure you want to delete this result record?`)) {
    results.splice(index, 1);
    setStorage(STORAGE_KEYS.RESULTS, results);
    renderHostData();
  }
}

function clearAllResults() {
  if (confirm('Are you sure you want to clear all student test results?')) {
    localStorage.removeItem(STORAGE_KEYS.RESULTS);
    renderHostData();
  }
}

// --- Direct Text/Word Paste Parser ---
function importPastedMCQs() {
  const text = document.getElementById('mcq-paste-box').value.trim();
  if (!text) {
    return alert('Please paste your MCQs into the box first!');
  }

  const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
  let parsedQuestions = [];
  
  let currentQ = null;
  let currentOptions = [];
  let correctOptIndex = 0;

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];

    if (line.toLowerCase().startsWith('q:') || line.match(/^\d+[\.\)]\s*/)) {
      if (currentQ && currentOptions.length >= 2) {
        parsedQuestions.push({
          question: currentQ,
          options: currentOptions,
          correctAnswer: correctOptIndex
        });
      }
      currentQ = line.replace(/^(q:|\d+[\.\)]\s*)/i, '').trim();
      currentOptions = [];
      correctOptIndex = 0;
    } 
    else if (line.match(/^[a-d][\)\.]\s*/i)) {
      let optText = line.replace(/^[a-d][\)\.]\s*/i, '').trim();
      currentOptions.push(optText);
    } 
    else if (line.toLowerCase().startsWith('correct:') || line.toLowerCase().startsWith('ans:') || line.toLowerCase().startsWith('answer:')) {
      let ansLetter = line.split(':')[1].trim().toUpperCase();
      if (ansLetter.startsWith('A')) correctOptIndex = 0;
      else if (ansLetter.startsWith('B')) correctOptIndex = 1;
      else if (ansLetter.startsWith('C')) correctOptIndex = 2;
      else if (ansLetter.startsWith('D')) correctOptIndex = 3;
    }
  }

  if (currentQ && currentOptions.length >= 2) {
    parsedQuestions.push({
      question: currentQ,
      options: currentOptions,
      correctAnswer: correctOptIndex
    });
  }

  if (parsedQuestions.length === 0) {
    return alert('Could not parse any MCQs. Check format: e.g., Q: ... A) ... B) ... Correct: B');
  }

  let existingQuestions = getStorage(STORAGE_KEYS.QUESTIONS) || [];
  let combinedQuestions = existingQuestions.concat(parsedQuestions);

  setStorage(STORAGE_KEYS.QUESTIONS, combinedQuestions);
  document.getElementById('mcq-paste-box').value = '';
  alert(`Successfully imported ${parsedQuestions.length} MCQs!`);
  renderHostData();
}

function clearQuestionBank() {
  if (confirm('Are you sure you want to clear all questions from the question bank?')) {
    localStorage.removeItem(STORAGE_KEYS.QUESTIONS);
    renderHostData();
  }
}

function renderHostData() {
  const students = getStorage(STORAGE_KEYS.STUDENTS) || [];
  const studentList = document.getElementById('student-list');
  studentList.innerHTML = students.map((s, index) => `
    <li>
      <span>${s.username}</span>
      <button class="btn btn-danger btn-sm" onclick="deleteStudent(${index})">Delete</button>
    </li>
  `).join('') || '<li>No students registered</li>';

  const questions = getStorage(STORAGE_KEYS.QUESTIONS) || [];
  const questionList = document.getElementById('question-list');
  questionList.innerHTML = questions.map((q, index) => `
    <li>
      <span style="max-width: 75%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${index + 1}. ${q.question}</span>
      <button class="btn btn-danger btn-sm" onclick="deleteQuestion(${index})">Delete</button>
    </li>
  `).join('') || '<li>No questions imported yet</li>';

  const results = getStorage(STORAGE_KEYS.RESULTS) || [];
  const resultsTable = document.getElementById('results-table-body');
  resultsTable.innerHTML = results.map((r, index) => `
    <tr>
      <td>${r.username}</td>
      <td>${r.score} / ${r.total}</td>
      <td>${r.percentage}%</td>
      <td><button class="btn btn-danger btn-sm" onclick="deleteResult(${index})">Delete</button></td>
    </tr>
  `).join('') || '<tr><td colspan="4">No results available</td></tr>';

  const settings = getStorage(STORAGE_KEYS.SETTINGS) || { timePerMcq: 30 };
  document.getElementById('setting-time-per-mcq').value = settings.timePerMcq;
}

// --- Student Exam Logic & Per-Question Timer ---
function loginStudent() {
  const u = document.getElementById('student-user').value.trim();
  const p = document.getElementById('student-pass').value.trim();
  const students = getStorage(STORAGE_KEYS.STUDENTS) || [];

  const found = students.find(s => s.username === u && s.password === p);

  if (found) {
    const questions = getStorage(STORAGE_KEYS.QUESTIONS) || [];
    if (questions.length === 0) {
      return alert('No exam questions available yet. Please ask the host to add MCQs.');
    }

    currentStudent = u;
    currentQuestionIndex = 0;
    userAnswers = {};
    expiredQuestions = {}; // Reset expired tracking for new session
    document.getElementById('student-user').value = '';
    document.getElementById('student-pass').value = '';
    document.getElementById('student-welcome').innerText = `Student: ${u}`;
    
    const settings = getStorage(STORAGE_KEYS.SETTINGS) || { timePerMcq: 30 };
    singleMcqDuration = settings.timePerMcq;

    showScreen('exam-screen');
    loadQuestion();
  } else {
    alert('Invalid Student credentials!');
  }
}

function startQuestionTimer() {
  clearInterval(questionTimerInterval);

  // If this question already expired previously, show 00:00 and lock it immediately
  if (expiredQuestions[currentQuestionIndex]) {
    questionTimeLeft = 0;
    updateQuestionTimerDisplay();
    lockCurrentQuestion();
    return;
  }

  questionTimeLeft = singleMcqDuration;
  updateQuestionTimerDisplay();

  questionTimerInterval = setInterval(() => {
    questionTimeLeft--;
    updateQuestionTimerDisplay();

    if (questionTimeLeft <= 0) {
      clearInterval(questionTimerInterval);
      // Mark question as expired/locked out permanently
      expiredQuestions[currentQuestionIndex] = true;
      lockCurrentQuestion();
      // Auto advance to next question smoothly without popup
      autoAdvanceNextQuestion();
    }
  }, 1000);
}

function updateQuestionTimerDisplay() {
  const minutes = Math.floor(questionTimeLeft / 60);
  const seconds = questionTimeLeft % 60;
  const formatted = `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
  
  const badge = document.getElementById('timer-badge');
  if (badge) {
    badge.innerText = `Q.Time: ${formatted}`;
  }

  const bar = document.getElementById('timer-bar');
  if (bar && singleMcqDuration > 0) {
    const percentage = (questionTimeLeft / singleMcqDuration) * 100;
    bar.style.width = `${percentage}%`;
    
    if (percentage < 25) {
      bar.style.backgroundColor = "#DC2626";
    } else if (percentage < 50) {
      bar.style.backgroundColor = "#F59E0B";
    } else {
      bar.style.backgroundColor = "#2563EB";
    }
  }
}

function loadQuestion() {
  const questions = getStorage(STORAGE_KEYS.QUESTIONS) || [];
  const q = questions[currentQuestionIndex];

  document.getElementById('question-counter').innerText = `Question ${currentQuestionIndex + 1} of ${questions.length}`;
  document.getElementById('question-text').innerText = q.question;

  const container = document.getElementById('options-container');
  container.innerHTML = '';

  const isExpired = expiredQuestions[currentQuestionIndex];

  q.options.forEach((opt, idx) => {
    const btn = document.createElement('button');
    btn.className = `option-btn ${userAnswers[currentQuestionIndex] === idx ? 'selected' : ''}`;
    btn.innerText = opt;
    if (isExpired) {
      btn.disabled = true; // Lock options if time already expired for this question
    } else {
      btn.onclick = () => selectOption(idx);
    }
    container.appendChild(btn);
  });

  // Handle visibility of navigation buttons
  document.getElementById('prev-btn').style.visibility = currentQuestionIndex === 0 ? 'hidden' : 'visible';

  if (currentQuestionIndex === questions.length - 1) {
    document.getElementById('next-btn').classList.add('hidden');
    document.getElementById('submit-btn').classList.remove('hidden');
  } else {
    document.getElementById('next-btn').classList.remove('hidden');
    document.getElementById('submit-btn').classList.add('hidden');
  }

  // Start or evaluate the per-question timer
  startQuestionTimer();
}

function lockCurrentQuestion() {
  const container = document.getElementById('options-container');
  const buttons = container.getElementsByClassName('option-btn');
  for (let btn of buttons) {
    btn.disabled = true;
  }
}

function selectOption(idx) {
  if (expiredQuestions[currentQuestionIndex]) return; // Cannot modify if expired
  userAnswers[currentQuestionIndex] = idx;
  loadQuestionOptionsOnly();
}

function loadQuestionOptionsOnly() {
  const questions = getStorage(STORAGE_KEYS.QUESTIONS) || [];
  const q = questions[currentQuestionIndex];
  const container = document.getElementById('options-container');
  container.innerHTML = '';

  const isExpired = expiredQuestions[currentQuestionIndex];

  q.options.forEach((opt, idx) => {
    const btn = document.createElement('button');
    btn.className = `option-btn ${userAnswers[currentQuestionIndex] === idx ? 'selected' : ''}`;
    btn.innerText = opt;
    if (isExpired) {
      btn.disabled = true;
    } else {
      btn.onclick = () => selectOption(idx);
    }
    container.appendChild(btn);
  });
}

function navigateQuestion(step) {
  clearInterval(questionTimerInterval);
  currentQuestionIndex += step;
  loadQuestion();
}

function autoAdvanceNextQuestion() {
  const questions = getStorage(STORAGE_KEYS.QUESTIONS) || [];
  if (currentQuestionIndex < questions.length - 1) {
    currentQuestionIndex++;
    loadQuestion();
  } else {
    // If time ran out on the very last question, auto-submit the exam
    submitExam();
  }
}

function submitExam() {
  clearInterval(questionTimerInterval);
  const questions = getStorage(STORAGE_KEYS.QUESTIONS) || [];
  let score = 0;

  questions.forEach((q, i) => {
    if (userAnswers[i] === q.correctAnswer) {
      score++;
    }
  });

  const total = questions.length;
  const percentage = Math.round((score / total) * 100);

  const results = getStorage(STORAGE_KEYS.RESULTS) || [];
  results.push({
    username: currentStudent,
    score: score,
    total: total,
    percentage: percentage
  });
  setStorage(STORAGE_KEYS.RESULTS, results);

  document.getElementById('res-score').innerText = `${score} / ${total}`;
  document.getElementById('res-percentage').innerText = `${percentage}%`;
  
  const statusElem = document.getElementById('res-status');
  if (percentage >= 50) {
    statusElem.innerText = "PASSED";
    statusElem.style.color = "#16a34a";
  } else {
    statusElem.innerText = "FAILED";
    statusElem.style.color = "#dc2626";
  }

  showScreen('result-screen');
}

function logout() {
  clearInterval(questionTimerInterval);
  currentStudent = null;
  showScreen('selection-screen');
}