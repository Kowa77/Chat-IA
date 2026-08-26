import { Injectable, signal, effect, computed } from '@angular/core';
import { ChatSession, Folder } from './chat.model';

@Injectable({
  providedIn: 'root',
})
export class ChatHistoryService {
  private readonly CHATS_KEY = 'chat_app_chats';
  private readonly FOLDERS_KEY = 'chat_app_folders';

  chats = signal<ChatSession[]>(this.loadFromStorage(this.CHATS_KEY, []));
  folders = signal<Folder[]>(this.loadFromStorage(this.FOLDERS_KEY, []));
  activeChatId = signal<string | null>(null);

  // 2. Agrega esta propiedad calculada (Signal derivado)
  activeChat = computed(() => this.chats().find((chat) => chat.id === this.activeChatId()) || null);

  constructor() {
    effect(() => {
      localStorage.setItem(this.CHATS_KEY, JSON.stringify(this.chats()));
    });

    effect(() => {
      localStorage.setItem(this.FOLDERS_KEY, JSON.stringify(this.folders()));
    });
  }

  private loadFromStorage<T>(key: string, defaultValue: T): T {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : defaultValue;
  }

  // --- Tus métodos habituales (createNewChat, moveChatToFolder, createFolder, etc.) ---
  createNewChat(title: string = 'Nueva conversación') {
    const newChat: ChatSession = {
      id: crypto.randomUUID(),
      title,
      messages: [],
      folderId: null,
      createdAt: new Date(),
    };
    this.chats.update((prev) => [newChat, ...prev]);
    this.activeChatId.set(newChat.id);
  }

  createFolder(name: string, color: string) {
    const newFolder: Folder = {
      id: crypto.randomUUID(),
      name,
      color,
    };
    this.folders.update((prev) => [...prev, newFolder]);
  }

  moveChatToFolder(chatId: string, folderId: string | null) {
    this.chats.update((prev) => prev.map((c) => (c.id === chatId ? { ...c, folderId } : c)));
  }

  renameChat(chatId: string, newTitle: string) {
    this.chats.update((prev) => prev.map((c) => (c.id === chatId ? { ...c, title: newTitle } : c)));
  }

  addMessageToActiveChat(message: { role: 'user' | 'model'; text: string }) {
    const activeId = this.activeChatId();
    if (!activeId) return;

    this.chats.update((prev) =>
      prev.map((c) => (c.id === activeId ? { ...c, messages: [...c.messages, message] } : c)),
    );
  }

  // Elimina un chat específico (esté o no en una carpeta)
deleteChat(chatId: string, event?: Event) {
  if (event) event.stopPropagation();
  this.chats.update((prev) => prev.filter((c) => c.id !== chatId));
  
  if (this.activeChatId() === chatId) {
    this.activeChatId.set(null);
  }
}

// Elimina una carpeta y deja sus chats como "Sueltos" (null)
deleteFolder(folderId: string, event?: Event) {
  if (event) event.stopPropagation();
  this.folders.update((prev) => prev.filter((f) => f.id !== folderId));
  this.chats.update((prev) =>
    prev.map((c) => (c.folderId === folderId ? { ...c, folderId: null } : c))
  );
}
}
