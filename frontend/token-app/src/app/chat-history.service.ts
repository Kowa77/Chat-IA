import { Injectable, signal, computed } from '@angular/core';
import { Conversation, Message } from './chat.model';

@Injectable({ providedIn: 'root' })
export class ChatHistoryService {
  conversations = signal<Conversation[]>(this.loadFromStorage());
  activeChatId = signal<string | null>(null);

  // Chat activo actual
  activeChat = computed(
    () => this.conversations().find((c) => c.id === this.activeChatId()) || null,
  );

  constructor() {
    if (this.conversations().length > 0 && !this.activeChatId()) {
      this.activeChatId.set(this.conversations()[0].id);
    }
  }

  createNewChat(): string {
    const newChat: Conversation = {
      id: crypto.randomUUID(),
      title: 'Nueva Conversación',
      messages: [],
      createdAt: new Date(),
    };

    this.conversations.update((chats) => [newChat, ...chats]);
    this.activeChatId.set(newChat.id);
    this.saveToStorage();
    return newChat.id;
  }

  selectChat(id: string) {
    this.activeChatId.set(id);
  }

  deleteChat(id: string, event: Event) {
    event.stopPropagation(); // Evita seleccionar el chat al hacer clic en eliminar
    this.conversations.update((chats) => chats.filter((c) => c.id !== id));

    if (this.activeChatId() === id) {
      const remaining = this.conversations();
      this.activeChatId.set(remaining.length > 0 ? remaining[0].id : null);
    }
    this.saveToStorage();
  }

  addMessageToActiveChat(message: Message) {
    const currentId = this.activeChatId() || this.createNewChat();

    this.conversations.update((chats) =>
      chats.map((chat) => {
        if (chat.id === currentId) {
          const updatedMessages = [...chat.messages, message];
          // Genera un título automático basado en la primera pregunta
          const title =
            chat.messages.length === 0 && message.role === 'user'
              ? message.text.slice(0, 30) + '...'
              : chat.title;

          return { ...chat, title, messages: updatedMessages };
        }
        return chat;
      }),
    );
    this.saveToStorage();
  }

  private saveToStorage() {
    localStorage.setItem('gemini_chats', JSON.stringify(this.conversations()));
  }

  private loadFromStorage(): Conversation[] {
    const data = localStorage.getItem('gemini_chats');
    return data ? JSON.parse(data) : [];
  }
}
