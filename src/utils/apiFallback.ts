import { Question, StudentLog } from '../types';
import { defaultQuestions } from './defaultQuestions';

// Initial dummy logs for offline mode visual display
const seedStudentLogs: StudentLog[] = [
  {
    id: 'log_1',
    name: 'Nguyễn Văn An',
    className: '6A1',
    score: 220,
    completed: true,
    timeTakenMinutes: 12.5,
    itemsCollectedCount: 22,
    wrongCountAtStation: { 3: 1, 8: 1, 14: 2, 21: 1 },
    timestamp: new Date(Date.now() - 3600000 * 2).toISOString(),
  },
  {
    id: 'log_2',
    name: 'Phạm Thị Bình',
    className: '6A1',
    score: 200,
    completed: true,
    timeTakenMinutes: 16.2,
    itemsCollectedCount: 18,
    wrongCountAtStation: { 10: 2, 13: 1, 19: 2, 22: 3 },
    timestamp: new Date(Date.now() - 3600000 * 1.5).toISOString(),
  },
  {
    id: 'log_3',
    name: 'Lê Hoàng Long',
    className: '6A2',
    score: 150,
    completed: false,
    timeTakenMinutes: 8.4,
    itemsCollectedCount: 12,
    wrongCountAtStation: { 5: 1, 12: 3, 13: 2 },
    timestamp: new Date(Date.now() - 1800000).toISOString(),
  },
  {
    id: 'log_4',
    name: 'Trần Minh Quân',
    className: '6A1',
    score: 220,
    completed: true,
    timeTakenMinutes: 10.1,
    itemsCollectedCount: 22,
    wrongCountAtStation: { 19: 1 },
    timestamp: new Date(Date.now() - 900000).toISOString(),
  }
];

function getHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const apiKey = localStorage.getItem('gemini_api_key');
  const model = localStorage.getItem('gemini_selected_model');
  if (apiKey) headers['x-gemini-api-key'] = apiKey;
  if (model) headers['x-gemini-model'] = model;
  return headers;
}

/**
 * Get the current questions bank, game status, and time limit.
 * Falls back to localStorage if the server is offline or not deployed.
 */
export async function getQuestionsApi(): Promise<{
  questions: Question[];
  isGameActive: boolean;
  gameTimeLimit: number;
  isOffline: boolean;
}> {
  try {
    const response = await fetch('/api/questions', { headers: getHeaders() });
    if (response.ok) {
      const data = await response.json();
      return {
        questions: data.questions || defaultQuestions,
        isGameActive: !!data.isGameActive,
        gameTimeLimit: typeof data.gameTimeLimit === 'number' ? data.gameTimeLimit : 30,
        isOffline: false
      };
    }
  } catch (err) {
    console.warn('[API Fallback] Server offline. Loading questions from localStorage.');
  }

  // Local storage fallback
  const localQuestionsRaw = localStorage.getItem('app_questions');
  const questions = localQuestionsRaw ? JSON.parse(localQuestionsRaw) : defaultQuestions;
  const isGameActive = localStorage.getItem('app_game_active') === 'true';
  const localTimeLimit = localStorage.getItem('app_game_time_limit');
  const gameTimeLimit = localTimeLimit ? Number(localTimeLimit) : 30;

  // Make sure they are saved to local storage so they are initialized
  if (!localQuestionsRaw) {
    localStorage.setItem('app_questions', JSON.stringify(defaultQuestions));
  }

  return { questions, isGameActive, gameTimeLimit, isOffline: true };
}

/**
 * Update and save the questions bank.
 */
export async function saveQuestionsApi(questions: Question[]): Promise<{ success: boolean }> {
  // Always update client-side database
  localStorage.setItem('app_questions', JSON.stringify(questions));
  localStorage.setItem('app_game_active', 'true'); // Uploading / saving custom questions activates the game

  try {
    const response = await fetch('/api/questions', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ questions })
    });
    if (response.ok) {
      return { success: true };
    }
  } catch (err) {
    console.warn('[API Fallback] Server offline. Saved questions to localStorage.');
  }

  return { success: true };
}

/**
 * Sync the active status of the game.
 */
export async function syncGameStatusApi(active: boolean): Promise<{ success: boolean }> {
  localStorage.setItem('app_game_active', String(active));

  try {
    const response = await fetch('/api/game-status', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ active })
    });
    if (response.ok) {
      return { success: true };
    }
  } catch (err) {
    console.warn('[API Fallback] Server offline. Synced game active status to localStorage.');
  }

  return { success: true };
}

/**
 * Sync the game time limit in minutes.
 */
export async function syncGameTimeLimitApi(limit: number): Promise<{ success: boolean }> {
  localStorage.setItem('app_game_time_limit', String(limit));

  try {
    const response = await fetch('/api/game-time', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ timeLimit: limit })
    });
    if (response.ok) {
      return { success: true };
    }
  } catch (err) {
    console.warn('[API Fallback] Server offline. Synced game time limit to localStorage.');
  }

  return { success: true };
}

/**
 * Get student logs for the teacher dashboard.
 */
export async function getStudentLogsApi(): Promise<{ logs: StudentLog[] }> {
  try {
    const response = await fetch('/api/teacher/logs', { headers: getHeaders() });
    if (response.ok) {
      const data = await response.json();
      return { logs: data.logs || [] };
    }
  } catch (err) {
    console.warn('[API Fallback] Server offline. Loading student logs from localStorage.');
  }

  const localLogsRaw = localStorage.getItem('app_student_logs');
  if (!localLogsRaw) {
    localStorage.setItem('app_student_logs', JSON.stringify(seedStudentLogs));
    return { logs: seedStudentLogs };
  }
  return { logs: JSON.parse(localLogsRaw) };
}

/**
 * Save/submit a student adventure completion log.
 */
export async function saveStudentLogApi(log: Omit<StudentLog, 'id' | 'timestamp'>): Promise<{ success: boolean }> {
  const newLog: StudentLog = {
    ...log,
    id: 'log_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
    timestamp: new Date().toISOString()
  };

  // Save to client-side localStorage logs
  const localLogsRaw = localStorage.getItem('app_student_logs');
  const logsList: StudentLog[] = localLogsRaw ? JSON.parse(localLogsRaw) : [...seedStudentLogs];
  logsList.push(newLog);
  localStorage.setItem('app_student_logs', JSON.stringify(logsList));

  try {
    const response = await fetch('/api/student/log', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(newLog)
    });
    if (response.ok) {
      return { success: true };
    }
  } catch (err) {
    console.warn('[API Fallback] Server offline. Student log saved to localStorage.');
  }

  return { success: true };
}

/**
 * Reset questions back to default baseline questions.
 */
export async function resetQuestionsApi(): Promise<{ success: boolean, questions: Question[] }> {
  localStorage.setItem('app_questions', JSON.stringify(defaultQuestions));
  localStorage.setItem('app_game_active', 'false');

  try {
    const response = await fetch('/api/questions/reset', {
      method: 'POST',
      headers: getHeaders()
    });
    if (response.ok) {
      const data = await response.json();
      return { success: true, questions: data.questions || defaultQuestions };
    }
  } catch (err) {
    console.warn('[API Fallback] Server offline. Reset questions in localStorage.');
  }

  return { success: true, questions: defaultQuestions };
}
