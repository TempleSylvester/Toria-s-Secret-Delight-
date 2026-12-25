import React, { useState } from 'react';
import { Bot, Send } from 'lucide-react';
import { askAdminAssistant } from '../../lib/adminApi';
import { SiteContent } from '../../types/site';

interface Message {
  role: 'user' | 'assistant';
  text: string;
}

const STARTER_QUESTIONS = [
  'How do I replace the main cake photo from my phone?',
  'How do I change the ₦180,000 fee or ₦50,000 accommodation?',
  'Write a short announcement about the next training intake.',
  'How do I edit the beginners start-up kit list?',
];

export const AdminAssistantPanel: React.FC<{ content: SiteContent }> = ({ content }) => {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      text: "Hello! I'm your site helper for Toria's Secret Delight. Ask me how to change photos, update the ₦180,000 fee or ₦50,000 accommodation, edit your classes, write an update, or change your phone and social links. I never change or publish anything on my own.",
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const sendQuestion = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setError('');
    setInput('');
    const nextHistory = [...messages, { role: 'user' as const, text: trimmed }];
    setMessages(nextHistory);
    setSending(true);
    try {
      const contextSummary = `Current draft: Hero="${content.heroTitle}", TrainingFee="${content.standardFee}", Accommodation="${content.accommodationFee}", Policy="${content.paymentPolicy}", StartUpKit=${content.startupKit?.length || 0} items, Cakes=${content.cakeCourses.length}, Pastries=${content.pastryCourses.length}, Phone="${content.contact.phoneDisplay}", TikTok="${content.contact.tiktokHandle}", Location="${content.contact.location}".`;
      const reply = await askAdminAssistant({
        message: trimmed,
        contextSummary,
        history: messages.slice(-6),
      });
      setMessages([...nextHistory, { role: 'assistant', text: reply }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assistant could not reply right now.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="rounded-3xl bg-white dark:bg-[#220915] border border-[#6E0B35]/12 dark:border-[#F6CFE0]/15 flex flex-col h-[calc(100vh-200px)] min-h-[480px] max-h-[760px]">
      <div className="p-5 border-b border-[#6E0B35]/10 dark:border-[#F6CFE0]/12 flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-[#FDF2F7] dark:bg-[#3D041E] text-[#C80B60] dark:text-[#F5C400] flex items-center justify-center shrink-0">
          <Bot className="w-5 h-5" />
        </div>
        <div>
          <h2 className="font-display text-xl font-bold">Site Helper</h2>
          <p className="text-xs text-[#7A5264] dark:text-[#B993A5]">
            Only visible to you and your team. Guides you step by step — never changes anything on its own.
          </p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                m.role === 'user'
                  ? 'bg-[#C80B60] text-white'
                  : 'bg-[#FDF2F7] dark:bg-[#2C0D1C] text-[#230613] dark:text-[#FCEEF4]'
              }`}
            >
              {m.text}
            </div>
          </div>
        ))}
        {sending && (
          <div className="flex justify-start">
            <div className="rounded-2xl px-4 py-3 text-sm bg-[#FDF2F7] dark:bg-[#2C0D1C] text-[#7A5264] dark:text-[#B993A5]">
              Thinking...
            </div>
          </div>
        )}
        {error && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-4 py-3 text-xs text-rose-800 dark:text-rose-200">
            {error}
          </div>
        )}
      </div>

      <div className="px-5 pt-2 pb-3 flex flex-wrap gap-2 border-t border-[#6E0B35]/8 dark:border-[#F6CFE0]/10">
        {STARTER_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={sending}
            onClick={() => sendQuestion(q)}
            className="px-3 py-1.5 rounded-full text-xs border border-[#6E0B35]/15 dark:border-[#F6CFE0]/20 text-[#5C3144] dark:text-[#E5C6D4] hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C] disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendQuestion(input);
        }}
        className="p-4 pt-1 flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask how to edit prices, upload photos, or write a post..."
          className="flex-1 px-4 py-3 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm focus:outline-none focus:ring-2 focus:ring-[#C80B60]"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          aria-label="Send message"
          className="w-11 h-11 rounded-full bg-[#C80B60] text-white flex items-center justify-center hover:bg-[#A6084F] disabled:opacity-50 shrink-0"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
