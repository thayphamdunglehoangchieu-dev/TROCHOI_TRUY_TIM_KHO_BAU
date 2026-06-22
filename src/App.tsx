import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Trophy, 
  Settings, 
  Users, 
  HelpCircle, 
  Sparkles, 
  MapPin, 
  Tv2, 
  ShieldCheck, 
  Lock, 
  BookOpen, 
  RefreshCw,
  Key,
  Check,
  AlertTriangle,
  X
} from 'lucide-react';
import StudentAdventure from './components/StudentAdventure';
import TeacherPanel from './components/TeacherPanel';
import { Question } from './types';
import { 
  getQuestionsApi, 
  syncGameStatusApi, 
  syncGameTimeLimitApi 
} from './utils/apiFallback';

export default function App() {
  const [currentRole, setCurrentRole] = useState<'student' | 'teacher'>('student');
  const [questions, setQuestions] = useState<Question[]>([]);
  const [isGameActive, setIsGameActive] = useState(false);
  const [gameTimeLimit, setGameTimeLimit] = useState<number>(30); // Default to 30 minutes, 0 means unlimited
  const [loading, setLoading] = useState(true);
  const [teacherPass, setTeacherPass] = useState('');
  const [teacherAuthenticated, setTeacherAuthenticated] = useState(false);
  const [authError, setAuthError] = useState('');

  // Settings states
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [apiKey, setApiKey] = useState(localStorage.getItem('gemini_api_key') || '');
  const [selectedModel, setSelectedModel] = useState(localStorage.getItem('gemini_selected_model') || 'gemini-3-flash-preview');
  const [isApiKeyMandatoryModalOpen, setIsApiKeyMandatoryModalOpen] = useState(false);

  // Settle question template downloads on mount
  const loadQuestions = async () => {
    setLoading(true);
    try {
      const data = await getQuestionsApi();
      if (data.questions) {
        setQuestions(data.questions);
      }
      if (typeof data.isGameActive === 'boolean') {
        setIsGameActive(data.isGameActive);
      }
      if (typeof data.gameTimeLimit === 'number') {
        setGameTimeLimit(data.gameTimeLimit);
      }
    } catch (err) {
      console.error("Error loaded questions from custom Express bank fallback:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQuestions();
    
    // Check if API Key is configured on mount
    const key = localStorage.getItem('gemini_api_key');
    if (!key) {
      setIsApiKeyMandatoryModalOpen(true);
    }
  }, []);

  const handleUpdateQuestionsInBank = (newQuestions: Question[]) => {
    setQuestions(newQuestions);
    setIsGameActive(true); // Any new custom questions uploaded / compiled from file instantly activates the game!
  };

  const syncGameStatusToBackend = async (newActive: boolean) => {
    try {
      await syncGameStatusApi(newActive);
      setIsGameActive(newActive);
    } catch (err) {
      console.error("Error syncing game status:", err);
    }
  };

  const syncGameTimeLimitToBackend = async (newLimit: number) => {
    try {
      await syncGameTimeLimitApi(newLimit);
      setGameTimeLimit(newLimit);
    } catch (err) {
      console.error("Error syncing game time limit:", err);
    }
  };

  const handleTeacherLogIn = (e: React.FormEvent) => {
    e.preventDefault();
    if (teacherPass.trim().toUpperCase() === 'DUNGMATH' || teacherPass.trim() === '123456') {
      setTeacherAuthenticated(true);
      setAuthError('');
    } else {
      setAuthError('Mật khẩu quản trị chưa chính xác! Vui lòng liên hệ Thầy Phạm Văn Dũng.');
    }
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem('gemini_api_key', apiKey.trim());
    localStorage.setItem('gemini_selected_model', selectedModel);
    setShowSettingsModal(false);
    setIsApiKeyMandatoryModalOpen(false);
    // Reload to apply new configuration
    window.location.reload();
  };

  const models = [
    { id: 'gemini-3-flash-preview', name: 'Gemini 3 Flash Preview', desc: 'Tốc độ cực nhanh, tối ưu chi phí, lý tưởng cho đa số các trạm (Khuyên dùng).' },
    { id: 'gemini-3-pro-preview', name: 'Gemini 3 Pro Preview', desc: 'Thông minh vượt trội, suy luận sâu sắc, tốt cho các trạm giải tự luận và hình học nâng cao.' },
    { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash', desc: 'Mô hình ổn định hiệu quả cao, xử lý tệp đính kèm và OCR mượt mà.' }
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans antialiased selection:bg-emerald-500 selection:text-white pb-12 transition">
      
      {/* Decorative top ambient flow */}
      <div className="w-full bg-gradient-to-r from-emerald-600 via-teal-700 to-indigo-800 text-white shadow-md">
        <div className="max-w-6xl mx-auto px-4 py-4 flex flex-col md:flex-row items-center justify-between gap-4">
          
          {/* Logo / Title Brand area */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-yellow-400 text-slate-950 flex items-center justify-center rounded-xl shadow-inner font-black text-xl animate-spin-slow select-none">
              ⭐
            </div>
            <div className="text-left">
              <h1 className="text-lg md:text-xl font-display font-black tracking-tight flex items-center gap-1.5 uppercase">
                Truy Tìm Kho Báu Toán Học
                <span className="bg-yellow-400 text-slate-950 text-[10px] font-bold py-0.5 px-2 rounded-full normal-case tracking-normal">2D Game</span>
              </h1>
              <p className="text-[10px] text-emerald-100 font-medium">Hệ Thống Phối Hợp Giáo Dục Trực Tuyến & Master AI Agent</p>
            </div>
          </div>

          {/* Controls Area (API Key info, settings, roles) */}
          <div className="flex flex-wrap items-center justify-center gap-3 shrink-0">
            {/* Pulsing Alert Notice Link */}
            <div className="flex items-center gap-1 bg-red-950/45 hover:bg-red-950/65 transition py-1.5 px-3 rounded-xl border border-red-800/40 text-[10px] font-black text-red-300 shadow-sm animate-pulse">
              <span>🔑</span>
              <a 
                href="https://aistudio.google.com/api-keys" 
                target="_blank" 
                rel="noopener noreferrer"
                className="underline hover:text-white transition"
              >
                Lấy API key để sử dụng app
              </a>
            </div>

            {/* Cài đặt AI button */}
            <button
              onClick={() => setShowSettingsModal(true)}
              className="flex items-center gap-1.5 py-1.5 px-3 bg-white/10 hover:bg-white/20 text-white rounded-xl border border-white/10 text-xs font-bold transition cursor-pointer select-none"
            >
              <Settings className="w-3.5 h-3.5 text-yellow-300 animate-spin-slow" />
              <span>Cài đặt AI</span>
            </button>

            {/* Quick Role switches */}
            <div className="flex bg-black/25 relative p-1 rounded-xl border border-white/10 shrink-0 select-none">
              <button
                onClick={() => setCurrentRole('student')}
                className={`flex items-center gap-1.5 py-1.5 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  currentRole === 'student'
                    ? 'bg-white text-slate-950 shadow font-extrabold'
                    : 'text-white hover:bg-white/10'
                }`}
              >
                <span>🎮 Học Sinh Chơi</span>
              </button>
              <button
                onClick={() => setCurrentRole('teacher')}
                className={`flex items-center gap-1.5 py-1.5 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  currentRole === 'teacher'
                    ? 'bg-white text-slate-950 shadow font-extrabold'
                    : 'text-white hover:bg-white/10'
                }`}
              >
                <span>🏫 Giáo Viên Quản Trị</span>
              </button>
            </div>
          </div>

        </div>
      </div>

      {loading ? (
        /* Global Fallback Loader spinner */
        <div className="flex flex-col items-center justify-center py-32 gap-3 max-w-sm mx-auto">
          <RefreshCw className="w-10 h-10 animate-spin text-emerald-600" />
          <p className="text-xs text-slate-500 font-mono italic">Đang tải cấu phông ngân hàng 22 trạm toán học từ hệ thống...</p>
        </div>
      ) : (
        /* Dynamic Screen Router */
        <main className="transition duration-150">
          {currentRole === 'student' ? (
            /* Student play screen area */
            <StudentAdventure 
              questions={questions}
              isGameActive={isGameActive}
              gameTimeLimit={gameTimeLimit}
              onGameFinished={(score, state) => {
                console.log("Game finished callback received:", score, state);
              }}
              onRefreshGameStatus={loadQuestions}
            />
          ) : (
            /* Teacher dashboard guard screen or authenticated board */
            <div className="max-w-6xl mx-auto px-4 mt-6">
              {!teacherAuthenticated ? (
                /* Authenticated lock gateway */
                <motion.div
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-white rounded-2xl border p-8 max-w-md mx-auto shadow-lg text-center mt-12 space-y-6"
                >
                  <div className="w-16 h-16 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
                    <Lock className="w-8 h-8" />
                  </div>

                  <div>
                    <h3 className="text-xl font-display font-bold text-slate-950">Xác Minh Danh Tính Giáo Viên</h3>
                    <p className="text-xs text-slate-500 mt-1">
                      Vui lòng nhập mật khẩu quản lý học liệu của <b>Thầy Phạm Văn Dũng</b> để tiếp tục.
                    </p>
                  </div>

                  <form onSubmit={handleTeacherLogIn} className="space-y-4 text-left">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Mật khẩu giáo viên</label>
                      <input
                        type="password"
                        placeholder="Nhập DUNGMATH hoặc 123456"
                        value={teacherPass}
                        onChange={(e) => setTeacherPass(e.target.value)}
                        className="w-full border rounded-xl py-2.5 px-4 text-slate-900 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-semibold"
                        autoFocus
                      />
                    </div>

                    {authError && (
                      <p className="text-red-600 text-xs font-semibold bg-red-50 p-2.5 rounded-lg border border-red-100">
                        {authError}
                      </p>
                    )}

                    <button
                      type="submit"
                      className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-3 px-4 rounded-xl text-xs uppercase tracking-wider transition cursor-pointer"
                    >
                      Bảo mật đăng nhập
                    </button>
                  </form>

                  <div className="pt-4 border-t border-slate-100 text-[10px] text-rose-500 font-bold bg-rose-50 p-2.5 rounded-lg">
                    🔒 Khu vực hạn chế: Chỉ dành riêng cho Giáo viên Phạm Văn Dũng quản trị chuyên môn. Học sinh không được phép truy cập vào mục này.
                  </div>
                </motion.div>
              ) : (
                /* Authenticated Teacher Panel board content */
                <TeacherPanel 
                  questions={questions}
                  isGameActive={isGameActive}
                  gameTimeLimit={gameTimeLimit}
                  onUpdateQuestions={handleUpdateQuestionsInBank}
                  onChangeGameActive={syncGameStatusToBackend}
                  onChangeGameTimeLimit={syncGameTimeLimitToBackend}
                />
              )}
            </div>
          )}
        </main>
      )}

      {/* Shared human footer */}
      <footer className="mt-16 text-center text-[11px] text-slate-400 space-y-1 font-medium select-none">
        <p>© 2026 Bản quyền phân hiệu thuộc về Giáo viên Toán học: <b>Phạm Văn Dũng</b></p>
        <p className="text-slate-300">Vận hành đồng bộ bởi AI Game Master Central Gateway • Local-first Offline Enabled</p>
      </footer>

      {/* MODAL 1: Cài đặt AI & API Key */}
      <AnimatePresence>
        {showSettingsModal && (
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl border border-slate-200 p-6 w-full max-w-lg shadow-2xl relative text-left"
            >
              <button 
                onClick={() => setShowSettingsModal(false)}
                className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-2 mb-4">
                <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center">
                  <Key className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Cài đặt Hệ thống AI</h3>
                  <p className="text-xs text-slate-500">Cấu hình kết nối trực tiếp đến mô hình ngôn ngữ Google Gemini.</p>
                </div>
              </div>

              <form onSubmit={handleSaveSettings} className="space-y-5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-bold text-slate-600 uppercase">Khóa Gemini API Key</label>
                    <a 
                      href="https://aistudio.google.com/api-keys" 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="text-[11px] font-bold text-emerald-600 hover:text-emerald-700 hover:underline flex items-center gap-0.5"
                    >
                      🔑 Lấy key miễn phí ở đây
                    </a>
                  </div>
                  <input
                    type="password"
                    placeholder="Nhập khóa AI của bạn (AIzaSy...)"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    className="w-full border rounded-xl py-2 px-3.5 text-slate-900 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-mono"
                    required
                  />
                  <p className="text-[10px] text-slate-400 mt-1">Khóa API được lưu an toàn trực tiếp trên trình duyệt của bạn (localStorage).</p>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-2">Chọn Mô Hình AI (Model Cards)</label>
                  <div className="grid grid-cols-1 gap-2.5">
                    {models.map((model) => (
                      <button
                        key={model.id}
                        type="button"
                        onClick={() => setSelectedModel(model.id)}
                        className={`p-3 rounded-xl border text-left flex items-start gap-3 transition cursor-pointer ${
                          selectedModel === model.id 
                            ? 'bg-emerald-50/70 border-emerald-500 ring-2 ring-emerald-500/20' 
                            : 'bg-slate-50 border-slate-200 hover:bg-slate-100/50'
                        }`}
                      >
                        <div className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 transition ${
                          selectedModel === model.id ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-300 bg-white'
                        }`}>
                          {selectedModel === model.id && <Check className="w-3.5 h-3.5" />}
                        </div>
                        <div>
                          <span className="font-bold text-xs text-slate-900 block">{model.name}</span>
                          <span className="text-[10px] text-slate-500 mt-0.5 block">{model.desc}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowSettingsModal(false)}
                    className="w-1/2 py-2.5 border rounded-xl text-xs font-bold text-slate-700 bg-slate-50 hover:bg-slate-100 transition cursor-pointer"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    className="w-1/2 py-2.5 bg-slate-950 hover:bg-slate-850 text-white text-xs font-bold rounded-xl uppercase tracking-wider transition cursor-pointer"
                  >
                    Lưu cài đặt
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL 2: Bắt buộc cấu hình API Key ban đầu */}
      <AnimatePresence>
        {isApiKeyMandatoryModalOpen && (
          <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-4 z-50 overflow-y-auto">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="bg-white rounded-2xl border border-slate-200 p-6 w-full max-w-md shadow-2xl text-center space-y-6"
            >
              <div className="w-16 h-16 bg-red-50 text-rose-500 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
                <AlertTriangle className="w-8 h-8" />
              </div>

              <div>
                <h3 className="text-xl font-display font-black text-slate-950">Kích Hoạt Trí Tuệ Nhân Tạo (Gemini AI)</h3>
                <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                  Để trải nghiệm đầy đủ các tính năng sinh đề thi tự động, gợi ý học tập AI Hint, bóc tách đề từ file và phân tích báo cáo học sinh của thầy Phạm Văn Dũng, bạn cần nhập mã <b>Gemini API Key</b> cá nhân.
                </p>
              </div>

              <form onSubmit={handleSaveSettings} className="space-y-4 text-left">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-[10px] font-bold text-slate-500 uppercase">Khóa API Key của bạn</label>
                    <a 
                      href="https://aistudio.google.com/api-keys" 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="text-[10px] font-bold text-emerald-600 hover:text-emerald-700 flex items-center gap-0.5 underline"
                    >
                      Lấy API Key tại đây
                    </a>
                  </div>
                  <input
                    type="password"
                    placeholder="Dán API Key bắt đầu bằng AIzaSy..."
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    className="w-full border rounded-xl py-2.5 px-4 text-slate-900 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-semibold"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-2">Chọn Mô Hình AI</label>
                  <div className="grid grid-cols-1 gap-2">
                    {models.map((model) => (
                      <button
                        key={model.id}
                        type="button"
                        onClick={() => setSelectedModel(model.id)}
                        className={`p-2.5 rounded-xl border text-left flex items-start gap-2.5 transition cursor-pointer ${
                          selectedModel === model.id 
                            ? 'bg-emerald-50/70 border-emerald-500 ring-2 ring-emerald-500/10' 
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                          selectedModel === model.id ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-300 bg-white'
                        }`}>
                          {selectedModel === model.id && <div className="w-1.5 h-1.5 bg-white rounded-full" />}
                        </div>
                        <div>
                          <span className="font-bold text-[11px] text-slate-900 block">{model.name}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-4 rounded-xl text-xs uppercase tracking-wider transition cursor-pointer mt-2"
                >
                  Kích hoạt hệ thống AI
                </button>
              </form>

              <div className="text-[10px] text-slate-400 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                🔒 Thông tin khóa API được lưu trữ cục bộ trực tiếp trên trình duyệt của bạn và KHÔNG bao giờ gửi đi bất kỳ máy chủ bên thứ ba nào ngoại trừ cổng API chính thức của Google.
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
