import React, { useState, useEffect } from 'react';
import { GoogleGenAI, Type } from "@google/genai";
import { Chapter, QuizSection } from '../types';
import { DB } from '../services/db';

interface QuizEngineProps {
  chapter: Chapter;
  onClose: () => void;
  mode: 'practice' | 'test';
  lastMarks: number;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
}

const QuizEngine: React.FC<QuizEngineProps> = ({ 
  chapter, 
  onClose, 
  mode, 
  lastMarks,
  isDarkMode,
  onToggleDarkMode 
}) => {
  const [status, setStatus] = useState<'loading' | 'active' | 'result' | 'error'>('loading');
  const [sections, setSections] = useState<QuizSection[]>([]);
  const [activeSectionIndex, setActiveSectionIndex] = useState(0);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    generateInitialQuestions();
  }, [chapter]);

  const generateInitialQuestions = async () => {
    setStatus('loading');
    try {
      // FIX: Use import.meta.env for Vite projects
      const apiKey = import.meta.env.VITE_API_KEY;
      
      if (!apiKey) {
        throw new Error("VITE_API_KEY is missing. Please add it to Vercel Environment Variables.");
      }

      const ai = new GoogleGenAI({ apiKey });
      const prompt = `Generate 10 high-quality NEET MCQs for: "${chapter.name}".
      Subject: Biology/Science. Difficulty: ${lastMarks > 550 ? 'Hard' : 'Standard'}.
      Include: 1 correct option (0-3), 3 distractors, and an explanation starting with 'DR MAM Logic:'.
      Format: JSON array of objects with question, options, correctAnswer, and explanation.`;

      const response = await ai.models.generateContent({
        model: "gemini-1.5-flash-latest", 
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                question: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                correctAnswer: { type: Type.INTEGER },
                explanation: { type: Type.STRING }
              },
              required: ["question", "options", "correctAnswer", "explanation"]
            }
          }
        }
      });

      const data = JSON.parse(response.text || "[]");
      if (!data || data.length === 0) throw new Error("Server generated empty question set.");
      
      setSections([{ title: "Section 1: Core Fundamentals", questions: data }]);
      setStatus('active');
    } catch (err: any) {
      console.error("Quiz Error:", err);
      setErrorMsg(err.message || "Failed to link with AI server.");
      setStatus('error');
    }
  };

  const handleAnswer = (idx: number) => {
    if (selectedAnswer !== null) return;
    setSelectedAnswer(idx);
    if (idx === sections[activeSectionIndex].questions[currentQuestionIndex].correctAnswer) {
      setScore(s => s + 1);
    }
  };

  const handleNext = () => {
    const isLastInSec = currentQuestionIndex === sections[activeSectionIndex].questions.length - 1;
    if (!isLastInSec) {
      setCurrentQuestionIndex(prev => prev + 1);
      setSelectedAnswer(null);
    } else {
      DB.saveExamResult({
        chapterId: chapter.id,
        score: score,
        total: 10,
        timestamp: new Date().toISOString()
      });
      setStatus('result');
    }
  };

  if (status === 'loading') {
    return (
      <div className="fixed inset-0 z-[200] bg-white dark:bg-slate-950 flex flex-col items-center justify-center p-10 text-center">
        <div className="w-20 h-20 border-4 border-emerald-100 dark:border-slate-800 border-t-emerald-600 rounded-full animate-spin mb-8"></div>
        <h2 className="text-2xl font-black text-slate-900 dark:text-slate-100 mb-2">Initializing Exam Module</h2>
        <p className="text-slate-500 text-xs uppercase tracking-widest">Generating MCQs for {chapter.name}...</p>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="fixed inset-0 z-[200] bg-white dark:bg-slate-950 flex flex-col items-center justify-center p-10 text-center">
        <div className="text-6xl mb-6">🛰️</div>
        <h2 className="text-2xl font-black text-slate-900 dark:text-slate-100 mb-4">Sync Disrupted</h2>
        <p className="text-slate-500 mb-8 max-w-sm">{errorMsg}</p>
        <button onClick={generateInitialQuestions} className="px-8 py-4 bg-emerald-600 text-white rounded-2xl font-black uppercase text-xs">Retry Link</button>
      </div>
    );
  }

  if (status === 'result') {
    return (
      <div className="fixed inset-0 z-[200] bg-white dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center">
          <h2 className="text-4xl font-black text-slate-900 dark:text-slate-100 mb-2">Exam Complete</h2>
          <div className="text-3xl font-black text-emerald-600 mb-12">{score}/10 Correct</div>
          <button onClick={onClose} className="w-full max-w-xs py-5 bg-emerald-600 text-white rounded-[1.5rem] font-black uppercase">Return to Dashboard</button>
      </div>
    );
  }

  const currentQ = sections[activeSectionIndex].questions[currentQuestionIndex];

  return (
    <div className="fixed inset-0 z-[200] bg-white dark:bg-slate-950 flex flex-col">
      <div className="bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 px-6 py-5 flex justify-between items-center">
        <h3 className="font-black text-slate-900 dark:text-slate-100 text-lg">{chapter.name}</h3>
        <button onClick={onToggleDarkMode} className="text-2xl">{isDarkMode ? '🌞' : '🌙'}</button>
      </div>

      <div className="flex-1 overflow-y-auto p-6 md:p-12">
        <div className="max-w-3xl mx-auto">
          <div className="bg-white dark:bg-slate-900 p-10 rounded-[3rem] border border-slate-50 dark:border-slate-800 mb-8">
            <h4 className="text-2xl font-black text-slate-900 dark:text-slate-100 mb-12">{currentQ.question}</h4>
            <div className="space-y-4">
              {currentQ.options.map((opt, idx) => (
                <button 
                  key={idx} 
                  onClick={() => handleAnswer(idx)} 
                  className={`w-full p-6 rounded-[2rem] border-2 text-left flex items-center gap-6 ${
                    selectedAnswer === null 
                      ? 'border-slate-100 dark:border-slate-800 hover:border-emerald-200' 
                      : idx === currentQ.correctAnswer 
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-900' 
                        : selectedAnswer === idx 
                          ? 'border-red-500 bg-red-50 dark:bg-red-900/20 text-red-900' 
                          : 'opacity-30 pointer-events-none'
                  }`}
                >
                  <span className="font-bold text-lg">{opt}</span>
                </button>
              ))}
            </div>
          </div>
          {selectedAnswer !== null && (
            <div className="bg-emerald-50 dark:bg-emerald-900/20 p-8 rounded-[2.5rem] border border-emerald-100">
               <p className="text-slate-700 dark:text-slate-400 font-bold italic">{currentQ.explanation}</p>
            </div>
          )}
        </div>
      </div>

      <div className="p-8 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-center">
        <button onClick={handleNext} disabled={selectedAnswer === null} className="w-full max-w-3xl py-6 bg-emerald-600 text-white rounded-[1.5rem] font-black uppercase disabled:opacity-30">
          {currentQuestionIndex === 9 ? 'Finish Exam' : 'Next Question'}
        </button>
      </div>
    </div>
  );
};

export default QuizEngine;