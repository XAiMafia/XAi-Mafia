/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  FileUp, 
  Split, 
  Trash2, 
  Sparkles, 
  Copy, 
  Download, 
  FileText, 
  FileType,
  Check,
  Undo2,
  X,
  ChevronDown,
  Edit3,
  CheckCircle2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import mammoth from 'mammoth';
import { jsPDF } from 'jspdf';

// --- Types ---
type SplitMode = 'chars' | 'words' | 'parts' | 'paragraphs';

interface UndoState {
  text: string;
  message: string;
}

// --- Utils ---
const formatNumber = (num: number) => num.toLocaleString();

const findBestSplitPoint = (textChunk: string, maxLimit: number, preferredMin: number) => {
  const chunk = textChunk.substring(0, maxLimit);
  const priorities = [
    { name: 'Double Newline', regex: /\n\s*\n/g, offset: 0 },
    { name: 'Single Newline', regex: /\n/g, offset: 0 },
    { name: 'Sentence End', regex: /[.?!۔؟](?=\s|$)/g, offset: 1 },
    { name: 'Other Punctuation', regex: /[,;:\-—،؛](?=\s|$)/g, offset: 1 },
    { name: 'Space', regex: /\s/g, offset: 0 }
  ];

  for (const p of priorities) {
    let bestIndex = -1;
    let match;
    p.regex.lastIndex = 0;

    while ((match = p.regex.exec(chunk)) !== null) {
      let potentialSplit = match.index + p.offset;
      if (p.name === 'Double Newline') potentialSplit = match.index + match[0].length;
      if (p.name === 'Single Newline') potentialSplit = match.index + 1;

      if (potentialSplit <= maxLimit) {
        bestIndex = potentialSplit;
      }
    }

    if (bestIndex >= preferredMin && bestIndex <= maxLimit) {
      return bestIndex;
    }
  }

  for (const p of priorities) {
    let bestIndex = -1;
    let match;
    p.regex.lastIndex = 0;

    while ((match = p.regex.exec(chunk)) !== null) {
      let potentialSplit = match.index + p.offset;
      if (p.name === 'Double Newline') potentialSplit = match.index + match[0].length;
      if (p.name === 'Single Newline') potentialSplit = match.index + 1;

      if (potentialSplit <= maxLimit) {
        bestIndex = potentialSplit;
      }
    }

    if (bestIndex > 0) {
      return bestIndex;
    }
  }

  return maxLimit;
};

// --- Components ---

export default function App() {
  const [inputText, setInputText] = useState('');
  const [splitMode, setSplitMode] = useState<SplitMode>('chars');
  const [splitValue, setSplitValue] = useState(5800);
  const [generatedParts, setGeneratedParts] = useState<string[]>([]);
  const [undoState, setUndoState] = useState<UndoState | null>(null);
  const [stats, setStats] = useState({ chars: 0, words: 0 });
  const [isToastVisible, setIsToastVisible] = useState(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Update counts
  useEffect(() => {
    const chars = inputText.length;
    const words = inputText.match(/\S+/g)?.length || 0;
    setStats({ chars, words });
  }, [inputText]);

  const handleUndo = () => {
    if (undoState) {
      setInputText(undoState.text);
      setUndoState(null);
      setIsToastVisible(false);
    }
  };

  const showToast = (message: string, previousText: string) => {
    setUndoState({ text: previousText, message });
    setIsToastVisible(true);
    
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    toastTimeoutRef.current = setTimeout(() => {
      setIsToastVisible(false);
    }, 8000);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const extension = file.name.split('.').pop()?.toLowerCase();
    
    try {
      if (extension === 'docx') {
        const arrayBuffer = await file.arrayBuffer();
        const result = await mammoth.extractRawText({ arrayBuffer });
        setInputText(result.value);
      } else {
        const text = await file.text();
        setInputText(text);
      }
    } catch (error) {
      alert("Error reading file. Please ensure it is a valid format.");
      console.error(error);
    }
    
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleTextFormat = (type: 'upper' | 'lower' | 'sentence') => {
    if (!inputText) return;
    const oldText = inputText;
    let newText = inputText;

    if (type === 'upper') newText = inputText.toUpperCase();
    else if (type === 'lower') newText = inputText.toLowerCase();
    else if (type === 'sentence') {
      newText = inputText.toLowerCase().replace(/(^\s*\w|[.?!]\s*\w)/g, (c) => c.toUpperCase());
    }

    setInputText(newText);
    showToast('Text formatting applied.', oldText);
  };

  const cleanTranscript = () => {
    if (!inputText) return;
    const oldText = inputText;
    
    let text = inputText;
    
    // 1. Remove text in brackets like [music], [Applause], etc.
    text = text.replace(/\[.*?\]/g, '');
    
    // 2. Remove complex YouTube-style timestamps
    // Handles variants like "1:231 minute", "0:4747 seconds", "1:061 minute, 6 seconds"
    text = text.replace(/\d+:\d+\s*(minute|second|s)s?(\W+\d+\s*(minute|second|s)s?)?/gi, '');
    
    // 3. Remove standard timestamps like 0:01, 12:34, 1:02:03
    text = text.replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, '');
    
    // 4. Remove markers like ">>" or "--"
    text = text.replace(/>>|--/g, '');
    
    // 5. Clean up speaker labels (e.g., "Greg:", "Rich:", "Man 1:")
    text = text.replace(/(^|\n|\r|\s)[A-Z][a-zA-Z0-9\s]+:\s*/g, ' ');

    // 6. Normalize whitespace completely to remove horizontal and vertical gaps
    text = text.replace(/\s+/g, ' ').trim();
    
    setInputText(text);
    showToast('Transcript cleaned and optimized.', oldText);
  };

  const clearText = () => {
    if (!inputText) return;
    const oldText = inputText;
    setInputText('');
    setGeneratedParts([]);
    showToast('Text cleared.', oldText);
  };

  const performSplit = () => {
    let text = inputText.replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').trim();
    if (!text) {
      alert("Please enter text to split.");
      return;
    }

    let parts: string[] = [];
    
    if (splitMode === 'chars') {
      let remaining = text;
      const maxChars = splitValue;
      const preferredMin = maxChars * 0.85;

      while (remaining.length > 0) {
        if (remaining.length <= maxChars) {
          parts.push(remaining.trim());
          break;
        }
        const splitIndex = findBestSplitPoint(remaining, maxChars, preferredMin);
        parts.push(remaining.substring(0, splitIndex).trim());
        remaining = remaining.substring(splitIndex).trimStart();
      }
    } else if (splitMode === 'words') {
      let remaining = text;
      const maxWords = splitValue;

      while (remaining.length > 0) {
        const wordRegex = /\S+/g;
        let match;
        let count = 0;
        let charIndexLimit = remaining.length;

        while ((match = wordRegex.exec(remaining)) !== null) {
          count++;
          if (count === maxWords) {
            charIndexLimit = match.index + match[0].length;
            break;
          }
        }

        if (count < maxWords) {
          parts.push(remaining.trim());
          break;
        }

        const searchArea = Math.min(remaining.length, charIndexLimit + 200);
        let splitIndex = findBestSplitPoint(remaining.substring(0, searchArea), searchArea, charIndexLimit * 0.7);
        if (splitIndex === 0) splitIndex = charIndexLimit;

        parts.push(remaining.substring(0, splitIndex).trim());
        remaining = remaining.substring(splitIndex).trimStart();
      }
    } else if (splitMode === 'parts') {
      let remaining = text;
      let partsLeft = splitValue;
      while (partsLeft > 0 && remaining.length > 0) {
        if (partsLeft === 1) {
          parts.push(remaining.trim());
          break;
        }
        const targetLength = Math.ceil(remaining.length / partsLeft);
        const maxAllowance = targetLength + Math.min(600, targetLength * 0.3);
        const preferredMin = targetLength * 0.8;
        let splitIndex = findBestSplitPoint(remaining, maxAllowance, preferredMin);
        if (splitIndex === 0) splitIndex = targetLength;

        parts.push(remaining.substring(0, splitIndex).trim());
        remaining = remaining.substring(splitIndex).trimStart();
        partsLeft--;
      }
    } else { // paragraphs
      const sep = text.includes('\n\n') ? '\n\n' : '\n';
      const paragraphs = text.split(sep).filter(p => p.trim());
      for (let i = 0; i < paragraphs.length; i += splitValue) {
        parts.push(paragraphs.slice(i, i + splitValue).join('\n\n'));
      }
    }

    setGeneratedParts(parts);
    window.scrollTo({ top: 800, behavior: 'smooth' });
  };

  const copyAllParts = () => {
    const fullText = generatedParts.map((p, i) => `Part ${i + 1}\n${p}`).join('\n\n');
    navigator.clipboard.writeText(fullText);
    alert("All parts copied to clipboard!");
  };

  const downloadTxt = () => {
    const fullText = generatedParts.map((p, i) => `Part ${i + 1}\n${p}`).join('\n\n');
    const blob = new Blob([fullText], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = "Split_Script.txt";
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportPdf = () => {
    const doc = new jsPDF();
    doc.setFont("helvetica");
    doc.setFontSize(11);
    
    let y = 15;
    generatedParts.forEach((part, index) => {
      if (index > 0) { doc.addPage(); y = 15; }
      doc.setFont("helvetica", "bold");
      doc.text(`Part ${index + 1}`, 15, y);
      y += 10;
      doc.setFont("helvetica", "normal");
      const lines = doc.splitTextToSize(part, 180);
      lines.forEach((line: string) => {
        if (y > 280) { doc.addPage(); y = 15; }
        doc.text(line, 15, y);
        y += 6;
      });
    });
    doc.save("Split_Script.pdf");
  };

  const exportDoc = () => {
    let html = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head><meta charset='utf-8'><title>Script Parts</title><style>body { font-family: Calibri, Arial, sans-serif; line-height: 1.5; }</style></head>
      <body>
    `;
    generatedParts.forEach((part, index) => {
      html += `<h2 style="color: #4F46E5;">Part ${index + 1}</h2>`;
      html += `<p>${part.replace(/\n/g, '<br>')}</p><br><hr><br>`;
    });
    html += "</body></html>";
    const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = "Split_Script.doc";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 md:py-12">
      <header className="text-center mb-10 mt-6">
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="inline-block bg-indigo-50 border border-indigo-200 text-indigo-700 px-4 py-1.5 rounded-full text-xs font-semibold mb-5 tracking-wider shadow-sm uppercase"
        >
          Professional Studio Tool
        </motion.div>
        <motion.h1 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-5xl md:text-6xl font-bold text-slate-800 mb-4 tracking-tight"
        >
          Script <span className="text-indigo-600">Splitter</span>
        </motion.h1>
        <motion.p 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="text-slate-600 font-medium text-lg max-w-2xl mx-auto leading-relaxed"
        >
          Safely divide long scripts by characters, words, or parts. Designed for seamless voiceovers and reliable automation.
        </motion.p>
      </header>

      <motion.main 
        layout
        className="glass-panel rounded-[2rem] p-6 md:p-10 mb-10 relative overflow-hidden"
      >
        {/* Controls Grid */}
        <div className="bg-white/95 border border-slate-200 rounded-2xl p-6 mb-8 grid grid-cols-1 md:grid-cols-3 gap-6 shadow-sm">
          <div>
            <label className="block text-[15px] font-semibold text-slate-800 mb-2">Split Method</label>
            <div className="relative">
              <select 
                value={splitMode}
                onChange={(e) => {
                  const mode = e.target.value as SplitMode;
                  setSplitMode(mode);
                  if (mode === 'chars') setSplitValue(5800);
                  else if (mode === 'words') setSplitValue(1000);
                  else if (mode === 'parts') setSplitValue(5);
                  else setSplitValue(5);
                }}
                className="w-full appearance-none p-3 pl-4 pr-10 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white shadow-sm outline-none font-medium text-slate-700 transition-all text-[15px]"
              >
                <option value="chars">By Max Characters</option>
                <option value="words">By Max Words</option>
                <option value="parts">By Total Number of Parts</option>
                <option value="paragraphs">By Paragraphs</option>
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            </div>
          </div>

          <div>
            <label className="block text-[15px] font-semibold text-slate-800 mb-2">
              {splitMode === 'chars' && 'Character Limit'}
              {splitMode === 'words' && 'Word Limit'}
              {splitMode === 'parts' && 'Number of Parts'}
              {splitMode === 'paragraphs' && 'Paragraphs per Part'}
            </label>
            <input 
              type="number" 
              value={splitValue}
              onChange={(e) => setSplitValue(parseInt(e.target.value) || 0)}
              className="w-full p-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white shadow-sm outline-none font-medium text-slate-700 transition-all text-[15px]"
            />
          </div>

          <div className="flex flex-col justify-end">
            <label className="block text-[15px] font-semibold text-slate-800 mb-2">Quick Upload</label>
            <input 
              type="file" 
              ref={fileInputRef}
              onChange={handleFileUpload}
              className="hidden" 
              accept=".txt,.docx,.md"
            />
            <button 
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex items-center justify-center cursor-pointer bg-slate-50 border border-slate-300 hover:bg-slate-100 text-slate-700 p-3 rounded-xl transition-all shadow-sm font-semibold text-[15px] group"
            >
              <FileUp className="w-5 h-5 mr-2 text-indigo-500 group-hover:text-indigo-600" />
              Upload File
            </button>
          </div>
        </div>

        {/* Input Header Stats */}
        <div className="flex flex-wrap justify-between items-center mb-4 gap-y-3">
          <label className="font-semibold text-slate-800 flex items-center text-lg">
            <Edit3 className="w-6 h-6 mr-2 text-indigo-500" />
            Paste or Type Script
          </label>
          <div className="flex flex-wrap gap-3 items-center justify-end">
            <div className="relative">
              <select 
                value=""
                onChange={(e) => handleTextFormat(e.target.value as any)}
                className="appearance-none text-sm font-semibold pl-4 pr-10 py-2.5 border border-slate-200 rounded-full bg-white text-slate-700 hover:bg-slate-50 transition-all shadow-sm outline-none cursor-pointer"
              >
                <option value="" disabled>Text Format</option>
                <option value="upper">UPPERCASE</option>
                <option value="lower">lowercase</option>
                <option value="sentence">Sentence Case</option>
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            </div>
            <span className="text-sm font-semibold text-emerald-700 bg-emerald-100/80 px-4 py-2.5 rounded-full border border-emerald-200 shadow-sm">
              {formatNumber(stats.words)} Words
            </span>
            <span className="text-sm font-semibold text-indigo-700 bg-indigo-100/80 px-4 py-2.5 rounded-full border border-indigo-200 shadow-sm">
              {formatNumber(stats.chars)} Chars
            </span>
          </div>
        </div>

        <textarea 
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          className="w-full h-80 p-6 border border-slate-200 rounded-2xl focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none resize-y transition-all text-[16px] leading-relaxed bg-white/95 shadow-sm text-slate-700 placeholder-slate-400 font-medium"
          placeholder="Paste your script here, or use the Upload button above..."
          spellCheck="false"
        />

        {/* Main Actions */}
        <div className="flex justify-center mt-8">
          <button 
            onClick={performSplit}
            className="w-full md:w-1/2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-4 px-8 rounded-2xl transition-all transform hover:-translate-y-1 shadow-lg hover:shadow-indigo-600/25 flex justify-center items-center text-lg tracking-wide"
          >
            <Split className="w-6 h-6 mr-2" />
            Split Script Now
          </button>
        </div>
        
        <div className="flex flex-col sm:flex-row gap-5 mt-5">
          <button 
            onClick={cleanTranscript}
            className="flex-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold py-4 px-8 rounded-2xl transition-all border border-emerald-200 shadow-sm hover:shadow-md flex justify-center items-center text-[15px] hover:-translate-y-0.5"
          >
            <Sparkles className="w-5 h-5 mr-2 text-emerald-600" />
            Clean YT Transcript
          </button>
          <button 
            onClick={clearText}
            className="flex-1 bg-white hover:bg-slate-100 text-slate-700 font-semibold py-4 px-8 rounded-2xl transition-all border border-slate-300 shadow-sm hover:shadow-md flex justify-center items-center text-[15px] hover:-translate-y-0.5"
          >
            <Trash2 className="w-5 h-5 mr-2 text-slate-500" />
            Clear Text
          </button>
        </div>
      </motion.main>

      {/* Results Header */}
      <AnimatePresence>
        {generatedParts.length > 0 && (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="text-center mb-12"
          >
            <h2 className="text-3xl font-bold text-slate-800 tracking-tight">
              Successfully split into <span className="text-indigo-600 text-4xl mx-1">{generatedParts.length}</span> parts
            </h2>
            <div className="flex flex-wrap justify-center gap-4 mt-8">
              <ExportButton onClick={copyAllParts} icon={<Copy className="w-5 h-5 mr-2" />} label="Copy All" variant="dark" />
              <ExportButton onClick={downloadTxt} icon={<Download className="w-5 h-5 mr-2" />} label="Download TXT" variant="indigo" />
              <ExportButton onClick={exportPdf} icon={<FileType className="w-5 h-5 mr-2" />} label="Download PDF" variant="red" />
              <ExportButton onClick={exportDoc} icon={<FileText className="w-5 h-5 mr-2" />} label="Download DOC" variant="blue" />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Parts List */}
      <div className="space-y-8 pb-24">
        {generatedParts.map((part, index) => (
          <PartCard 
            key={index}
            index={index}
            content={part}
            onUpdate={(newContent) => {
              const newParts = [...generatedParts];
              newParts[index] = newContent;
              setGeneratedParts(newParts);
            }}
          />
        ))}
      </div>

      {/* Undo Toast */}
      <AnimatePresence>
        {isToastVisible && undoState && (
          <motion.div 
            initial={{ y: 100, x: '-50%', opacity: 0 }}
            animate={{ y: 0, x: '-50%', opacity: 1 }}
            exit={{ y: 100, x: '-50%', opacity: 0 }}
            className="fixed bottom-8 left-1/2 bg-slate-800 text-white px-8 py-4 rounded-full shadow-2xl flex items-center gap-6 z-50 border border-slate-700/50 backdrop-blur-md"
          >
            <span className="text-[15px] font-medium">{undoState.message}</span>
            <button 
              onClick={handleUndo}
              className="text-indigo-300 font-bold hover:text-indigo-200 text-sm uppercase tracking-wider transition-colors flex items-center"
            >
              <Undo2 className="w-4 h-4 mr-1.5" /> Undo
            </button>
            <button 
              onClick={() => setIsToastVisible(false)}
              className="text-slate-400 hover:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// --- Subcomponents ---

interface ExportButtonProps {
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  variant: 'dark' | 'indigo' | 'red' | 'blue';
}

const ExportButton: React.FC<ExportButtonProps> = ({ onClick, icon, label, variant }) => {
  const styles = {
    dark: 'bg-slate-800 hover:bg-slate-900 text-white',
    indigo: 'bg-indigo-600 hover:bg-indigo-700 text-white',
    red: 'bg-red-600 hover:bg-red-700 text-white',
    blue: 'bg-blue-600 hover:bg-blue-700 text-white'
  }[variant as 'dark' | 'indigo' | 'red' | 'blue'];

  return (
    <button 
      onClick={onClick}
      className={`${styles} text-[15px] font-bold py-3.5 px-8 rounded-xl transition-all shadow-md hover:shadow-lg flex items-center transform hover:-translate-y-0.5`}
    >
      {icon} {label}
    </button>
  );
}

interface PartCardProps {
  index: number;
  content: string;
  onUpdate: (c: string) => void;
}

const PartCard: React.FC<PartCardProps> = ({ index, content, onUpdate }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(content);
  const [copied, setCopied] = useState(false);

  const wordCount = content.match(/\S+/g)?.length || 0;

  const handleCopy = () => {
    navigator.clipboard.writeText(`Part ${index + 1}\n${content}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Part_${index + 1}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
      className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col transition-all hover:shadow-lg hover:-translate-y-1"
    >
      <div className="bg-gradient-to-r from-slate-50 via-white to-slate-50 border-b border-slate-100 px-6 py-5 flex justify-between items-center bg-white">
        <h3 className="font-bold text-xl text-slate-800 flex items-center tracking-tight">
          <span className="bg-indigo-600 text-white text-sm px-3 py-1 rounded-md mr-3 font-semibold shadow-sm">
            {index + 1}
          </span>
          Part {index + 1}
        </h3>
        <span className="text-sm font-semibold text-slate-500">
          {formatNumber(content.length)} Chars | {formatNumber(wordCount)} Words
        </span>
      </div>

      <div className="p-8 bg-white overflow-hidden">
        {isEditing ? (
          <textarea 
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            className="w-full h-72 p-5 border border-indigo-300 rounded-xl focus:ring-4 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none resize-y transition-all text-lg leading-relaxed bg-indigo-50/30 text-slate-800 shadow-inner font-medium"
            autoFocus
          />
        ) : (
          <div className="max-h-96 overflow-y-auto text-slate-700 whitespace-pre-wrap text-lg leading-relaxed font-medium pr-4">
            {content}
          </div>
        )}
      </div>

      <div className="bg-slate-50/80 border-t border-slate-100 px-6 py-6 flex flex-col sm:flex-row justify-between items-center gap-5">
        <div className="sm:ml-auto flex flex-wrap gap-3 w-full sm:w-auto">
          <button 
            onClick={() => {
              if (isEditing) onUpdate(editValue);
              setIsEditing(!isEditing);
            }}
            className={`flex-1 sm:flex-none py-3 px-6 rounded-xl transition-all border shadow-sm flex items-center justify-center font-bold text-[15px] ${
              isEditing ? 'bg-indigo-600 text-white border-indigo-700' : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
            }`}
          >
            {isEditing ? <><Check className="w-5 h-5 mr-1.5" /> Save Changes</> : <><Edit3 className="w-5 h-5 mr-1.5" /> Edit Part</>}
          </button>
          
          <button 
            onClick={handleCopy}
            className={`flex-1 sm:flex-none py-3 px-6 rounded-xl transition-all border shadow-sm flex items-center justify-center font-bold text-[15px] ${
              copied ? 'bg-emerald-600 text-white border-emerald-700' : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
            }`}
          >
            {copied ? <><CheckCircle2 className="w-5 h-5 mr-1.5" /> Copied!</> : <><Copy className="w-5 h-5 mr-1.5" /> Copy Text</>}
          </button>
          
          <button 
            onClick={handleDownload}
            className="flex-1 sm:flex-none bg-white hover:bg-slate-100 text-slate-700 py-3 px-6 rounded-xl transition-all border border-slate-200 shadow-sm flex items-center justify-center font-bold text-[15px]"
          >
            <Download className="w-5 h-5 mr-1.5 text-slate-500" />
            Download TXT
          </button>
        </div>
      </div>
    </motion.div>
  );
}

