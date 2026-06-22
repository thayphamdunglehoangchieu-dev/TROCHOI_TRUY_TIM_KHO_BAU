import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  BarChart3, 
  Settings2, 
  UploadCloud, 
  Sparkles, 
  RefreshCw, 
  Edit3, 
  Trash2, 
  Plus, 
  Calendar, 
  Flame, 
  CheckCircle, 
  FileText, 
  UserCheck, 
  ArrowRight,
  BookOpen,
  Send,
  AlertTriangle,
  Clock
} from 'lucide-react';
import { Question, StudentLog, TeacherAnalytics, SubStatement } from '../types';
import { 
  getStudentLogsApi, 
  saveQuestionsApi, 
  resetQuestionsApi 
} from '../utils/apiFallback';
import { callGeminiClient } from '../utils/geminiClient';

interface ImageUploaderProps {
  label: string;
  value?: string;
  onChange: (base64: string) => void;
}

function ImageUploader({ label, value, onChange }: ImageUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="space-y-1.5 border border-slate-100 bg-slate-50/75 p-2 rounded-lg text-xs">
      <div className="flex items-center justify-between">
        <span className="font-bold text-slate-500 block uppercase text-[9px]">{label}</span>
        {value && (
          <button 
            type="button"
            onClick={() => onChange('')}
            className="text-red-500 hover:text-red-600 font-bold text-[9px] uppercase cursor-pointer"
          >
            🗑️ Xóa ảnh
          </button>
        )}
      </div>
      
      {value ? (
        <div className="relative border rounded-lg overflow-hidden bg-white max-h-24 flex items-center justify-center p-1 font-sans">
          <img src={value} alt="Preview" className="max-h-20 object-contain" />
        </div>
      ) : (
        <div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-2 border border-dashed border-slate-300 hover:border-emerald-400 bg-white hover:bg-emerald-50/30 text-slate-500 hover:text-emerald-700 transition rounded-lg text-[10px] font-bold text-center cursor-pointer flex items-center justify-center gap-1"
          >
            🖼️ Tải Ảnh Lên (Công thức/Đồ thị)
          </button>
          <input 
            type="file" 
            ref={fileInputRef}
            accept="image/*" 
            className="hidden" 
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                const reader = new FileReader();
                reader.onloadend = () => {
                  if (typeof reader.result === 'string') {
                    onChange(reader.result);
                  }
                };
                reader.readAsDataURL(file);
              }
            }}
          />
        </div>
      )}
    </div>
  );
}

interface TeacherPanelProps {
  questions: Question[];
  isGameActive: boolean;
  gameTimeLimit?: number;
  onUpdateQuestions: (newQuestions: Question[]) => void;
  onChangeGameActive?: (active: boolean) => void;
  onChangeGameTimeLimit?: (limit: number) => void;
}

export default function TeacherPanel({ 
  questions, 
  isGameActive, 
  gameTimeLimit = 30,
  onUpdateQuestions, 
  onChangeGameActive,
  onChangeGameTimeLimit 
}: TeacherPanelProps) {
  const [activeTab, setActiveTab] = useState<'analytics' | 'questions-bank' | 'gemini-tools'>('analytics');
  
  // Game states we track
  const [studentLogs, setStudentLogs] = useState<StudentLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [reportMarkdown, setReportMarkdown] = useState('');
  const [loadingReport, setLoadingReport] = useState(false);

  // Gemini generator options
  const [themeInput, setThemeInput] = useState('Trọng tâm kiến thức Toán ôn thi cuối kỳ II');
  const [gradeInput, setGradeInput] = useState('Lớp 6');
  const [generatingQuestions, setGeneratingQuestions] = useState(false);

  // Gemini OCR options
  const [pastedDocContent, setPastedDocContent] = useState('');
  const [processingOcr, setProcessingOcr] = useState(false);
  const [fileToUpload, setFileToUpload] = useState<File | null>(null);
  const [uploadFileName, setUploadFileName] = useState('');
  const [fileProcessing, setFileProcessing] = useState(false);

  // File Upload and Import handler
  const handleFileUploadAndImport = async () => {
    if (!fileToUpload) {
      setFeedbackMessage({ type: 'error', text: 'Vui lòng chọn một file đính kèm trước.' });
      return;
    }

    setFileProcessing(true);
    setFeedbackMessage(null);

    const convertBase64 = (file: File): Promise<string> => {
      return new Promise((resolve, reject) => {
        const fileReader = new FileReader();
        fileReader.readAsDataURL(file);
        fileReader.onload = () => {
          const result = fileReader.result as string;
          resolve(result.split(',')[1]);
        };
        fileReader.onerror = (error) => {
          reject(error);
        };
      });
    };

    const convertArrayBuffer = (file: File): Promise<ArrayBuffer> => {
      return new Promise((resolve, reject) => {
        const fileReader = new FileReader();
        fileReader.readAsArrayBuffer(file);
        fileReader.onload = () => {
          resolve(fileReader.result as ArrayBuffer);
        };
        fileReader.onerror = (error) => {
          reject(error);
        };
      });
    };

    try {
      const base64Data = await convertBase64(fileToUpload);
      let questionsData;

      // 1. Try server first
      try {
        const response = await fetch('/api/gemini/ocr-file', {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'x-gemini-api-key': localStorage.getItem('gemini_api_key') || '',
            'x-gemini-model': localStorage.getItem('gemini_selected_model') || ''
          },
          body: JSON.stringify({
            fileBase64: base64Data,
            fileName: fileToUpload.name,
            mimeType: fileToUpload.type
          })
        });
        if (response.ok) {
          const data = await response.json();
          if (data.success && data.questions) {
            questionsData = data.questions;
          }
        }
      } catch (err) {
        console.warn("Server file OCR failed, trying client-side...", err);
      }

      // 2. Client-side fallback
      if (!questionsData) {
        let extractedText = '';
        
        // If Word docx, parse text client-side
        if (fileToUpload.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || fileToUpload.name.toLowerCase().endsWith('.docx')) {
          const arrayBuffer = await convertArrayBuffer(fileToUpload);
          const mammothModule = await import('mammoth');
          const result = await mammothModule.default.extractRawText({ arrayBuffer });
          extractedText = result.value;
        }

        const textPrompt = `Bạn là Game Master AI đại tài trong hệ thống của Thầy Phạm Văn Dũng. Hãy đọc kĩ tài liệu đính kèm (hình ảnh, tài liệu PDF hoặc văn bản trích xuất học liệu) để bóc tách (OCR), biên tập và thiết kế thành ngân hàng câu hỏi mới gồm ĐÚNG 22 TRẠM thám hiểm toán học có độ khó tăng dần từ Trạm 1 đến Trạm 22:

Phân khu sinh cảnh cụ thể:
1. Trạm 1-12 (Phân khu Rừng rậm): Định dạng câu hỏi là Trắc nghiệm bốn đáp án (Multiple choice). Chỉ có 1 đáp án chính xác trong "options". Giao diện có: "options": ["A...", "B...", "C...", "D..."].
2. Trạm 13-16 (Phân khu Hang động): Định dạng câu hỏi Đúng / Sai (true-false) đặc biệt: mỗi trạm phải có đúng 4 câu hỏi/mệnh đề phụ ký hiệu a), b), c), d) được cấu trúc trong mảng "subStatements" của câu hỏi đó. Mỗi "subStatement" gồm có "label" (ví dụ: "a)"), "text" (nội dung mệnh đề toán học), và "correctAnswer" (chỉ nhận giá trị "Đúng" hoặc "Sai"). Cần đảm bảo ký hiệu toán học ghi sinh động và dễ đọc.
3. Trạm 17-22 (Phân khu Thung lũng sương mù): Định dạng Trả lời ngắn (short-answer). Học sinh điền tay chữ số hoặc văn bản ngắn. Cần ghi nhận một danh sách "keywords" các kết quả/từ khóa đồng nghĩa để so khớp linh hoạt (đặc biệt nếu kết quả là số thập phân, hãy hỗ trợ cả dấu chấm "." và dấu phẩy "," làm ngăn cách thập phân, ví dụ: "2.5", "2,5").

Chú ý ĐẶC BIỆT về ký hiệu Toán học:
- Trình bày ký hiệu toán học đẹp mắt, rõ ràng và dễ hiểu bằng tiếng Việt chuẩn sư phạm (viết mũ ^ chẵn, phân số kiểu 3/5 hoặc dùng ký hiệu unicode rõ ràng như ×, ÷, π, √, °, ±, ≤, ≥, v.v.). Đảm bảo học sinh đọc được trọn vẹn không bị mã lỗi.

Nếu nội dung đính kèm không đủ dữ kiện cho 22 trạm, bạn hãy tự động sáng tạo thăng hoa thêm các câu hỏi toán học tương tự cùng chủ đề để phủ kín toàn bộ 22 trạm.

Trả về một mảng JSON 22 trạm chuẩn chỉnh theo đúng cấu trúc Schema quy định.`;

        const schema = {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              station: { type: "INTEGER" },
              landscape: { type: "STRING" },
              type: { type: "STRING" },
              questionText: { type: "STRING" },
              options: {
                type: "ARRAY",
                items: { type: "STRING" }
              },
              correctAnswer: { type: "STRING" },
              explanation: { type: "STRING" },
              keywords: {
                type: "ARRAY",
                items: { type: "STRING" }
              },
              subStatements: {
                type: "ARRAY",
                items: {
                  type: "OBJECT",
                  properties: {
                    label: { type: "STRING" },
                    text: { type: "STRING" },
                    correctAnswer: { type: "STRING" }
                  },
                  required: ["label", "text", "correctAnswer"]
                }
              }
            },
            required: ["station", "landscape", "type", "questionText", "correctAnswer", "explanation"]
          }
        };

        const resultText = await callGeminiClient({
          prompt: extractedText ? `Nội dung văn bản trích xuất từ file Word của giáo viên:\n"""\n${extractedText}\n"""\n\n${textPrompt}` : textPrompt,
          fileBase64: extractedText ? undefined : base64Data,
          mimeType: extractedText ? undefined : fileToUpload.type,
          responseMimeType: "application/json",
          responseSchema: schema,
          temperature: 0.6
        });

        const parsed = JSON.parse(resultText || '[]');
        if (Array.isArray(parsed) && parsed.length > 0) {
          questionsData = parsed;
        } else {
          throw new Error('Không bóc tách được câu hỏi từ file.');
        }
      }

      if (questionsData) {
        await saveQuestionsApi(questionsData);
        onUpdateQuestions(questionsData);
        setFeedbackMessage({ 
          type: 'success', 
          text: `Tuyệt vời! Đã trích xuất thành công tài liệu và cập nhật 22 trạm thám hiểm từ file "${fileToUpload.name}"!` 
        });
        setFileToUpload(null);
        setUploadFileName('');
      }
    } catch (err: any) {
      setFeedbackMessage({ 
        type: 'error', 
        text: err.message || 'Lỗi bóc tách tệp tải lên qua AI. Vui lòng thử lại với file hình ảnh, PDF hoặc Word .docx.' 
      });
    } finally {
      setFileProcessing(false);
    }
  };

  // Manual Editor states
  const [editingStation, setEditingStation] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<{
    questionText: string;
    questionImage?: string;
    correctAnswer: string;
    options: string[];
    optionsImages: string[];
    explanation: string;
    explanationImage?: string;
    keywords: string;
    subStatements: SubStatement[];
  }>({
    questionText: '',
    questionImage: '',
    correctAnswer: '',
    options: [],
    optionsImages: [],
    explanation: '',
    explanationImage: '',
    keywords: '',
    subStatements: []
  });

  const [feedbackMessage, setFeedbackMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);

  // Fetch initial analytics student logs
  const fetchStudentLogs = async () => {
    setLoadingLogs(true);
    try {
      const data = await getStudentLogsApi();
      setStudentLogs(data.logs || []);
    } catch (err) {
      console.error("Error fetching logs dashboard:", err);
    } finally {
      setLoadingLogs(false);
    }
  };

  useEffect(() => {
    fetchStudentLogs();
  }, []);

  // Compute stats metrics
  const totalStudents = studentLogs.filter(s => s.completed).length;

  const calculateAverageTime = () => {
    const completed = studentLogs.filter(s => s.completed);
    if (completed.length === 0) return 0;
    const sum = completed.reduce((acc, curr) => acc + curr.timeTakenMinutes, 0);
    return Number((sum / completed.length).toFixed(1));
  };

  const calculateHardestStation = () => {
    // Collect all failures across logs
    const failCounter: Record<number, number> = {};
    studentLogs.forEach(log => {
      if (log.wrongCountAtStation) {
        Object.entries(log.wrongCountAtStation).forEach(([st, count]) => {
          const stNum = Number(st);
          failCounter[stNum] = (failCounter[stNum] || 0) + (count as number);
        });
      }
    });

    let hardest = 13; // default
    let maxFails = 0;
    Object.entries(failCounter).forEach(([st, fails]) => {
      if (fails > maxFails) {
        maxFails = fails;
        hardest = Number(st);
      }
    });
    return hardest;
  };

  const getLeaderboard = () => {
    return [...studentLogs]
      .filter(s => s.completed)
      .sort((a, b) => b.score - a.score || a.timeTakenMinutes - b.timeTakenMinutes)
      .slice(0, 5);
  };

  // Generate Master AI Suggestion / Custom consultation
  const handleGenerateReportSuggestions = async () => {
    setLoadingReport(true);
    setReportMarkdown('');
    try {
      let reportData = '';
      
      // 1. Try server first
      try {
        const response = await fetch('/api/gemini/generate-report-suggestions', {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'x-gemini-api-key': localStorage.getItem('gemini_api_key') || '',
            'x-gemini-model': localStorage.getItem('gemini_selected_model') || ''
          }
        });
        if (response.ok) {
          const data = await response.json();
          reportData = data.report || '';
        }
      } catch (err) {
        console.warn("Server suggestions generation failed, trying client-side...", err);
      }

      // 2. Client-side fallback
      if (!reportData) {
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

        reportData = await callGeminiClient({
          prompt,
          temperature: 0.6
        });
      }

      setReportMarkdown(reportData || '');
    } catch (err: any) {
      setReportMarkdown(`Đang chạy ở chế độ ngoại tuyến nhưng lỗi kết nối AI: ${err.message || err}. Giáo viên nên chú ý ôn tập về tìm ẩn số x và diện tích toàn phần của các khối đa diện.`);
    } finally {
      setLoadingReport(false);
    }
  };

  // Settle dynamic questions generator via Gemini model
  const handleGenerateQuestions = async () => {
    setGeneratingQuestions(true);
    setFeedbackMessage(null);
    try {
      let questionsData;
      
      // 1. Try server first
      try {
        const response = await fetch('/api/gemini/generate-questions', {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'x-gemini-api-key': localStorage.getItem('gemini_api_key') || '',
            'x-gemini-model': localStorage.getItem('gemini_selected_model') || ''
          },
          body: JSON.stringify({ theme: themeInput, grade: gradeInput })
        });
        if (response.ok) {
          const data = await response.json();
          if (data.success && data.questions) {
            questionsData = data.questions;
          }
        }
      } catch (err) {
        console.warn("Server generate questions failed, trying client-side...", err);
      }

      // 2. Client-side fallback
      if (!questionsData) {
        const prompt = `Hãy thiết lập ngân hàng câu hỏi mới gồm đúng 22 trạm cho trò chơi "Truy tìm kho báu". 
Chủ đề yêu cầu: "${themeInput || 'Toán học tổng hợp nâng cao'}". Khối lớp: "${gradeInput || 'Khối 6-7'}".
Các câu hỏi cần tăng dần độ khó từ trạm 1 đến trạm 22 theo đúng cấu trúc ba phân khu sinh cảnh:

* Trạm 1-12 (Rừng rậm): Định dạng câu hỏi là Trắc nghiệm bốn đáp án (Multiple choice). Chỉ có 1 đáp án chính xác trong "options". Giao diện có: "options": ["A...", "B...", "C...", "D..."].
* Trạm 13-16 (Hang động): Định dạng câu hỏi Đúng / Sai (true-false) đặc biệt: mỗi trạm phải có đúng 4 câu hỏi/mệnh đề phụ ký hiệu a), b), c), d) được cấu trúc trong mảng "subStatements" của câu hỏi đó. Mỗi "subStatement" gồm có "label" (ví dụ: "a)"), "text" (nội dung mệnh đề toán học), và "correctAnswer" (chỉ nhận giá trị "Đúng" hoặc "Sai"). Cần đảm bảo ký hiệu toán học ghi sinh động và dễ đọc.
* Trạm 17-22 (Thung lũng sương mù): Định dạng Trả lời ngắn (Short Answer, học sinh viết số hoặc chữ ngắn). Cần ghi nhận một danh sách "keywords" các từ đồng nghĩa/chấp nhận để hệ thống so khớp linh hoạt. Đặc biệt nếu kết quả là số thập phân, hãy thêm cả định dạng ngăn cách chấm và phẩy (ví dụ: "2.5", "2,5").

Trình bày ký hiệu toán học đẹp mắt, rõ ràng và dễ hiểu bằng tiếng Việt chuẩn sư phạm (ví dụ: viết x^2 chẵn, các phân số dạng 3/5 hoặc dùng các ký hiệu unicode rõ ràng như ×, ÷, π, √, °, ±, ≤, ≥, v.v.). Đảm bảo học sinh đọc được trọn vẹn không bị mã lỗi.

Trả về một mảng JSON các đối tượng đúng với schema quy định.`;

        const schema = {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              station: { type: "INTEGER" },
              landscape: { type: "STRING" },
              type: { type: "STRING" },
              questionText: { type: "STRING" },
              options: {
                type: "ARRAY",
                items: { type: "STRING" }
              },
              correctAnswer: { type: "STRING" },
              explanation: { type: "STRING" },
              keywords: {
                type: "ARRAY",
                items: { type: "STRING" }
              },
              subStatements: {
                type: "ARRAY",
                items: {
                  type: "OBJECT",
                  properties: {
                    label: { type: "STRING" },
                    text: { type: "STRING" },
                    correctAnswer: { type: "STRING" }
                  },
                  required: ["label", "text", "correctAnswer"]
                }
              }
            },
            required: ["station", "landscape", "type", "questionText", "correctAnswer", "explanation"]
          }
        };

        const resultText = await callGeminiClient({
          prompt,
          responseMimeType: "application/json",
          responseSchema: schema,
          temperature: 0.7
        });

        const parsed = JSON.parse(resultText || '[]');
        if (Array.isArray(parsed) && parsed.length > 0) {
          questionsData = parsed;
        } else {
          throw new Error("Không thể phân tích dữ liệu câu hỏi từ mô hình AI.");
        }
      }

      if (questionsData) {
        await saveQuestionsApi(questionsData);
        onUpdateQuestions(questionsData);
        setFeedbackMessage({ type: 'success', text: `Đã cập nhật thành công 22 trạm thám hiểm mới cho ${gradeInput}! Chủ đề: "${themeInput}"` });
      }
    } catch (err: any) {
      setFeedbackMessage({ type: 'error', text: err.message || "Tạo câu hỏi thất bại. Hãy kiểm tra khóa GEMINI_API_KEY." });
    } finally {
      setGeneratingQuestions(false);
    }
  };

  // Run doc OCR paste parser
  const handleOcrImport = async () => {
    if (!pastedDocContent.trim()) {
      setFeedbackMessage({ type: 'error', text: 'Vui lòng dán nội dung văn bản đề bài trước khi xử lý OCR.' });
      return;
    }
    setProcessingOcr(true);
    setFeedbackMessage(null);
    try {
      let questionsData;
      
      // 1. Try server first
      try {
        const response = await fetch('/api/gemini/ocr-import', {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'x-gemini-api-key': localStorage.getItem('gemini_api_key') || '',
            'x-gemini-model': localStorage.getItem('gemini_selected_model') || ''
          },
          body: JSON.stringify({ docContent: pastedDocContent })
        });
        if (response.ok) {
          const data = await response.json();
          if (data.success && data.questions) {
            questionsData = data.questions;
          }
        }
      } catch (err) {
        console.warn("Server OCR import failed, trying client-side...", err);
      }

      // 2. Client-side fallback
      if (!questionsData) {
        const prompt = `Bạn nhận được nội dung tài liệu ôn tập toán học sau:
"${pastedDocContent}"

Hãy đóng vai trò Game Master AI để bóc tách (OCR), phân loại và xây dựng lại thành bộ 22 trạm toán học tăng dần độ khó cho trò chơi "Truy tìm kho báu".
Nếu tài liệu không có đủ 22 câu hỏi, hãy tự động sáng tạo thêm các câu hỏi toán học tương tự cùng chủ đề để lấp đầy trọn vẹn 22 trạm sinh cảnh!

Phân khu:
1. Trạm 1-12 (Phân khu Rừng rậm): Định dạng câu hỏi là Trắc nghiệm bốn đáp án (Multiple choice). Chỉ có 1 đáp án chính xác trong "options". Giao diện có: "options": ["A...", "B...", "C...", "D..."].
2. Trạm 13-16 (Phân khu Hang động): Định dạng câu hỏi Đúng / Sai (true-false) đặc biệt: mỗi trạm phải có đúng 4 câu hỏi/mệnh đề phụ ký hiệu a), b), c), d) được cấu trúc trong mảng "subStatements" của câu hỏi đó. Mỗi "subStatement" gồm có "label" (ví dụ: "a)"), "text" (nội dung mệnh đề toán học), và "correctAnswer" (chỉ nhận giá trị "Đúng" hoặc "Sai"). Cần đảm bảo ký hiệu toán học ghi sinh động và dễ đọc.
3. Trạm 17-22 (Phân khu Thung lũng sương mù): Định dạng Trả lời ngắn (Short Answer, học sinh viết số hoặc chữ ngắn). Cần ghi nhận một danh sách "keywords" các từ đồng nghĩa/chấp nhận để hệ thống so khớp linh hoạt. Đặc biệt nếu kết quả là số thập phân, hãy thêm cả định dạng ngăn cách chấm và phẩy (ví dụ: "2.5", "2,5").

Trình bày ký hiệu toán học đẹp mắt, rõ ràng và dễ hiểu bằng tiếng Việt chuẩn sư phạm (ví dụ: viết x^2 chẵn, các phân số dạng 3/5 hoặc dùng các ký hiệu unicode rõ ràng như ×, ÷, π, √, °, ±, ≤, ≥, v.v.). Đảm bảo học sinh đọc được trọn vẹn không bị mã lỗi.

Trả về cấu trúc JSON đúng chuẩn mảng 22 câu hỏi tương thích với schema trò chơi.`;

        const schema = {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              station: { type: "INTEGER" },
              landscape: { type: "STRING" },
              type: { type: "STRING" },
              questionText: { type: "STRING" },
              options: {
                type: "ARRAY",
                items: { type: "STRING" }
              },
              correctAnswer: { type: "STRING" },
              explanation: { type: "STRING" },
              keywords: {
                type: "ARRAY",
                items: { type: "STRING" }
              },
              subStatements: {
                type: "ARRAY",
                items: {
                  type: "OBJECT",
                  properties: {
                    label: { type: "STRING" },
                    text: { type: "STRING" },
                    correctAnswer: { type: "STRING" }
                  },
                  required: ["label", "text", "correctAnswer"]
                }
              }
            },
            required: ["station", "landscape", "type", "questionText", "correctAnswer", "explanation"]
          }
        };

        const resultText = await callGeminiClient({
          prompt,
          responseMimeType: "application/json",
          responseSchema: schema,
          temperature: 0.6
        });

        const parsed = JSON.parse(resultText || '[]');
        if (Array.isArray(parsed) && parsed.length > 0) {
          questionsData = parsed;
        } else {
          throw new Error("Không thể phân tích dữ liệu câu hỏi từ mô hình AI.");
        }
      }

      if (questionsData) {
        await saveQuestionsApi(questionsData);
        onUpdateQuestions(questionsData);
        setFeedbackMessage({ type: 'success', text: 'Đã bóc tách văn bản đề thi và đưa vào hệ thống thám hiểm 22 trạm một cách cân đối!' });
        setPastedDocContent('');
      }
    } catch (err: any) {
      setFeedbackMessage({ type: 'error', text: err.message || 'Không thể xử lý OCR. Kiểm tra đầu vào và API Key.' });
    } finally {
      setProcessingOcr(false);
    }
  };

  // Settle reset to baseline
  const handleResetBaseline = async () => {
    if (!confirm("Bạn có chắc chắn muốn khôi phục lại ngân hàng câu hỏi gốc gồm 22 trạm toán học điển hình không? All thay đổi sẽ bị ghi đè.")) return;
    try {
      const data = await resetQuestionsApi();
      if (data.success) {
        onUpdateQuestions(data.questions);
        onChangeGameActive?.(false); // Set to inactive when reset!
        setFeedbackMessage({ type: 'success', text: 'Khôi phục ngân hàng câu hỏi gốc thành công và đã hoàn trả trạng thái trò chơi về chưa kích hoạt!' });
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Settle Question Editing State
  const startEditQuestion = (q: Question) => {
    setEditingStation(q.station);
    setEditForm({
      questionText: q.questionText,
      questionImage: q.questionImage || '',
      correctAnswer: q.correctAnswer,
      options: q.options || [],
      optionsImages: q.optionsImages || (q.options ? q.options.map(() => '') : []),
      explanation: q.explanation,
      explanationImage: q.explanationImage || '',
      keywords: q.keywords ? q.keywords.join(', ') : '',
      subStatements: q.subStatements ? JSON.parse(JSON.stringify(q.subStatements)) : []
    });
  };

  const handleSaveQuestionEdit = async () => {
    if (!editingStation) return;
    
    const updatedQuestions = questions.map(q => {
      if (q.station === editingStation) {
        return {
          ...q,
          questionText: editForm.questionText,
          questionImage: editForm.questionImage || undefined,
          correctAnswer: editForm.correctAnswer,
          options: editForm.options.length > 0 ? editForm.options : undefined,
          optionsImages: editForm.optionsImages.length > 0 ? editForm.optionsImages : undefined,
          explanation: editForm.explanation,
          explanationImage: editForm.explanationImage || undefined,
          keywords: editForm.keywords ? editForm.keywords.split(',').map(k => k.trim()).filter(Boolean) : undefined,
          subStatements: editForm.subStatements.length > 0 ? editForm.subStatements : undefined
        };
      }
      return q;
    });

    try {
      const data = await saveQuestionsApi(updatedQuestions);
      if (data.success) {
        onUpdateQuestions(updatedQuestions);
        setEditingStation(null);
        setFeedbackMessage({ type: 'success', text: `Cập nhật thành công và đồng bộ Trạm ${editingStation}!` });
      } else {
        throw new Error('Lỗi lưu dữ liệu');
      }
    } catch (err: any) {
      setFeedbackMessage({ type: 'error', text: `Không thể lưu thay đổi: ${err.message}` });
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto py-6 px-4 font-sans text-left">
      
      {/* Title Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5 mb-4">
        <div>
          <h2 className="text-2xl font-display font-black text-slate-900 flex items-center gap-2">
            <Settings2 className="w-6 h-6 text-emerald-600" />
            Văn Phòng Bản Quyền & Quản Trị Hệ Thống
          </h2>
          <p className="text-slate-500 text-xs mt-1">
            Chào mừng Thầy <b>Phạm Văn Dũng</b>. Đây là nơi phân tích dữ liệu làm bài và thiết lập ngân hàng câu hỏi 22 trạm sinh cảnh của học sinh.
          </p>
        </div>

        <div className="flex gap-2 shrink-0">
          <button
            onClick={fetchStudentLogs}
            className="p-2 border border-slate-200 hover:bg-slate-50 transition rounded-lg text-slate-600 flex items-center gap-1 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingLogs ? 'animate-spin' : ''}`} />
            Đồng bộ dữ liệu
          </button>
          <button
            onClick={handleResetBaseline}
            className="p-2 border border-red-200 hover:bg-red-50 text-red-600 transition rounded-lg text-xs font-semibold cursor-pointer"
            title="Khôi phục ngân hàng câu hỏi mốc và đặt trạng thái trò chơi về chưa kích hoạt"
          >
            Khôi phục gốc (22 Trạm)
          </button>
        </div>
      </div>

      {/* Game Creation & Activation Live Status bar */}
      <div className={`p-4 rounded-2xl mb-6 border-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 transition ${
        isGameActive 
          ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900' 
          : 'bg-indigo-50/80 border-indigo-200 text-indigo-900'
      }`}>
        <div className="space-y-1 text-left">
          <div className="flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${isGameActive ? 'bg-emerald-500 animate-ping' : 'bg-slate-400 animate-pulse'}`}></span>
            <span className={`text-xs font-black uppercase tracking-wider ${isGameActive ? 'text-emerald-700' : 'text-indigo-700'}`}>
              Trực tuyến: {isGameActive ? '🟢 ĐÃ XUẤT BẢN ĐỀ THI & PHÁT HÀNH' : '⚪ ĐANG LÀ BẢN NHÁP (DS CHƯA XUẤT BẢN)'}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 font-medium">
            {isGameActive 
              ? 'Học sinh đang có thể trực tiếp làm bài thám hiểm 22 trạm trực tuyến. Mọi chỉnh sửa sẽ hiển thị ngay lập tức.' 
              : 'Trò chơi chưa được xuất bản. Học sinh sẽ chưa thể tìm thấy hoặc tham gia các trạm thám hiểm mới cho đến khi Thầy bấm nút "Xuất Bản".'}
          </p>
        </div>
        
        <div className="shrink-0 flex gap-2 w-full sm:w-auto">
          {isGameActive ? (
            <button
              onClick={() => {
                onChangeGameActive?.(false);
                setFeedbackMessage({ type: 'success', text: '⏸️ Đã tạm ngừng xuất bản. Học sinh tạm thời không thể làm đề thi.' });
              }}
              className="w-full sm:w-auto px-4 py-2 border-2 border-slate-300 hover:border-slate-400 text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-50 transition rounded-lg text-xs font-black cursor-pointer shadow-sm text-center"
            >
              ⏸️ Tạm hoãn trò chơi
            </button>
          ) : (
            <button
              onClick={() => {
                onChangeGameActive?.(true);
                setFeedbackMessage({ type: 'success', text: '🚀 Xuất bản đề thi thành công! Học sinh đã có thể tham gia thám hiểm trực tuyến.' });
              }}
              className="w-full sm:w-auto px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white transition rounded-lg text-xs font-black cursor-pointer shadow-sm text-center animate-pulse"
            >
              🚀 Xuất Bản Đề Thi & Phát Hành
            </button>
          )}
        </div>
      </div>

      {/* Custom Game Duration Limit configuration panel */}
      <div className="p-4 bg-white border border-slate-200/95 rounded-2xl mb-6 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-indigo-600" />
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">
              Cài đặt Thời gian thám hiểm của học sinh
            </h4>
          </div>
          <p className="text-[11px] text-slate-500 font-medium">
            Thiết lập thời hạn làm bài đếm ngược tự động. Khi hết giờ trò chơi sẽ khóa và kết thúc. Nhập <b>0</b> để thi đấu <b>không giới hạn thời gian</b>.
          </p>
        </div>

        <div className="w-full md:w-auto flex flex-wrap items-center gap-3">
          {/* Preset Buttons */}
          <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-lg shrink-0">
            {[0, 15, 30, 45, 60, 90].map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => onChangeGameTimeLimit?.(mins)}
                className={`py-1 px-2.5 rounded-md text-[10px] font-black cursor-pointer transition ${
                  gameTimeLimit === mins
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-200'
                }`}
              >
                {mins === 0 ? 'Vô hạn (∞)' : `${mins} phút`}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 w-full sm:w-auto mt-2 sm:mt-0">
            <span className="text-[10px] font-bold text-slate-400 uppercase shrink-0">Tự nhập số bất kì:</span>
            <input
              type="number"
              min="0"
              max="999"
              value={gameTimeLimit === 0 ? '' : gameTimeLimit}
              placeholder="0 (Vô hạn)"
              onChange={(e) => {
                const val = e.target.value === '' ? 0 : parseInt(e.target.value);
                if (!isNaN(val) && val >= 0) {
                  onChangeGameTimeLimit?.(val);
                }
              }}
              className="w-20 border border-slate-200 rounded-lg py-1 px-2 text-center font-black text-xs text-indigo-700 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-inner"
            />
            <span className="text-[10px] font-bold text-slate-500 font-sans">phút</span>
          </div>
        </div>
      </div>

      {/* Main Tabs Navigation */}
      <div className="flex border-b border-slate-200 mb-6 gap-1 bg-slate-100 p-1.5 rounded-xl">
        <button
          onClick={() => setActiveTab('analytics')}
          className={`flex-1 md:flex-none flex items-center justify-center gap-1.5 py-2.5 px-5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
            activeTab === 'analytics'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <BarChart3 className="w-4 h-4 text-emerald-600" />
          Dashboard Phân Tích
        </button>
        
        <button
          onClick={() => setActiveTab('questions-bank')}
          className={`flex-1 md:flex-none flex items-center justify-center gap-1.5 py-2.5 px-5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
            activeTab === 'questions-bank'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <FileText className="w-4 h-4 text-indigo-600" />
          Quản Lý 22 Trạm Đề
        </button>

        <button
          onClick={() => setActiveTab('gemini-tools')}
          className={`flex-1 md:flex-none flex items-center justify-center gap-1.5 py-2.5 px-5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
            activeTab === 'gemini-tools'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Sparkles className="w-4 h-4 text-amber-500 animate-pulse" />
          Công Cụ Sinh Đề Gemini AI
        </button>
      </div>

      {/* Global alert feedback */}
      <AnimatePresence>
        {feedbackMessage && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={`p-4 rounded-xl text-xs font-medium mb-6 ${
              feedbackMessage.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-100' : 'bg-red-50 text-red-800 border border-red-100'
            }`}
          >
            {feedbackMessage.text}
          </motion.div>
        )}
      </AnimatePresence>

      {/* TAB: Dashboard Reports */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          
          {/* Quick Metrics Cards Row */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            
            {/* Metric 1 */}
            <div className="bg-white p-5 border border-slate-200 rounded-2xl shadow-sm text-left">
              <span className="text-[10px] text-slate-400 uppercase tracking-wider font-extrabold block">Đã Hoàn Thành Thám Hiểm</span>
              <strong className="text-4xl font-display font-black text-slate-900 block mt-1">{totalStudents} em</strong>
              <div className="text-[11px] text-slate-500 mt-2 flex items-center gap-1">
                <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>Trên tổng số {studentLogs.length} kết nối</span>
              </div>
            </div>

            {/* Metric 2 */}
            <div className="bg-white p-5 border border-slate-200 rounded-2xl shadow-sm text-left">
              <span className="text-[10px] text-slate-400 uppercase tracking-wider font-extrabold block">Thời Gian Hoàn Thành Trung Bình</span>
              <strong className="text-4xl font-display font-black text-slate-900 block mt-1">{calculateAverageTime()} Phút</strong>
              <div className="text-[11px] text-slate-500 mt-2 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-indigo-500" />
                <span>Dựa trên logs chơi của học sinh</span>
              </div>
            </div>

            {/* Metric 3 */}
            <div className="bg-white p-5 border border-slate-200 rounded-2xl shadow-sm text-left">
              <span className="text-[10px] text-slate-400 uppercase tracking-wider font-extrabold block">Cửa Ải Thử Thách Khó Nhất</span>
              <strong className="text-4xl font-display font-black text-red-600 block mt-1">Trạm {calculateHardestStation()}</strong>
              <div className="text-[11px] text-slate-500 mt-2 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 text-red-500" />
                <span>Học sinh ghi nhận nhiều lỗi nhất</span>
              </div>
            </div>

            {/* Metric 4 */}
            <div className="bg-white p-5 border border-emerald-100 rounded-2xl shadow-emerald-100/50 block shadow text-left bg-gradient-to-br from-white to-emerald-50/20">
              <span className="text-[10px] text-emerald-800 uppercase tracking-wider font-extrabold block">AI Master Teacher Coach</span>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Nhấn tư vấn để Gemini tự động bóc phân tích chuyên đề yếu của lớp học.
              </p>
              <button
                onClick={handleGenerateReportSuggestions}
                disabled={loadingReport}
                className="mt-3 bg-slate-900 hover:bg-slate-800 text-white disabled:opacity-50 py-1.5 px-4 rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-yellow-400" />
                Yêu cầu AI tư vấn
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Leaderboard Table (Left 7 cols) */}
            <div className="lg:col-span-7 bg-white p-5 border border-slate-200 rounded-2xl shadow-sm">
              <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider border-b border-slate-100 pb-3 mb-4">
                Bảng xếp hạng Nhà Thám Hiểm xuất sắc thực tế
              </h3>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 uppercase tracking-wider font-bold">
                      <th className="p-3 rounded-l-lg">Học sinh</th>
                      <th className="p-3">Lớp</th>
                      <th className="p-3 text-center">Tổng Điểm</th>
                      <th className="p-3 text-center">Thời Gian Làm</th>
                      <th className="p-3 text-right rounded-r-lg">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {getLeaderboard().map((student, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50">
                        <td className="p-3 font-semibold text-slate-900 flex items-center gap-2">
                          <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                            idx === 0 ? 'bg-yellow-100 text-yellow-800 border border-yellow-300' :
                            idx === 1 ? 'bg-slate-100 text-slate-800' :
                            'bg-amber-50 text-amber-900'
                          }`}>
                            {idx + 1}
                          </span>
                          {student.name}
                        </td>
                        <td className="p-3 font-mono text-slate-600">{student.className}</td>
                        <td className="p-3 text-center font-bold text-emerald-600">{student.score} Đ</td>
                        <td className="p-3 text-center font-mono text-slate-600">{student.timeTakenMinutes} phút</td>
                        <td className="p-3 text-right">
                          <span className="bg-emerald-50 text-emerald-800 text-[10px] font-bold py-0.5 px-2 rounded-full border border-emerald-200">
                            Hoàn thành
                          </span>
                        </td>
                      </tr>
                    ))}
                    {getLeaderboard().length === 0 && (
                      <tr>
                        <td colSpan={5} className="text-slate-400 py-8 text-center font-medium italic">
                          Chưa có học sinh nào hoàn thành. Hãy gửi đường link học sinh trải nghiệm để thu hoạch kết quả!
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* AI Advisor Container (Right 5 cols) - REQUIREMENT FORMAT B */}
            <div className="lg:col-span-5 bg-slate-900 text-slate-100 p-5 rounded-2xl border border-slate-800 shadow-xl relative overflow-hidden flex flex-col justify-between">
              <div className="absolute top-2 right-2 text-8xl opacity-5 pointer-events-none">🧙</div>
              
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-yellow-400 uppercase tracking-widest border-b border-slate-800 pb-3 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-yellow-400 animate-pulse" />
                  <span>AI Game Master Advisor</span>
                </h3>

                <div className="text-xs text-slate-300 leading-relaxed font-sans max-h-[380px] overflow-y-auto space-y-4 whitespace-pre-wrap">
                  {loadingReport ? (
                    <div className="flex flex-col items-center justify-center py-12 gap-3">
                      <RefreshCw className="w-8 h-8 animate-spin text-yellow-400" />
                      <span className="text-xs text-slate-400 italic">Gemini AI đang dò tìm logs cấu phần toán học học sinh...</span>
                    </div>
                  ) : reportMarkdown ? (
                    <div className="prose prose-invert prose-xs text-slate-200 bg-slate-900/40 border border-slate-800 rounded-xl p-4">
                      {/* Standard Markdown elements parser */}
                      <div className="space-y-4">
                        {reportMarkdown.split('\n').map((line, lIdx) => {
                          if (line.startsWith('###')) {
                            return <h4 key={lIdx} className="text-sm font-bold text-yellow-400 mt-4 uppercase border-b border-slate-800 pb-1">{line.replace('###', '')}</h4>;
                          }
                          if (line.startsWith('* **') || line.startsWith('- **')) {
                            const cleanLine = line.replace(/^[\s*-]+/, '');
                            const splitBold = cleanLine.split('**');
                            return (
                              <p key={lIdx} className="pl-3 border-l-2 border-emerald-500 py-0.5">
                                <span className="font-bold text-slate-200">{splitBold[1]}</span>
                                <span>{splitBold.slice(2).join('**')}</span>
                              </p>
                            );
                          }
                          return <p key={lIdx} className="leading-relaxed text-slate-300">{line}</p>;
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="py-12 text-center text-slate-500">
                      <BookOpen className="w-12 h-12 text-slate-800 mx-auto mb-3" />
                      <p className="font-medium text-xs">Phân tích chuyên sâu tự động hóa học tập từ dữ liệu của học sinh Phạm Văn Dũng.</p>
                      <button
                        onClick={handleGenerateReportSuggestions}
                        className="mt-4 bg-slate-800 hover:bg-slate-700 text-yellow-400 font-bold px-4 py-2 rounded-lg transition"
                      >
                        NÀO TỬ VẤN COCHING NGAY
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <footer className="mt-4 text-[10px] text-slate-400 border-t border-slate-800 pt-3 flex justify-between">
                <span>Dữ liệu logs: {studentLogs.length} bản ghi</span>
                <span>Báo cáo thuộc: PV Dũng</span>
              </footer>
            </div>

          </div>

        </div>
      )}

      {/* TAB: Questions Spreadsheet Manual Editor */}
      {activeTab === 'questions-bank' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">Ngân hàng 22 Trạm đề chi tiết</h3>
              <p className="text-slate-400 text-[11px] font-medium mt-0.5">Giáo viên có thể bấm trực tiếp nút CHỈNH SỬA để biên tập đề học của từng trạm.</p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs divide-y divide-slate-150">
              <thead>
                <tr className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider border-b border-slate-250">
                  <th className="p-3 w-16 text-center">Trạm</th>
                  <th className="p-3 w-32 border-l border-slate-200">Sinh Cảnh</th>
                  <th className="p-3 w-28">Thể Loại</th>
                  <th className="p-3">Nội Dung Đề Bài</th>
                  <th className="p-3 w-40">Đáp Án Đúng</th>
                  <th className="p-3 w-20 text-center rounded-r-lg">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-sans">
                {questions.map((q) => (
                  <tr key={q.station} className="hover:bg-slate-50/40">
                    <td className="p-3 text-center">
                      <span className="bg-slate-900 text-white font-bold w-6 h-6 rounded-full inline-flex items-center justify-center font-mono">
                        {q.station}
                      </span>
                    </td>
                    <td className="p-3 border-l border-slate-200 font-semibold">{q.landscape}</td>
                    <td className="p-3 font-mono text-[10px] text-slate-700 uppercase">{q.type}</td>
                    <td className="p-3">
                      <p className="font-bold text-slate-900 leading-relaxed">{q.questionText}</p>
                      {q.options && (
                        <div className="flex gap-1.5 mt-1.5 flex-wrap">
                          {q.options.map((opt, i) => (
                            <span key={i} className="bg-slate-100 text-slate-600 text-[10px] py-0.5 px-2 rounded font-medium border border-slate-200">
                              {opt}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="p-3 font-semibold text-emerald-700 bg-emerald-50/20">{q.correctAnswer}</td>
                    <td className="p-3 text-center">
                      <button
                        onClick={() => startEditQuestion(q)}
                        className="bg-slate-100 hover:bg-slate-200 p-2 rounded-lg text-slate-700 hover:text-slate-950 transition cursor-pointer"
                        title="Chỉnh sửa câu hỏi trạm này"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Action Card: Teacher completely finished making exam papers, hit Publish! */}
          <div className="p-4 bg-indigo-50/50 border border-indigo-100 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-4 mt-2">
            <div className="text-left space-y-0.5">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1.5 font-sans">
                <span>📢 Bạn đã chế tác & kiểm tra xong nội dung 22 trạm?</span>
              </h4>
              <p className="text-[11px] text-slate-500 font-medium">
                Nhấp nút bên phải để chính thức <b>Xuất Bản & Phát Hành</b> bộ đề này làm nhiệm vụ trực tuyến cho học sinh làm bài thám hiểm.
              </p>
            </div>
            <div className="shrink-0">
              {isGameActive ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg flex items-center gap-1 font-sans">
                    🟢 Đang Trực Tuyến
                  </span>
                  <button
                    onClick={() => {
                      onChangeGameActive?.(false);
                      setFeedbackMessage({ type: 'success', text: '⏸️ Đã tạm ngưng xuất bản đề thi.' });
                    }}
                    className="text-[11px] text-red-500 hover:text-red-700 font-bold bg-white border border-red-200 hover:bg-red-50 px-3 py-1.5 rounded-lg transition shrink-0 cursor-pointer"
                  >
                    Tạm dừng
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => {
                    onChangeGameActive?.(true);
                    setFeedbackMessage({ type: 'success', text: '🚀 Xuất bản đề thi thành công! Học sinh đã có thể truy cập thám hiểm trực tuyến.' });
                  }}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-705 text-white font-extrabold text-xs uppercase rounded-xl transition shadow-md shadow-emerald-500/10 cursor-pointer flex items-center gap-1.5 animate-pulse"
                >
                  🚀 Xuất Bản Đề Thi Ngay
                </button>
              )}
            </div>
          </div>

          {/* Inline Edit Modal/Drawer overlay */}
          <AnimatePresence>
            {editingStation !== null && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 bg-black/45 backdrop-blur-sm flex items-center justify-center z-50 p-4"
              >
                <motion.div 
                  initial={{ scale: 0.95 }}
                  animate={{ scale: 1 }}
                  exit={{ scale: 0.95 }}
                  className="bg-white border rounded-2xl shadow-xl max-w-2xl w-full p-6 text-left space-y-4"
                >
                  <h3 className="text-base font-bold text-slate-950 flex items-center justify-between border-b pb-2">
                    <span>BIÊN TẬP THÔNG SỐ: TRẠM {editingStation}</span>
                    <button onClick={() => setEditingStation(null)} className="text-slate-400 hover:text-slate-950 font-bold">✕</button>
                  </h3>

                  <div className="space-y-4 text-xs text-slate-700 max-h-[68vh] overflow-y-auto pr-2 scrollbar-thin">
                    <div>
                      <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Nội dung câu hỏi</label>
                      <textarea
                        value={editForm.questionText}
                        onChange={(e) => setEditForm({ ...editForm, questionText: e.target.value })}
                        rows={3}
                        className="w-full border border-slate-200 rounded-lg p-2 focus:outline-none focus:ring-1 focus:ring-emerald-500 font-medium text-slate-900 bg-slate-50"
                      />
                      <div className="mt-2 text-slate-900">
                        <ImageUploader 
                          label="Tải Ảnh đề bài (Đồ thị / Hình vẽ hình học không gian / Công thức toán phức tạp)" 
                          value={editForm.questionImage} 
                          onChange={(val) => setEditForm({ ...editForm, questionImage: val })} 
                        />
                      </div>
                    </div>

                    {editForm.options.length > 0 && (
                      <div className="space-y-2.5 border-t pt-3 border-slate-100">
                        <label className="block text-[10px] uppercase font-bold text-slate-500">Các lựa chọn phương án & Hình ảnh (Có thể điền text, tải ảnh, hoặc cả hai)</label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          {editForm.options.map((opt, oIdx) => {
                            const labels = ['A', 'B', 'C', 'D'];
                            return (
                              <div key={oIdx} className="p-2.5 border border-slate-200 rounded-xl space-y-2 bg-slate-50/50">
                                <span className="font-bold text-[10px] text-indigo-700 block">Phương án {labels[oIdx]} (Text)</span>
                                <input
                                  type="text"
                                  value={opt}
                                  onChange={(e) => {
                                    const newOpts = [...editForm.options];
                                    newOpts[oIdx] = e.target.value;
                                    setEditForm({ ...editForm, options: newOpts });
                                  }}
                                  className="w-full border border-slate-200 rounded-lg p-2 focus:outline-none focus:ring-1 focus:ring-emerald-500 font-medium text-xs text-slate-900 bg-white"
                                />
                                <ImageUploader 
                                  label={`Ảnh đính kèm cho phương án ${labels[oIdx]}`} 
                                  value={editForm.optionsImages?.[oIdx]} 
                                  onChange={(val) => {
                                    const newImgOpts = [...(editForm.optionsImages || [])];
                                    newImgOpts[oIdx] = val;
                                    setEditForm({ ...editForm, optionsImages: newImgOpts });
                                  }} 
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {editForm.subStatements.length > 0 && (
                      <div className="space-y-3 border-t pt-3 border-slate-100">
                        <label className="block text-[10px] uppercase font-bold text-slate-500">Mệnh đề phụ Đúng / Sai & Hình ảnh đính kèm</label>
                        <div className="space-y-3">
                          {editForm.subStatements.map((sub, sIdx) => {
                            return (
                              <div key={sIdx} className="p-3 border border-slate-200 rounded-xl space-y-2.5 bg-slate-50/70">
                                <div className="flex justify-between items-center bg-slate-100/55 p-1.5 rounded-lg">
                                  <span className="font-extrabold text-xs text-violet-700">Mệnh đề phụ {sub.label}</span>
                                  <select
                                    value={sub.correctAnswer}
                                    onChange={(e) => {
                                      const newSubs = [...editForm.subStatements];
                                      newSubs[sIdx].correctAnswer = e.target.value as 'Đúng' | 'Sai';
                                      setEditForm({ ...editForm, subStatements: newSubs });
                                    }}
                                    className="border border-slate-200 rounded-md py-1 px-2 font-bold text-xs bg-white text-slate-800"
                                  >
                                    <option value="Đúng">🟢 Đúng</option>
                                    <option value="Sai">🔴 Sai</option>
                                  </select>
                                </div>
                                <input
                                  type="text"
                                  value={sub.text}
                                  onChange={(e) => {
                                    const newSubs = [...editForm.subStatements];
                                    newSubs[sIdx].text = e.target.value;
                                    setEditForm({ ...editForm, subStatements: newSubs });
                                  }}
                                  className="w-full border border-slate-205 rounded-lg p-2 focus:outline-none focus:ring-1 focus:ring-emerald-500 font-medium text-xs text-slate-900 bg-white"
                                  placeholder={`Nhập mệnh đề phụ ${sub.label}`}
                                />
                                <ImageUploader 
                                  label={`Ảnh minh họa cho mệnh đề phụ ${sub.label}`} 
                                  value={sub.subImage} 
                                  onChange={(val) => {
                                    const newSubs = [...editForm.subStatements];
                                    newSubs[sIdx].subImage = val;
                                    setEditForm({ ...editForm, subStatements: newSubs });
                                  }} 
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="space-y-2 border-t pt-3 border-slate-100">
                      <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Đáp án đúng chính xác</label>
                      <input
                        type="text"
                        value={editForm.correctAnswer}
                        onChange={(e) => setEditForm({ ...editForm, correctAnswer: e.target.value })}
                        className="w-full border border-slate-200 rounded-lg p-2 focus:outline-none focus:ring-1 focus:ring-emerald-500 font-medium text-slate-900 bg-slate-50"
                      />
                    </div>

                    <div className="space-y-2 border-t pt-3 border-slate-100">
                      <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Lời giải đáp chi tiết từ Game Master</label>
                      <textarea
                        value={editForm.explanation}
                        onChange={(e) => setEditForm({ ...editForm, explanation: e.target.value })}
                        rows={2}
                        className="w-full border border-slate-200 rounded-lg p-2 focus:outline-none focus:ring-1 focus:ring-emerald-500 font-medium text-slate-900 bg-slate-50"
                      />
                      <div className="mt-1">
                        <ImageUploader 
                          label="Tải Ảnh đính kèm cho phần lý giải thích (Giải nghĩa đồ thị / Lập luận chi tiết)" 
                          value={editForm.explanationImage} 
                          onChange={(val) => setEditForm({ ...editForm, explanationImage: val })} 
                        />
                      </div>
                    </div>

                    {editingStation >= 17 && (
                      <div className="space-y-2 border-t pt-3 border-slate-100 font-sans">
                        <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Từ Khóa NLP đồng nghĩa bổ trợ (Cách nhau bằng dấu phẩy)</label>
                        <input
                          type="text"
                          placeholder="Ví dụ: 36, ba mươi sáu, ba muoi sau"
                          value={editForm.keywords}
                          onChange={(e) => setEditForm({ ...editForm, keywords: e.target.value })}
                          className="w-full border border-slate-200 rounded-lg p-2 focus:outline-none focus:ring-1 focus:ring-emerald-500 font-medium text-slate-900 bg-slate-50"
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2 justify-end pt-3">
                    <button
                      onClick={() => setEditingStation(null)}
                      className="px-4 py-2 border rounded-lg hover:bg-slate-50 text-xs font-semibold"
                    >
                      Hủy bỏ
                    </button>
                    <button
                      onClick={handleSaveQuestionEdit}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold"
                    >
                      Lưu thay đổi
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* TAB: Gemini AI Generative Tools */}
      {activeTab === 'gemini-tools' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          
          {/* Section A: Prompt generative math generator */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-3">
              <Sparkles className="w-4 h-4 text-amber-500 animate-pulse" />
              Tự động hóa sinh trọn vẹn đề thám hiểm 22 Trạm
            </h3>
            
            <p className="text-slate-500 text-xs leading-relaxed">
              Nhập khối lớp và chủ điểm toán học, Gemini sẽ thiết kế trọn bộ 22 thử thách toán học liên hoàn bao gồm: lý thuyết, tính nhanh, hình học, đố vui... tăng dần độ khó đúng theo sinh cảnh phân khu của game thám hiểm!
            </p>

            <div className="space-y-4 text-xs text-slate-700">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Khối Lớp</label>
                  <input
                    type="text"
                    placeholder="Ví dụ: Khối lớp 6"
                    value={gradeInput}
                    onChange={(e) => setGradeInput(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg p-2.5 focus:outline-none focus:ring-1 focus:ring-emerald-500 font-medium text-slate-900 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Thời Đại / Chủ Điểm Giáo dục</label>
                  <input
                    type="text"
                    placeholder="Ví dụ: Ôn thi học kỳ II hình học & số học"
                    value={themeInput}
                    onChange={(e) => setThemeInput(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg p-2.5 focus:outline-none focus:ring-1 focus:ring-emerald-500 font-medium text-slate-900 bg-slate-50"
                  />
                </div>
              </div>

              <button
                onClick={handleGenerateQuestions}
                disabled={generatingQuestions}
                className="w-full bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-amber-400 font-bold py-3 px-4 rounded-xl shadow-lg transition flex items-center justify-center gap-1.5 cursor-pointer text-xs"
              >
                <Sparkles className="w-4 h-4 text-yellow-500 shrink-0" />
                {generatingQuestions ? 'GEMINI AI ĐANG SÁNG TÁC 22 TRẠM...' : 'BẤM ĐỂ AI TỰ ĐỘNG SẢN XUẤT ĐỀ THI'}
              </button>
            </div>
          </div>

          {/* Section B: Document bóc tách (OCR / Doc simulated parser) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-100 pb-3">
              <UploadCloud className="w-4 h-4 text-indigo-500" />
              Tải Đề Bài Học / Tài Liệu Soạn Đề (OCR & File Parser)
            </h3>

            <p className="text-slate-500 text-xs leading-relaxed">
              Tải lên tài liệu của bạn (hỗ trợ **Word .docx, PDF, hình ảnh PNG/JPG**) hoặc dán trực tiếp đề bài nháp. AI Game Master tích hợp OCR chuyên sâu giúp **đọc hiểu chuẩn xác ký hiệu toán học**, tự động thiết kế hoàn chỉnh hệ thống 22 trạm thám hiểm sinh cảnh!
            </p>

            <div className="space-y-4 text-xs text-slate-700">
              {/* Option 1: File Uploader */}
              <div className="border border-indigo-100 bg-indigo-50/20 rounded-xl p-3.5 space-y-3">
                <span className="block text-[10px] font-bold text-indigo-700 uppercase tracking-wider">Cách 1: Tải File Đính Kèm (Word, PDF, PNG/JPG)</span>
                
                <div className="flex items-center justify-center w-full">
                  <label className="flex flex-col items-center justify-center w-full h-24 border-2 border-slate-350 border-dashed rounded-lg cursor-pointer bg-slate-50 hover:bg-slate-100/70 transition-all p-3 relative">
                    <div className="flex flex-col items-center justify-center pt-2 pb-3 text-center">
                      <UploadCloud className="w-6 h-6 text-slate-400 mb-1" />
                      <p className="text-xs text-slate-600 font-semibold">Bấm để chọn file đính kèm</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">Hỗ trợ: .docx, .pdf, .png, .jpg (Tối đa 10MB)</p>
                    </div>
                    <input 
                      type="file" 
                      accept=".docx,.pdf,.png,.jpg,.jpeg" 
                      onChange={(e) => {
                        if (e.target.files && e.target.files[0]) {
                          setFileToUpload(e.target.files[0]);
                          setUploadFileName(e.target.files[0].name);
                        }
                      }} 
                      className="hidden" 
                    />
                  </label>
                </div>

                {uploadFileName && (
                  <div className="bg-white border rounded-lg p-2.5 flex items-center justify-between shadow-xs">
                    <div className="flex items-center gap-2 overflow-hidden mr-2">
                      <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="text-xs text-slate-800 font-medium truncate" title={uploadFileName}>
                        {uploadFileName}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setFileToUpload(null);
                        setUploadFileName('');
                      }}
                      className="text-slate-400 hover:text-red-500 transition font-bold text-sm px-1"
                    >
                      ✕
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleFileUploadAndImport}
                  disabled={fileProcessing || !fileToUpload}
                  className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold py-2 px-3 rounded-lg transition flex items-center justify-center gap-1.5 cursor-pointer text-xs shadow-sm shadow-indigo-600/10"
                >
                  {fileProcessing ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>AI ĐANG TRÍCH XUẤT CÔNG THỨC TOÁN & TẠO ĐỀ...</span>
                    </>
                  ) : (
                    <>
                      <UploadCloud className="w-4 h-4" />
                      <span>NẠP ĐỀ TỪ FILE ĐÍNH KÈM</span>
                    </>
                  )}
                </button>
              </div>

              {/* Option 2: Paste plain text */}
              <div className="border border-slate-200 bg-slate-55/40 rounded-xl p-3.5 space-y-3">
                <span className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">Cách 2: Dán Văn bản Đề Nháp / Giáo trình nhanh</span>
                
                <textarea
                  placeholder="Dán văn bản đề bài nháp hoặc công thức toán tại đây..."
                  value={pastedDocContent}
                  onChange={(e) => setPastedDocContent(e.target.value)}
                  rows={3}
                  className="w-full border border-slate-200 rounded-lg p-2.5 focus:outline-none focus:ring-1 focus:ring-emerald-500 font-medium text-slate-900 bg-slate-50"
                />

                <button
                  onClick={handleOcrImport}
                  disabled={processingOcr}
                  className="w-full bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-amber-400 font-bold py-2 px-3 rounded-lg transition flex items-center justify-center gap-1 cursor-pointer text-xs"
                >
                  {processingOcr ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>AI ĐANG QUÉT & BÓC TÁCH ĐỀ THI...</span>
                    </>
                  ) : (
                    <>
                      <span>XỬ LÝ OCR TỪ VĂN BẢN DÁN</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

        </div>
      )}

    </div>
  );
}
