export interface Message {
  role: 'user' | 'model';
  text: string;
  tokens?: { input?: number; output?: number };
}

export interface Conversation {
  id: string;
  title: string;
  messages: Message[];
  createdAt: Date;
}
