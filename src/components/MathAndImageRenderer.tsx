import React from 'react';

interface MathAndImageRendererProps {
  text?: string;
  image?: string;
  imageMaxHeight?: string;
  className?: string;
}

export function MathAndImageRenderer({ text, image, imageMaxHeight = "max-h-72", className = "" }: MathAndImageRendererProps) {
  if (!text && !image) return null;

  // Simple checks to style math formulas with beautiful, high-clarity font
  const containsMath = (str: string) => {
    return /[\^±√π°≤≥÷×/=+\-*_]/g.test(str) || /\b(sin|cos|tan|log|lim|dx|f\(x\))\b/i.test(str);
  };

  // Safe formatting helper to substitute common math notation like ^2, _o to HTML superscript/subscripts
  const formatMathText = (rawText: string) => {
    if (!rawText) return '';
    // Format super scripts x^2 or e^-0.5t
    let formatted = rawText;
    
    // We can split lines for proper structure
    return formatted.split('\n').map((line, lineIdx) => {
      // Split words to see if they contain special exponential characters or math
      const words = line.split(' ');
      return (
        <p key={lineIdx} className="mb-1 leading-relaxed">
          {words.map((word, wordIdx) => {
            // Check for ^ or _ for subscript/superscript
            if (word.includes('^')) {
              const parts = word.split('^');
              return (
                <span key={wordIdx} className="inline-block font-serif mr-1">
                  {parts[0]}<sup>{parts[1]}</sup>{' '}
                </span>
              );
            }
            if (word.includes('_')) {
              const parts = word.split('_');
              return (
                <span key={wordIdx} className="inline-block font-serif mr-1">
                  {parts[0]}<sub>{parts[1]}</sub>{' '}
                </span>
              );
            }
            return <span key={wordIdx} className={containsMath(word) ? "font-serif mr-1" : "mr-1"}>{word} </span>;
          })}
        </p>
      );
    });
  };

  return (
    <div className={`space-y-3 ${className}`}>
      {text && (
        <div className={`text-slate-800 text-sm md:text-base selection:bg-emerald-100 ${containsMath(text) ? 'font-serif italic' : 'font-sans'}`}>
          {formatMathText(text)}
        </div>
      )}
      
      {image && (
        <div className="flex flex-col items-center justify-center my-3 max-w-full">
          <div className="relative group overflow-hidden border border-slate-200 bg-white p-2 text-center rounded-xl shadow-xs transition hover:shadow-md">
            <img 
              src={image} 
              alt="Công thức toán học hoặc đồ thị thám hiểm" 
              className={`object-contain rounded-lg ${imageMaxHeight} select-none max-w-full`}
              referrerPolicy="no-referrer"
            />
            <div className="absolute bottom-2 right-2 bg-slate-900/80 text-white px-2 py-0.5 text-[9px] rounded-full font-sans uppercase tracking-widest font-semibold pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity">
              Đồ thị / Công thức Trạm thi
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
