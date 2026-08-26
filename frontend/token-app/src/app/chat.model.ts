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

export interface Folder {
  id: string;
  name: string;
  color: string; // Ej: '#1a73e8', '#e37400', '#188038', '#a142f4'
}

export interface ChatSession {
  id: string;
  title: string;
  folderId?: string | null; // ID de la carpeta contenedora
  messages: Array<{ role: 'user' | 'model'; text: string }>;
  createdAt: Date;
}
