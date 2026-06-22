/**
 * Client-side Gemini REST API wrapper with automatic model retry fallbacks.
 * Runs directly in the browser when the server is offline or not deployed (Vercel).
 */

export interface GeminiCallParams {
  prompt: string;
  responseMimeType?: string;
  responseSchema?: any;
  systemInstruction?: string;
  fileBase64?: string; // Base64 data without mime header
  mimeType?: string;   // e.g. "image/png", "application/pdf"
  temperature?: number;
}

// Order of fallback models
export const GEMINI_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3-pro-preview',
  'gemini-2.5-flash'
];

/**
 * Gets the sorted list of models based on user preference.
 * The preferred model is tried first, followed by others in their standard order.
 */
function getOrderedModels(): string[] {
  const preferred = localStorage.getItem('gemini_selected_model') || 'gemini-3-flash-preview';
  const remaining = GEMINI_MODELS.filter(m => m !== preferred);
  return [preferred, ...remaining];
}

/**
 * Performs a content generation call directly to Google's Gemini REST API.
 * Automatically handles model retry fallbacks if a request fails.
 */
export async function callGeminiClient(params: GeminiCallParams): Promise<string> {
  const apiKey = localStorage.getItem('gemini_api_key');
  if (!apiKey) {
    throw new Error('Chưa cấu hình API Key. Vui lòng nhấn vào Cài đặt để thiết lập.');
  }

  const modelsToTry = getOrderedModels();
  let lastError: any = null;

  for (let i = 0; i < modelsToTry.length; i++) {
    const currentModel = modelsToTry[i];
    console.log(`[Gemini client] Đang gọi model: ${currentModel} (Lần thử ${i + 1}/${modelsToTry.length})...`);
    
    try {
      const parts: any[] = [];
      
      // If image/file is attached
      if (params.fileBase64 && params.mimeType) {
        parts.push({
          inlineData: {
            mimeType: params.mimeType,
            data: params.fileBase64
          }
        });
      }

      // Main prompt text
      parts.push({
        text: params.prompt
      });

      const requestBody: any = {
        contents: [
          {
            parts: parts
          }
        ],
        generationConfig: {
          temperature: params.temperature ?? 0.6
        }
      };

      if (params.responseMimeType) {
        requestBody.generationConfig.responseMimeType = params.responseMimeType;
      }
      if (params.responseSchema) {
        requestBody.generationConfig.responseSchema = params.responseSchema;
      }

      if (params.systemInstruction) {
        requestBody.systemInstruction = {
          parts: [
            {
              text: params.systemInstruction
            }
          ]
        };
      }

      const url = `https://generativelanguage.googleapis.com/v1beta/models/${currentModel}:generateContent?key=${apiKey}`;
      
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        const errMsg = errJson?.error?.message || `HTTP ${response.status} ${response.statusText}`;
        const errCode = errJson?.error?.status || `Status ${response.status}`;
        throw new Error(`[Model ${currentModel}] Lỗi từ API (${errCode}): ${errMsg}`);
      }

      const result = await response.json();
      const text = result?.candidates?.[0]?.content?.parts?.[0]?.text;
      
      if (!text) {
        throw new Error(`[Model ${currentModel}] Phản hồi từ API trống.`);
      }

      console.log(`[Gemini client] Model ${currentModel} phản hồi thành công!`);
      
      // If the current model isn't the user's preferred model, we could optionally update the fallback log,
      // but we keep the user's settings intact.
      return text;
      
    } catch (error: any) {
      console.warn(`[Gemini client] Model ${currentModel} thất bại:`, error.message || error);
      lastError = error;
      // Continue to the next model in list
    }
  }

  // If all models failed, throw the final aggregated error
  throw new Error(`Tất cả các model đều thất bại. Chi tiết lỗi cuối: ${lastError?.message || lastError}`);
}
