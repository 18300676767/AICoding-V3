export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  complete: boolean;
  timestamp: number;
}

export interface SSECallback {
  onChunk: (content: string, isComplete: boolean) => void;
  onComplete: () => void;
  onError: (error: string) => void;
}

