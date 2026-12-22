'use client';

import { useState, useRef, useEffect } from 'react';
import { CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Bot, User, Loader, RefreshCw, Clock, Mic, MicOff } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { cn } from '@/lib/utils';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useSpeechRecognition } from '@/hooks/use-speech-recognition';
import { useLanguage } from '@/context/language-provider';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { apiClient } from '@/lib/api-client';

type Message = {
  role: 'user' | 'assistant';
  content: string;
};

type SymptomCheckerProps = {
  initialInput?: string;
};

const CHAT_HISTORY_KEY = 'symptom-checker-history';
const MAX_HISTORY = 5;

export default function SymptomChecker({ initialInput }: SymptomCheckerProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { language: appLanguage, availableLanguages } = useLanguage();
  const [language, setLanguage] = useState(appLanguage || 'English');
  const [chatHistory, setChatHistory] = useState<Message[][]>([]);
  const { toast } = useToast();
  const scrollAreaRef = useRef<HTMLDivElement>(null);

  const { isListening, transcript, startListening, stopListening, hasRecognitionSupport } =
    useSpeechRecognition();

  useEffect(() => {
    if (appLanguage) setLanguage(appLanguage);
  }, [appLanguage]);

  useEffect(() => {
    if (transcript && isListening) {
      setInput(transcript);
    }
  }, [transcript, isListening]);

  useEffect(() => {
    try {
      const storedHistory = localStorage.getItem(CHAT_HISTORY_KEY);
      if (storedHistory) {
        setChatHistory(JSON.parse(storedHistory));
      }
    } catch (error) {
      console.error('Failed to load chat history from localStorage', error);
    }
  }, []);

  const saveCurrentChat = () => {
    if (messages.length === 0) return;
    try {
      const newHistory = [messages, ...chatHistory].slice(0, MAX_HISTORY);
      setChatHistory(newHistory);
      localStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify(newHistory));
    } catch (error) {
      console.error('Failed to save chat history to localStorage', error);
    }
  };

  const startNewChat = () => {
    saveCurrentChat();
    setMessages([]);
  };

  const loadChatFromHistory = (chat: Message[]) => {
    saveCurrentChat();
    setMessages(chat);
    setChatHistory((prev) => prev.filter((h) => h !== chat));
  };

  useEffect(() => {
    if (initialInput) {
      setInput(initialInput);
    }
  }, [initialInput]);

  useEffect(() => {
    if (scrollAreaRef.current) {
      const viewport = scrollAreaRef.current.querySelector('div');
      if (viewport) {
        viewport.scrollTo({ top: viewport.scrollHeight, behavior: 'smooth' });
      }
    }
  }, [messages]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = input.trim();
    if (!query || isLoading) return;

    const userMessage: Message = { role: 'user', content: query };
    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      if (query.length < 3) {
        throw new Error('Please describe your symptoms or query in at least 3 characters.');
      }
      const res = await apiClient.checkSymptoms({ query, prakriti: 'unknown' });
      const metaFooter = `\n\n---\n*NLP Intent:* \`${res.nlp_classification.intent}\` (${(
        res.nlp_classification.confidence * 100
      ).toFixed(0)}% confidence) · *Retrieved:* ${res.parallel_branches.csv_branch_count} Ayurvedic records, ${res.parallel_branches.json_branch_count} formulations`;
      const assistantMessage: Message = {
        role: 'assistant',
        content: `${res.markdown_summary}${metaFooter}`,
      };
      setMessages((prev) => [...prev, assistantMessage]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to evaluate symptoms.';
      toast({
        variant: 'destructive',
        title: 'Error',
        description: msg,
      });
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: "I'm sorry, I encountered an error processing that request. Please try again.",
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-[70vh]">
      <CardHeader className="pt-0 flex-shrink-0 flex-row justify-between items-center gap-4 flex-wrap">
        <p className="text-sm text-muted-foreground">
          Describe your symptoms to get initial Ayurvedic &amp; clinical guidance. This is not a
          substitute for professional medical advice.
        </p>
        <div className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" disabled={chatHistory.length === 0}>
                <Clock className="h-4 w-4" />
                <span className="sr-only">Chat History</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Recent Chats</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {chatHistory.map((chat, index) => (
                <DropdownMenuItem key={index} onClick={() => loadChatFromHistory(chat)}>
                  {chat[0]?.content.substring(0, 30)}... ({chat.length} messages)
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="outline" size="icon" onClick={startNewChat} title="New Chat">
            <RefreshCw className="h-4 w-4" />
            <span className="sr-only">New Chat</span>
          </Button>
          <Select value={language} onValueChange={setLanguage}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Select Language" />
            </SelectTrigger>
            <SelectContent>
              {availableLanguages.map((lang) => (
                <SelectItem key={lang.value} value={lang.value}>
                  {lang.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent className="flex-grow overflow-hidden">
        <ScrollArea className="h-full" ref={scrollAreaRef}>
          <div className="space-y-4 pr-4">
            {messages.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground p-8">
                <Bot size={48} className="mb-4 text-primary" />
                <p>
                  Hi, I am Amrita, your personal Healthcare &amp; Ayurvedic Assistant.
                  <br /> Ask me about a symptom, remedy, or condition (e.g., &ldquo;burning
                  stomach and acid reflux&rdquo;).
                </p>
              </div>
            )}
            {messages.map((msg, index) => (
              <div
                key={index}
                className={cn(
                  'flex items-start gap-3',
                  msg.role === 'user' ? 'justify-end' : 'justify-start'
                )}
              >
                {msg.role === 'assistant' && (
                  <Avatar className="h-8 w-8 bg-accent text-accent-foreground">
                    <AvatarFallback>
                      <Bot size={18} />
                    </AvatarFallback>
                  </Avatar>
                )}
                <div
                  className={cn(
                    'max-w-[80%] rounded-lg p-3 text-sm',
                    msg.role === 'user'
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-secondary text-secondary-foreground'
                  )}
                >
                  {msg.role === 'assistant' ? (
                    <div className="sanjeevani-markdown">
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={{
                          a: ({ ...props }) => (
                            <a
                              {...props}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary underline"
                            />
                          ),
                        }}
                      >
                        {msg.content}
                      </ReactMarkdown>
                    </div>
                  ) : (
                    msg.content
                  )}
                </div>
                {msg.role === 'user' && (
                  <Avatar className="h-8 w-8">
                    <AvatarFallback>
                      <User size={18} />
                    </AvatarFallback>
                  </Avatar>
                )}
              </div>
            ))}
            {isLoading && (
              <div className="flex items-start gap-3 justify-start">
                <Avatar className="h-8 w-8 bg-accent text-accent-foreground">
                  <AvatarFallback>
                    <Bot size={18} />
                  </AvatarFallback>
                </Avatar>
                <div className="flex items-center space-x-2 rounded-lg bg-secondary p-3 text-sm">
                  <Loader className="h-4 w-4 animate-spin" />
                  <span>Thinking...</span>
                </div>
              </div>
            )}
          </div>
        </ScrollArea>
      </CardContent>
      <CardFooter className="flex-shrink-0">
        <form onSubmit={handleSubmit} className="flex w-full gap-2 relative">
          <Button
            type="button"
            size="icon"
            variant={isListening ? 'destructive' : 'secondary'}
            className={cn('shrink-0 transition-all', isListening && 'animate-pulse')}
            onClick={() => {
              if (isListening) stopListening();
              else startListening(language);
            }}
            disabled={!hasRecognitionSupport}
            title={
              !hasRecognitionSupport
                ? 'Speech recognition not supported in this browser'
                : 'Toggle voice input'
            }
          >
            {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </Button>

          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              isListening
                ? 'Listening...'
                : 'e.g., High fever with chills and body ache...'
            }
            className="flex-1"
            rows={1}
            disabled={isLoading}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSubmit(e);
              }
            }}
          />
          <Button type="submit" disabled={isLoading || !input.trim()}>
            Send
          </Button>
        </form>
      </CardFooter>
    </div>
  );
}
