import { Injectable, signal, computed } from '@angular/core';
import { db } from './firebase.config';
import {
  collection,
  doc,
  setDoc,
  onSnapshot,
  updateDoc,
  deleteDoc,
  orderBy,
  query,
  Timestamp
} from 'firebase/firestore';

export interface Message {
  role: 'user' | 'model';
  text: string;
  imageUrl?: string;
  tokens?: { input?: number; output?: number };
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

@Injectable({
  providedIn: 'root',
})
export class ChatHistoryService {
  chats = signal<ChatSession[]>([]);
  folders = signal<Folder[]>([]);
  activeChatId = signal<string | null>(null);

  activeChat = computed(() => {
    return this.chats().find((c) => c.id === this.activeChatId()) || null;
  });

  // Signal computado para obtener los tokens acumulados del chat activo
  activeChatTokens = computed(() => {
    const chat = this.activeChat();
    if (!chat || !chat.messages) return { input: 0, output: 0 };

    return chat.messages.reduce(
      (acc, msg) => {
        if (msg.tokens) {
          acc.input += msg.tokens.input || 0;
          acc.output += msg.tokens.output || 0;
        }
        return acc;
      },
      { input: 0, output: 0 }
    );
  });

  private chatsCollection = collection(db, 'chats');
  private foldersCollection = collection(db, 'folders');

  constructor() {
    this.listenToChats();
    this.listenToFolders();
  }

  private listenToChats() {
    const q = query(this.chatsCollection, orderBy('updatedAt', 'desc'));
    onSnapshot(q, (snapshot) => {
      const loadedChats: ChatSession[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          title: data['title'] || 'Sin título',
          folderId: data['folderId'] || null,
          messages: data['messages'] || [],
          createdAt: data['createdAt'] ? data['createdAt'].toDate() : new Date(),
          updatedAt: data['updatedAt'] ? data['updatedAt'].toDate() : new Date(),
        };
      });

      this.chats.set(loadedChats);

      if (!this.activeChatId() && loadedChats.length > 0) {
        this.activeChatId.set(loadedChats[0].id);
      }
    });
  }

  private listenToFolders() {
    const q = query(this.foldersCollection);
    onSnapshot(q, (snapshot) => {
      const loadedFolders: Folder[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          name: data['name'] || 'Nueva carpeta',
          color: data['color'] || '#1a73e8',
        };
      });
      this.folders.set(loadedFolders);
    });
  }

  async createNewChat(title?: string): Promise<string> {
    const newDocRef = doc(this.chatsCollection);
    const now = Timestamp.now();
    const newChat = {
      title: title || 'Nueva conversación',
      folderId: null,
      messages: [],
      createdAt: now,
      updatedAt: now,
    };

    await setDoc(newDocRef, newChat);
    this.activeChatId.set(newDocRef.id);
    return newDocRef.id;
  }

  async createFolder(name: string, color?: string): Promise<string> {
    const newDocRef = doc(this.foldersCollection);
    const newFolder = {
      name: name || 'Nueva Carpeta',
      color: color || '#1a73e8',
    };

    await setDoc(newDocRef, newFolder);
    return newDocRef.id;
  }

// En chat-history.service.ts
async addMessageToActiveChat(message: Message) {
  const chatId = this.activeChatId();
  const currentChat = this.activeChat();

  if (!chatId || !currentChat) return;

  // Creamos un objeto limpio eliminando claves con valor 'undefined'
  const cleanMessage: Message = {
    role: message.role,
    text: message.text || '',
    ...(message.imageUrl && { imageUrl: message.imageUrl }),
    ...(message.tokens && { tokens: message.tokens })
  };

  const updatedMessages = [...currentChat.messages, cleanMessage];

  const chatDocRef = doc(db, 'chats', chatId);
  await updateDoc(chatDocRef, {
    messages: updatedMessages,
    updatedAt: Timestamp.now(),
  });
}
  async renameChat(chatId: string, newTitle: string) {
    const chatDocRef = doc(db, 'chats', chatId);
    await updateDoc(chatDocRef, {
      title: newTitle,
      updatedAt: Timestamp.now(),
    });
  }

  async moveChatToFolder(chatId: string, folderId: string | null) {
    const chatDocRef = doc(db, 'chats', chatId);
    await updateDoc(chatDocRef, {
      folderId: folderId,
      updatedAt: Timestamp.now(),
    });
  }

  selectChat(chatId: string) {
    this.activeChatId.set(chatId);
  }

  async deleteChat(chatId: string, event?: Event) {
    if (event) {
      event.stopPropagation();
    }
    await deleteDoc(doc(db, 'chats', chatId));
    if (this.activeChatId() === chatId) {
      const remainingChats = this.chats().filter((c) => c.id !== chatId);
      this.activeChatId.set(remainingChats.length > 0 ? remainingChats[0].id : null);
    }
  }

  async deleteFolder(folderId: string, event?: Event) {
    if (event) {
      event.stopPropagation();
    }

    const chatsInFolder = this.chats().filter((c) => c.folderId === folderId);
    for (const chat of chatsInFolder) {
      await this.moveChatToFolder(chat.id, null);
    }

    await deleteDoc(doc(db, 'folders', folderId));
  }
}
