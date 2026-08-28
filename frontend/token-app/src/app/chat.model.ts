export interface Message {
  role: 'user' | 'model';
  text: string;
  imageUrl?: string;
  tokens?: { input?: number; output?: number };
}

export interface Conversation {
  id: string;
  title: string;
  messages: Message[];
  createdAt: Date;
}

export interface Folder {
  id: string;
  name: string;
  color: string;
}

export interface ChatSession {
  id: string;
  title: string;
  folderId?: string | null;
  messages: Message[];
  createdAt: Date;
  updatedAt?: Date;
}
