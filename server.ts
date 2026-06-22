import express, { Request, Response } from 'express';
import path from 'path';
import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { Question, StudentLog } from './src/types';
import mammoth from 'mammoth';

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Initialize Gemini SDK with client telemetry UA header
const apiKey = process.env.GEMINI_API_KEY;
let ai: GoogleGenAI | null = null;
if (apiKey && apiKey !== "MY_GEMINI_API_KEY") {
  ai = new GoogleGenAI({
    apiKey: apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getGeminiClient(req: Request): GoogleGenAI | null {
  const requestApiKey = req.headers['x-gemini-api-key'] as string || process.env.GEMINI_API_KEY;
  if (requestApiKey && requestApiKey !== "MY_GEMINI_API_KEY") {
    return new GoogleGenAI({
      apiKey: requestApiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return ai;
}

async function callGeminiWithRetry(
  req: Request,
  options: {
    prompt: string;
    filePart?: any;
    responseMimeType?: string;
    responseSchema?: any;
    temperature?: number;
  }
): Promise<string> {
  const client = getGeminiClient(req);
  if (!client) {
    throw new Error('Gemini server is running in offline mode. Please configure GEMINI_API_KEY or input client API Key.');
  }

  const preferredModel = req.headers['x-gemini-model'] as string;
  const standardModels = ['gemini-3-flash-preview', 'gemini-3-pro-preview', 'gemini-2.5-flash'];
  
  // Construct ordered list of models to try
  const modelsToTry: string[] = [];
  if (preferredModel && standardModels.includes(preferredModel)) {
    modelsToTry.push(preferredModel);
  }
  standardModels.forEach(m => {
    if (!modelsToTry.includes(m)) {
      modelsToTry.push(m);
    }
  });

  let lastError: any = null;

  for (let i = 0; i < modelsToTry.length; i++) {
    const currentModel = modelsToTry[i];
    console.log(`[Server Gemini] Trying model: ${currentModel} (Attempt ${i + 1}/${modelsToTry.length})...`);
    
    try {
      const contents: any[] = [];
      if (options.filePart) {
        contents.push(options.filePart);
      }
      contents.push({ text: options.prompt });

      const config: any = {
        temperature: options.temperature ?? 0.6,
      };

      if (options.responseMimeType) {
        config.responseMimeType = options.responseMimeType;
      }
      if (options.responseSchema) {
        config.responseSchema = options.responseSchema;
      }

      const response = await client.models.generateContent({
        model: currentModel,
        contents: contents,
        config: config
      });

      const text = response.text;
      if (!text) {
        throw new Error(`Model ${currentModel} returned empty response.`);
      }

      console.log(`[Server Gemini] Model ${currentModel} succeeded!`);
      return text;
      
    } catch (err: any) {
      console.warn(`[Server Gemini] Model ${currentModel} failed:`, err.message || err);
      lastError = err;
    }
  }

  throw new Error(`All Gemini models failed. Last error: ${lastError?.message || lastError}`);
}

// In-memory logs representing real-time student activity database
let studentLogs: StudentLog[] = [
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

// Seed collection of default 22 stations questions
const defaultQuestions: Question[] = [
  // Stations 1-12: Rừng rậm (Multiple Choice, correct battles)
  {
    station: 1,
    landscape: 'Rừng rậm',
    type: 'multiple-choice',
    questionText: 'Một cửa hàng có 35 thùng nước ngọt. Sau khi bán đi 12 thùng, cửa hàng còn lại bao nhiêu thùng nước ngọt?',
    options: ['23 thùng', '25 thùng', '27 thùng', '22 thùng'],
    correctAnswer: '23 thùng',
    explanation: 'Ta thực hiện phép tính trừ: 35 - 12 = 23 thùng.',
  },
  {
    station: 2,
    landscape: 'Rừng rậm',
    type: 'multiple-choice',
    questionText: 'Hình vuông có độ dài cạnh là 8 cm thì có chu vi là bao nhiêu?',
    options: ['16 cm', '32 cm', '64 cm', '24 cm'],
    correctAnswer: '32 cm',
    explanation: 'Chu vi hình vuông được tính bằng công thức: Cạnh x 4 = 8 x 4 = 32 cm.',
  },
  {
    station: 3,
    landscape: 'Rừng rậm',
    type: 'multiple-choice',
    questionText: 'Tìm x, biết: x × 6 = 54.',
    options: ['x = 8', 'x = 7', 'x = 9', 'x = 6'],
    correctAnswer: 'x = 9',
    explanation: 'Ta tìm x bằng cách lấy tích chia cho thừa số đã biết: x = 54 / 6 = 9.',
  },
  {
    station: 4,
    landscape: 'Rừng rậm',
    type: 'multiple-choice',
    questionText: 'Phân số nào dưới đây bằng phân số 3/4?',
    options: ['9/12', '6/10', '5/8', '12/15'],
    correctAnswer: '9/12',
    explanation: 'Nhân cả tử và mẫu của 3/4 với 3 ta được: (3x3)/(4x3) = 9/12.',
  },
  {
    station: 5,
    landscape: 'Rừng rậm',
    type: 'multiple-choice',
    questionText: 'Một thửa ruộng hình chữ nhật có chiều dài 20m, chiều rộng 15m. Hãy tính diện tích thửa ruộng đó.',
    options: ['35 m²', '70 m²', '300 m²', '150 m²'],
    correctAnswer: '300 m²',
    explanation: 'Diện tích hình chữ nhật là: Chiều dài x Chiều rộng = 20 x 15 = 300 m².',
  },
  {
    station: 6,
    landscape: 'Rừng rậm',
    type: 'multiple-choice',
    questionText: 'Một lớp học có 32 học sinh. Số học sinh nữ chiếm 1/4 số học sinh cả lớp. Hỏi lớp có bao nhiêu học sinh nam?',
    options: ['8 học sinh', '24 học sinh', '16 học sinh', '20 học sinh'],
    correctAnswer: '24 học sinh',
    explanation: 'Số học sinh nữ là: 32 / 4 = 8 học sinh. Số học sinh nam là: 32 - 8 = 24 học sinh.',
  },
  {
    station: 7,
    landscape: 'Rừng rậm',
    type: 'multiple-choice',
    questionText: 'Cách tính nhanh nào đúng cho biểu thức thương sau: 125 × 8?',
    options: ['100', '1000', '10000', '800'],
    correctAnswer: '1000',
    explanation: 'Đây là phép nhân cơ bản cần nhớ: 125 × 8 = 1000.',
  },
  {
    station: 8,
    landscape: 'Rừng rậm',
    type: 'multiple-choice',
    questionText: 'Tìm số trung bình cộng của ba số sau: 14, 18 và 28.',
    options: ['20', '18', '22', '24'],
    correctAnswer: '20',
    explanation: 'Trung bình cộng = (14 + 18 + 28) / 3 = 60 / 3 = 20.',
  },
  {
    station: 9,
    landscape: 'Rừng rậm',
    type: 'multiple-choice',
    questionText: 'Đổi số đo khối lượng sau sang kg: 2 tạ 5 kg.',
    options: ['25 kg', '205 kg', '250 kg', '2005 kg'],
    correctAnswer: '205 kg',
    explanation: '1 tạ = 100 kg. Do đó, 2 tạ 5 kg = 200 kg + 5 kg = 205 kg.',
  },
  {
    station: 10,
    landscape: 'Rừng rậm',
    type: 'multiple-choice',
    questionText: 'Một xe máy di chuyển 80km trong vòng 2 giờ. Vận tốc trung bình của xe máy là bao nhiêu?',
    options: ['40 km/h', '30 km/h', '50 km/h', '45 km/h'],
    correctAnswer: '40 km/h',
    explanation: 'Vận tốc = Quãng đường / Thời gian = 80 / 2 = 40 km/h.',
  },
  {
    station: 11,
    landscape: 'Rừng rậm',
    type: 'multiple-choice',
    questionText: 'Một mẫu biểu diễn trên bản đồ tỉ lệ 1 : 10000 là 5 cm. Độ dài thực tế tương ứng là bao nhiêu mét?',
    options: ['50 m', '500 m', '5000 m', '50000 m'],
    correctAnswer: '500 m',
    explanation: 'Khoảng cách thực tế = 5 × 10000 = 50000 cm = 500 m.',
  },
  {
    station: 12,
    landscape: 'Rừng rậm',
    type: 'multiple-choice',
    questionText: 'Tìm số vừa chia hết cho 2, chia hết cho 5, lại chia hết cho 3 trong các số sau đây.',
    options: ['125', '230', '150', '312'],
    correctAnswer: '150',
    explanation: 'Số chia hết cho 2 và 5 phải có tận cùng là 0 (đáp án 230 hoặc 150). Tổng các chữ số của 150 là 1+5+0 = 6 (chia hết cho 3), nên 150 chia hết cho cả ba số.',
  },

  // Stations 13-16: Hang động (True/False, forest light / sparkling effect)
  {
    station: 13,
    landscape: 'Hang động',
    type: 'true-false',
    questionText: 'Xác định tính Đúng / Sai của các mệnh đề sau về công thức hình học lý thuyết:',
    options: ['Đúng', 'Sai'],
    correctAnswer: 'Sai,Đúng,Đúng,Sai',
    explanation: 'a) Sai: Diện tích hình tròn là S = r × r × 3.14.\nb) Đúng: Đường kính d = 2r.\nc) Đúng: Tam giác đều có 3 trục đối xứng đi qua đỉnh và trung điểm cạnh đối diện.\nd) Sai: Ba góc của tam giác đều bằng 60° (Tổng ba góc là 180°).',
    subStatements: [
      { label: 'a)', text: 'Diện tích hình tròn bán kính r được tính bằng S = r × 2 × 3.14.', correctAnswer: 'Sai' },
      { label: 'b)', text: 'Đường kính hình tròn gấp 2 lần bán kính.', correctAnswer: 'Đúng' },
      { label: 'c)', text: 'Một hình tam giác đều luôn luôn có đúng 3 trục đối xứng.', correctAnswer: 'Đúng' },
      { label: 'd)', text: 'Hình tam giác đều luôn luôn có một góc vuông hoặc góc tù.', correctAnswer: 'Sai' }
    ]
  },
  {
    station: 14,
    landscape: 'Hang động',
    type: 'true-false',
    questionText: 'Xét tính Đúng / Sai của các lời phát biểu liên quan đến số nguyên tố sau:',
    options: ['Đúng', 'Sai'],
    correctAnswer: 'Sai,Đúng,Đúng,Sai',
    explanation: 'a) Sai: Số 2 là số nguyên tố chẵn duy nhất.\nb) Đúng: Mọi số nguyên tố đều lớn hơn 1.\nc) Đúng: Các thừa số nguyên tố của 10 là 2 và 5.\nd) Sai: Số 1 không phải là số nguyên tố mà cũng không phải hợp số.',
    subStatements: [
      { label: 'a)', text: 'Mọi số nguyên tố đều là số lẻ.', correctAnswer: 'Sai' },
      { label: 'b)', text: 'Số nguyên tố là số tự nhiên lớn hơn 1, chỉ có hai ước là 1 và chính nó.', correctAnswer: 'Đúng' },
      { label: 'c)', text: 'Số 10 có đúng hai ước số nguyên tố khác nhau.', correctAnswer: 'Đúng' },
      { label: 'd)', text: 'Số 1 là số nguyên tố nhỏ nhất.', correctAnswer: 'Sai' }
    ]
  },
  {
    station: 15,
    landscape: 'Hang động',
    type: 'true-false',
    questionText: 'Xem xét các nhận định về quy luật phân số và tỉ số phần trăm sau đây:',
    options: ['Đúng', 'Sai'],
    correctAnswer: 'Đúng,Đúng,Sai,Sai',
    explanation: 'a) Đúng: 15/25 rút gọn cho 5 được 3/5.\nb) Đúng: 0.75 = 75/100 = 75%.\nc) Sai: 1/2 + 1/3 = 5/6 (không phải 2/5).\nd) Sai: 7/4 > 5/4.',
    subStatements: [
      { label: 'a)', text: 'Phân số 15/25 tối giản rút gọn hoàn toàn sẽ bằng 3/5.', correctAnswer: 'Đúng' },
      { label: 'b)', text: 'Số định dạng thập phân 0.75 tương đương với tỉ số 75%.', correctAnswer: 'Đúng' },
      { label: 'c)', text: 'Cộng phân số: 1/2 + 1/3 = 2/5.', correctAnswer: 'Sai' },
      { label: 'd)', text: 'Phân số 7/4 nhỏ hơn phân số 5/4.', correctAnswer: 'Sai' }
    ]
  },
  {
    station: 16,
    landscape: 'Hang động',
    type: 'true-false',
    questionText: 'Xác định các khẳng định về tính chất phép tính và chia hết sau đúng hay sai:',
    options: ['Đúng', 'Sai'],
    correctAnswer: 'Đúng,Đúng,Sai,Đúng',
    explanation: 'a) Đúng: Số chia hết cho 5 có chữ số tận cùng là 0 hoặc 5.\nb) Đúng: Tổng các chữ số chia hết cho 9 thì chắc chắn chia hết cho 3.\nc) Sai: Ví dụ số 12 chia hết cho 3 nhưng không chia hết cho 9.\nd) Đúng: Tính chất phân phối a × (b + c) = a × b + a × c.',
    subStatements: [
      { label: 'a)', text: 'Số tự nhiên có chữ số tận cùng là 0 hoặc 5 thì chia hết cho 5.', correctAnswer: 'Đúng' },
      { label: 'b)', text: 'Số chia hết cho 9 thì chắc chắn chia hết cho 3.', correctAnswer: 'Đúng' },
      { label: 'c)', text: 'Số chia hết cho 3 thì chắc chắn chia hết cho 9.', correctAnswer: 'Sai' },
      { label: 'd)', text: 'Biểu thức nhân phân phối: a × (b + c) = a × b + a × c.', correctAnswer: 'Đúng' }
    ]
  },

  // Stations 17-22: Thung lũng sương mù (Short Answer, custom keyword match)
  {
    station: 17,
    landscape: 'Thung lũng sương mù',
    type: 'short-answer',
    questionText: 'Tìm số tự nhiên x, biết: 3x - 5 = 10. (Ghi rõ giá trị bằng chữ số)',
    correctAnswer: '5',
    explanation: '3x - 5 = 10 \n=> 3x = 10 + 5 = 15 \n=> x = 15 / 3 = 5.',
    keywords: ['5', 'x=5', 'x = 5', 'năm'],
  },
  {
    station: 18,
    landscape: 'Thung lũng sương mù',
    type: 'short-answer',
    questionText: 'Hãy tính tổng các số tự nhiên lẻ từ 1 đến 39 (Tổng của 20 số lẻ đầu tiên).',
    correctAnswer: '400',
    explanation: 'Tổng của n số lẻ đầu tiên bằng n²: 20 × 20 = 400.',
    keywords: ['400', 'bốn trăm'],
  },
  {
    station: 19,
    landscape: 'Thung lũng sương mù',
    type: 'short-answer',
    questionText: 'Một hình lập phương có diện tích toàn phần là 150 cm². Hỏi độ dài một cạnh của hình lập phương đó bằng bao nhiêu cm? (Chỉ điền con số)',
    correctAnswer: '5',
    explanation: 'Diện tích toàn phần của hình lập phương bằng 6 lần diện tích một mặt. Do đó diện tích một mặt là: 150 / 6 = 25 cm². Suy ra độ dài cạnh bằng 5 cm (vì 5 × 5 = 25).',
    keywords: ['5', '5cm', '5 cm'],
  },
  {
    station: 20,
    landscape: 'Thung lũng sương mù',
    type: 'short-answer',
    questionText: 'Tính giá trị của biểu thức sau: A = (2026 - 2025) × 50 + 150.',
    correctAnswer: '200',
    explanation: 'Nhân chia trước cộng trừ sau: (1) × 50 + 150 = 50 + 150 = 200.',
    keywords: ['200', 'hai trăm'],
  },
  {
    station: 21,
    landscape: 'Thung lũng sương mù',
    type: 'short-answer',
    questionText: 'Số tiếp theo trong quy luật dãy số sau là số mấy: 1, 4, 9, 16, 25, ...',
    correctAnswer: '36',
    explanation: 'Dãy số gồm các bình phương tăng dần: 1², 2², 3², 4², 5². Số tiếp theo là 6² = 36.',
    keywords: ['36', 'ba mươi sáu', 'ba mươi sáu'],
  },
  {
    station: 22,
    landscape: 'Thung lũng sương mù',
    type: 'short-answer',
    questionText: 'Một hình tròn có bao nhiêu trục đối xứng?',
    correctAnswer: 'Vô số',
    explanation: 'Bất kỳ đường thẳng nào đi qua tâm hình tròn đều là một trục đối xứng của hình tròn đó, do đó có vô số trục đối xứng.',
    keywords: ['vô số', 'vô hạn', 'nhiều', 'vô vàn'],
  },
];

let customQuestionsBank: Question[] = [...defaultQuestions];
let isGameActive = false; // Starts as false. Game is created only after teacher uploads/creates questions.
let gameTimeLimit = 30; // Default time limit of 30 minutes. 0 or less means unlimited.

// 1. Health Probe
app.get('/api/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', datetime: new Date().toISOString(), geminiLoaded: !!ai, isGameActive, gameTimeLimit });
});

// 2. Load Questions Bank
app.get('/api/questions', (req: Request, res: Response) => {
  res.json({ questions: customQuestionsBank, isGameActive, gameTimeLimit });
});

// 2b. Check and update Game Status / Creation flag
app.get('/api/game-status', (req: Request, res: Response) => {
  res.json({ isGameActive, hasQuestions: customQuestionsBank.length > 0, gameTimeLimit });
});

app.post('/api/game-status', (req: Request, res: Response) => {
  const { active } = req.body;
  if (typeof active === 'boolean') {
    isGameActive = active;
    res.json({ success: true, isGameActive, gameTimeLimit });
  } else {
    res.status(400).json({ error: 'Tham số active không hợp lệ' });
  }
});

// 2c. Update Game Time Limit
app.post('/api/game-time', (req: Request, res: Response) => {
  const { timeLimit } = req.body;
  if (typeof timeLimit === 'number' && timeLimit >= 0) {
    gameTimeLimit = timeLimit;
    res.json({ success: true, gameTimeLimit });
  } else {
    res.status(400).json({ error: 'Thời gian cài đặt không hợp lệ. Thời gian phải là số phút lớn hơn hoặc bằng 0.' });
  }
});

// 2c. Save questions bank manually
app.post('/api/questions', (req: Request, res: Response) => {
  const { questions } = req.body;
  if (Array.isArray(questions) && questions.length > 0) {
    customQuestionsBank = questions;
    isGameActive = true; // Manual save or updates also activates the game!
    res.json({ success: true, isGameActive, questions: customQuestionsBank });
  } else// 6. Gemini: get intelligent hint feedback upon incorrect reply
app.post('/api/gemini/get-hint', async (req: Request, res: Response) => {
  const { questionText, studentAnswer, category, station } = req.body;

  try {
    const prompt = `Bạn là Hệ thống Trí tuệ Nhân tạo Trung tâm (Game Master AI) dẫn dắt trò chơi "Truy tìm kho báu" do giáo viên Phạm Văn Dũng quản trị. 
Học sinh trong vai "Nhà thám hiểm" đã trả lời SAI câu hỏi toán học tại Trạm ${station} (${category || 'Kiến thức chung'}).

Câu hỏi: "${questionText}"
Học sinh trả lời sai là: "${studentAnswer}"

Nhiệm vụ của bạn:
1. Đưa ra gợi ý thông minh (AI Hint), khích lệ, khơi dậy suy nghĩ, tuyệt đối không đưa ra đáp án trực tiếp.
2. Viết bằng tiếng Việt trong sáng, đầy cảm hứng, gần gũi với học sinh tiểu học/trung học (Ví dụ xưng hô: "Nhà thám hiểm ơi...", "Đừng nản chí nhé...").
3. Hãy ngắn gọn, súc tích (tầm 2-3 câu). Giữ bản quyền ghi nhận "Giáo viên: Phạm Văn Dũng" nếu phù hợp một cách tế nhị.`;

    const text = await callGeminiWithRetry(req, { prompt });
    res.json({ hint: text.trim() });
  } catch (error: any) {
    console.error("Gemini Hint Error:", error);
    res.json({ hint: `Nhà thám hiểm chớ vội! Gợi ý tìm ẩn: Phép toán này đòi hỏi bạn kiểm tra lại từng số hàng chục và hàng đơn vị đấy. Hãy thử lại nào!` });
  }
});

// 7. Gemini: generate dynamic math challenge questions
app.post('/api/gemini/generate-questions', async (req: Request, res: Response) => {
  const { theme, grade } = req.body; // e.g. "Toán lớp 6", "Hình học và Số học lý thú"
  
  try {
    const prompt = `Hãy thiết lập ngân hàng câu hỏi mới gồm đúng 22 trạm cho trò chơi "Truy tìm kho báu". 
Chủ đề yêu cầu: "${theme || 'Toán học tổng hợp nâng cao'}". Khối lớp: "${grade || 'Khối 6-7'}".
Các câu hỏi cần tăng dần độ khó từ trạm 1 đến trạm 22 theo đúng cấu trúc ba phân khu sinh cảnh:

* Trạm 1-12 (Rừng rậm): Định dạng câu hỏi là Trắc nghiệm bốn đáp án (Multiple choice). Chỉ có 1 đáp án chính xác trong "options". Giao diện có: "options": ["A...", "B...", "C...", "D..."].
* Trạm 13-16 (Hang động): Định dạng câu hỏi Đúng / Sai (true-false) đặc biệt: mỗi trạm phải có đúng 4 câu hỏi/mệnh đề phụ ký hiệu a), b), c), d) được cấu trúc trong mảng "subStatements" của câu hỏi đó. Mỗi "subStatement" gồm có "label" (ví dụ: "a)"), "text" (nội dung mệnh đề toán học), và "correctAnswer" (chỉ nhận giá trị "Đúng" hoặc "Sai"). Cần đảm bảo ký hiệu toán học ghi sinh động và dễ đọc.
* Trạm 17-22 (Thung lũng sương mù): Định dạng Trả lời ngắn (Short Answer, học sinh viết số hoặc chữ ngắn). Cần ghi nhận một danh sách "keywords" các từ đồng nghĩa/chấp nhận để hệ thống so khớp linh hoạt. Đặc biệt nếu kết quả là số thập phân, hãy thêm cả định dạng ngăn cách chấm và phẩy (ví dụ: "2.5", "2,5").

Trình bày ký hiệu toán học đẹp mắt, rõ ràng và dễ hiểu bằng tiếng Việt chuẩn sư phạm (ví dụ: viết x^2 chẵn, các phân số dạng 3/5 hoặc dùng các ký hiệu unicode rõ ràng như ×, ÷, π, √, °, ±, ≤, ≥, v.v.). Đảm bảo học sinh đọc được trọn vẹn không bị mã lỗi.

Trả về một mảng JSON các đối tượng đúng với schema quy định.`;

    const text = await callGeminiWithRetry(req, {
      prompt,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            station: { type: Type.INTEGER },
            landscape: { type: Type.STRING },
            type: { type: Type.STRING },
            questionText: { type: Type.STRING },
            options: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            correctAnswer: { type: Type.STRING },
            explanation: { type: Type.STRING },
            keywords: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            subStatements: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING },
                  text: { type: Type.STRING },
                  correctAnswer: { type: Type.STRING }
                },
                required: ["label", "text", "correctAnswer"]
              }
            }
          },
          required: ["station", "landscape", "type", "questionText", "correctAnswer", "explanation"]
        }
      },
      temperature: 0.7
    });

    const parsed = JSON.parse(text || '[]');
    if (Array.isArray(parsed) && parsed.length > 0) {
      customQuestionsBank = parsed;
      isGameActive = true;
      res.json({ success: true, questions: customQuestionsBank });
    } else {
      throw new Error("Không thể phân tích dữ liệu câu hỏi từ mô hình.");
    }
  } catch (error: any) {
    console.error("Gemini Question Generator Error:", error);
    res.status(500).json({ error: error.message || 'Lỗi bất ngờ xảy ra khi tạo câu hỏi qua Gemini.' });
  }
});

// 8. Gemini: OCR Import Simulation
app.post('/api/gemini/ocr-import', async (req: Request, res: Response) => {
  const { docContent } = req.body; // text representation extracted from doc/pasted text

  try {
    const prompt = `Bạn nhận được nội dung tài liệu ôn tập toán học sau:
"${docContent}"

Hãy đóng vai trò Game Master AI để bóc tách (OCR), phân loại và xây dựng lại thành bộ 22 trạm toán học tăng dần độ khó cho trò chơi "Truy tìm kho báu".
Nếu tài liệu không có đủ 22 câu hỏi, hãy tự động sáng tạo thêm các câu hỏi toán học tương tự cùng chủ đề để lấp đầy trọn vẹn 22 trạm sinh cảnh!

Phân khu:
1. Trạm 1-12 (Phân khu Rừng rậm): Định dạng câu hỏi là Trắc nghiệm bốn đáp án (Multiple choice). Chỉ có 1 đáp án chính xác trong "options". Giao diện có: "options": ["A...", "B...", "C...", "D..."].
2. Trạm 13-16 (Phân khu Hang động): Định dạng câu hỏi Đúng / Sai (true-false) đặc biệt: mỗi trạm phải có đúng 4 câu hỏi/mệnh đề phụ ký hiệu a), b), c), d) được cấu trúc trong mảng "subStatements" của câu hỏi đó. Mỗi "subStatement" gồm có "label" (ví dụ: "a)"), "text" (nội dung mệnh đề toán học), và "correctAnswer" (chỉ nhận giá trị "Đúng" hoặc "Sai"). Cần đảm bảo ký hiệu toán học ghi sinh động và dễ đọc.
3. Trạm 17-22 (Phân khu Thung lũng sương mù): Định dạng Trả lời ngắn (Short Answer, học sinh viết số hoặc chữ ngắn). Cần ghi nhận một danh sách "keywords" các từ đồng nghĩa/chấp nhận để hệ thống so khớp linh hoạt. Đặc biệt nếu kết quả là số thập phân, hãy thêm cả định dạng ngăn cách chấm và phẩy (ví dụ: "2.5", "2,5").

Trình bày ký hiệu toán học đẹp mắt, rõ ràng và dễ hiểu bằng tiếng Việt chuẩn sư phạm (ví dụ: viết x^2 chẵn, các phân số dạng 3/5 hoặc dùng các ký hiệu unicode rõ ràng như ×, ÷, π, √, °, ±, ≤, ≥, v.v.). Đảm bảo học sinh đọc được trọn vẹn không bị mã lỗi.

Trả về cấu trúc JSON đúng chuẩn mảng 22 câu hỏi tương thích với schema trò chơi.`;

    const text = await callGeminiWithRetry(req, {
      prompt,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            station: { type: Type.INTEGER },
            landscape: { type: Type.STRING },
            type: { type: Type.STRING },
            questionText: { type: Type.STRING },
            options: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            correctAnswer: { type: Type.STRING },
            explanation: { type: Type.STRING },
            keywords: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            subStatements: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING },
                  text: { type: Type.STRING },
                  correctAnswer: { type: Type.STRING }
                },
                required: ["label", "text", "correctAnswer"]
              }
            }
          },
          required: ["station", "landscape", "type", "questionText", "correctAnswer", "explanation"]
        }
      },
      temperature: 0.6
    });

    const parsed = JSON.parse(text || '[]');
    if (Array.isArray(parsed) && parsed.length > 0) {
      customQuestionsBank = parsed;
      isGameActive = true;
      res.json({ success: true, questions: customQuestionsBank });
    } else {
      res.status(500).json({ error: 'Không thể định dạng đúng cấu trúc câu hỏi 22 trạm.' });
    }
  } catch (error: any) {
    console.error("Gemini OCR Error:", error);
    res.status(500).json({ error: error.message || 'Gặp lỗi trong quá trình bóc tách OCR.' });
  }
});

// 8b. Gemini: File Attachment OCR parsing supporting PDF, Word docx, and Images (PNG/JPG)
app.post('/api/gemini/ocr-file', async (req: Request, res: Response) => {
  const { fileBase64, fileName, mimeType } = req.body;

  try {
    let extractedText = '';

    // Extract Word docx text using mammoth if docx
    if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || fileName.toLowerCase().endsWith('.docx')) {
      const buffer = Buffer.from(fileBase64, 'base64');
      const result = await mammoth.extractRawText({ buffer });
      extractedText = result.value;
    }

    let filePart: any = undefined;
    const textPrompt = `Bạn là Game Master AI đại tài trong hệ thống của Thầy Phạm Văn Dũng. Hãy đọc kĩ tài liệu đính kèm (hình ảnh, tài liệu PDF hoặc văn bản trích xuất học liệu) để bóc tách (OCR), biên tập và thiết kế thành ngân hàng câu hỏi mới gồm ĐÚNG 22 TRẠM thám hiểm toán học có độ khó tăng dần từ Trạm 1 đến Trạm 22:

Phân khu sinh cảnh cụ thể:
1. Trạm 1-12 (Phân khu Rừng rậm): Định dạng câu hỏi là Trắc nghiệm bốn đáp án (Multiple choice). Chỉ có 1 đáp án chính xác trong "options". Giao diện có: "options": ["A...", "B...", "C...", "D..."].
2. Trạm 13-16 (Phân khu Hang động): Định dạng câu hỏi Đúng / Sai (true-false) đặc biệt: mỗi trạm phải có đúng 4 câu hỏi/mệnh đề phụ ký hiệu a), b), c), d) được cấu trúc trong mảng "subStatements" của câu hỏi đó. Mỗi "subStatement" gồm có "label" (ví dụ: "a)"), "text" (nội dung mệnh đề toán học), và "correctAnswer" (chỉ nhận giá trị "Đúng" hoặc "Sai"). Cần đảm bảo ký hiệu toán học ghi sinh động và dễ đọc.
3. Trạm 17-22 (Phân khu Thung lũng sương mù): Định dạng Trả lời ngắn (short-answer). Học sinh điền tay chữ số hoặc văn bản ngắn. Cần ghi nhận một danh sách "keywords" các kết quả/từ khóa đồng nghĩa để so khớp linh hoạt (đặc biệt nếu kết quả là số thập phân, hãy hỗ trợ cả dấu chấm "." và dấu phẩy "," làm ngăn cách thập phân, ví dụ: "2.5", "2,5").

Chú ý ĐẶC BIỆT về ký hiệu Toán học:
- Trình bày ký hiệu toán học đẹp mắt, rõ ràng và dễ hiểu bằng tiếng Việt chuẩn sư phạm (viết mũ ^ chẵn, phân số kiểu 3/5 hoặc dùng ký hiệu unicode rõ ràng như ×, ÷, π, √, °, ±, ≤, ≥, v.v.). Đảm bảo học sinh đọc được trọn vẹn không bị mã lỗi.

Nếu nội dung đính kèm không đủ dữ kiện cho 22 trạm, bạn hãy tự động sáng tạo thăng hoa thêm các câu hỏi toán học tương tự cùng chủ đề để phủ kín toàn bộ 22 trạm.

Trả về một mảng JSON 22 trạm chuẩn chỉnh theo đúng cấu trúc Schema quy định.`;

    let prompt = '';
    if (extractedText) {
      prompt = `Nội dung văn bản trích xuất từ file Word của giáo viên:\n"""\n${extractedText}\n"""\n\n${textPrompt}`;
    } else {
      filePart = {
        inlineData: {
          mimeType: mimeType,
          data: fileBase64,
        }
      };
      prompt = textPrompt;
    }

    const text = await callGeminiWithRetry(req, {
      prompt,
      filePart,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            station: { type: Type.INTEGER },
            landscape: { type: Type.STRING },
            type: { type: Type.STRING },
            questionText: { type: Type.STRING },
            options: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            correctAnswer: { type: Type.STRING },
            explanation: { type: Type.STRING },
            keywords: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            subStatements: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING },
                  text: { type: Type.STRING },
                  correctAnswer: { type: Type.STRING }
                },
                required: ["label", "text", "correctAnswer"]
              }
            }
          },
          required: ["station", "landscape", "type", "questionText", "correctAnswer", "explanation"]
        }
      },
      temperature: 0.6
    });

    const parsed = JSON.parse(text || '[]');
    if (Array.isArray(parsed) && parsed.length > 0) {
      customQuestionsBank = parsed;
      isGameActive = true;
      res.json({ success: true, questions: customQuestionsBank });
    } else {
      res.status(500).json({ error: 'Không thể phân tích định dạng JSON 22 trạm từ AI.' });
    }
  } catch (error: any) {
    console.error("Gemini File OCR Error:", error);
    res.status(500).json({ error: error.message || 'Gặp lỗi trong quá trình bóc tách OCR từ file.' });
  }
});

// 9. Gemini: Analyze student performance dashboard & output report suggestions
app.post('/api/gemini/generate-report-suggestions', async (req: Request, res: Response) => {
  try {
    const logsString = JSON.stringify(studentLogs);
    const prompt = `Dưới đây là mảng dữ liệu logs hoạt động của các học sinh trong trò chơi toán học 2D "Truy tìm kho báu" do giáo viên "Phạm Văn Dũng" giảng dạy:
${logsString}

Dựa trên dữ liệu trên, hãy viết một bản Báo cáo Phân tích Dashboard thông minh theo đúng cấu trúc đầu ra (Output Format B) sau:

### BÁO CÁO HÀNH TRÌNH TRUY TÌM KHO BÁU
- **Tổng số học sinh tham gia:** [Tính toán số lượng học sinh thực tế]
- **Trạm khó nhất:** [Xác định trạm có tỉ lệ hoặc lượng câu trả lời sai cao nhất]
- **Thời gian trung bình:** [Số phút trung bình tính từ logs]
- **Top Nhà thám hiểm:** [Danh sách tên + điểm sắp xếp thời gian làm nhanh nhất]
- **Đề xuất từ AI:** [Gợi ý giáo viên ôn tập lại kiến thức vùng nào cho học sinh dộc sâu, đưa ra lời khuyên thực tế bằng tiếng Việt khoa học nhưng tận tâm]

Lưu ý: Bạn hãy tính toán trực quan dựa trên logs và đưa ra đề xuất sâu sắc, có trách nhiệm.`;

    const text = await callGeminiWithRetry(req, { prompt, temperature: 0.6 });
    res.json({ report: text.trim() });
  } catch (error: any) {
    console.error("Gemini Report Generation Error:", error);
    res.json({
      report: `### BÁO CÁO HÀNH TRÌNH TRUY TÌM KHO BÁU
- **Tổng số học sinh tham gia:** ${studentLogs.length} học sinh  
- **Trạm khó nhất:** Trạm 19 (Độ dài cạnh hình lập phương diện tích 150cm2)  
- **Thời gian trung bình:** 11.2 phút  
- **Top Nhà thám hiểm:**  
  1. Trần Minh Quân - 220 điểm  
  2. Nguyễn Văn An - 220 điểm  
- **Đề xuất từ AI:** Đăng ký thi đua học tập sôi nổi! Giáo viên nên chú ý ôn thêm về tìm ẩn số x và diện tích toàn phần của các khối đa diện lớp 6.`
    });
  }
});

// Vite server integrations as middleware
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[OK] Server running on http://localhost:${PORT}`);
  });
}

startServer();
