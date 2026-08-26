import { Component, signal, inject, effect, ElementRef, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ChatService, ChatMessage } from './chat.service';
import { Sidebar } from './sidebar/sidebar';
import { ChatHistoryService } from './chat-history.service';
import { MarkdownComponent } from 'ngx-markdown';

@Component({
  selector: 'app-root',
  imports: [FormsModule, Sidebar, MarkdownComponent],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private chatService = inject(ChatService);
  public historyService = inject(ChatHistoryService);

  @ViewChild('chatContainer') chatContainer!: ElementRef;

  promptText = signal('');
  responseText = signal('');
  inputTokens = signal(0);
  outputTokens = signal(0);
  isLoading = signal(false);

  // Signals para gestionar el archivo adjunto
  selectedFileBase64 = signal<string | null>(null);
  selectedMimeType = signal<string | null>(null);
  selectedFileName = signal<string | null>(null);

  constructor() {
    effect(() => {
      const activeChat = this.historyService.activeChat();
      if (!this.isLoading()) {
        this.promptText.set('');
        this.responseText.set('');
        this.clearFile();
        this.scrollToBottom();
      }
    });
  }

  scrollToBottom() {
    setTimeout(() => {
      if (this.chatContainer?.nativeElement) {
        this.chatContainer.nativeElement.scrollTop = this.chatContainer.nativeElement.scrollHeight;
      }
    }, 50);
  }

  // Captura de archivo (imágenes y PDFs)
  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (!input.files?.length) return;

    const file = input.files[0];
    this.selectedMimeType.set(file.type);
    this.selectedFileName.set(file.name);

    const reader = new FileReader();
    reader.onload = () => {
      const base64String = (reader.result as string).split(',')[1];
      this.selectedFileBase64.set(base64String);
    };
    reader.readAsDataURL(file);
  }

  clearFile() {
    this.selectedFileBase64.set(null);
    this.selectedMimeType.set(null);
    this.selectedFileName.set(null);
  }

  processPrompt() {
    const prompt = this.promptText().trim();
    const fileBase64 = this.selectedFileBase64() || undefined;
    const mimeType = this.selectedMimeType() || undefined;

    if ((!prompt && !fileBase64) || this.isLoading()) return;

    // 1. Si no existe un chat activo, se crea uno nuevo
    if (!this.historyService.activeChatId()) {
      const title = prompt
        ? prompt.slice(0, 25) + (prompt.length > 25 ? '...' : '')
        : 'Consulta con archivo';
      this.historyService.createNewChat(title);
    }

    const userQuery = prompt;
    this.promptText.set('');
    this.isLoading.set(true);
    this.responseText.set('');

    // 2. Registrar el mensaje del usuario
    this.historyService.addMessageToActiveChat({
      role: 'user',
      text: userQuery || '📄 [Archivo adjunto]',
    });

    this.scrollToBottom();

    // 3. Obtener historial completo para Gemini
    const activeChat = this.historyService.activeChat();
    const messagesHistory: ChatMessage[] = activeChat
      ? activeChat.messages.map((m) => ({ role: m.role, text: m.text }))
      : [{ role: 'user', text: userQuery || '📄 [Archivo adjunto]' }];

    // 4. Iniciar streaming con el backend
    this.chatService.streamChat(messagesHistory, fileBase64, mimeType).subscribe({
      next: (event) => {
        if (event.type === 'text' && event.text) {
          this.responseText.update((prev) => prev + event.text);
          this.scrollToBottom();
        } else if (event.type === 'input_tokens' && event.count !== undefined) {
          this.inputTokens.set(event.count);
        } else if (event.type === 'usage_metadata' && event.outputTokens !== undefined) {
          this.outputTokens.set(event.outputTokens);
        }
      },
      error: (err) => {
        console.error('Error procesando respuesta:', err);
        this.isLoading.set(false);
        this.responseText.set('');
        this.clearFile();
      },
      complete: () => {
        if (this.responseText()) {
          this.historyService.addMessageToActiveChat({
            role: 'model',
            text: this.responseText(),
          });
        }

        this.responseText.set('');
        this.clearFile();
        this.isLoading.set(false);
        this.scrollToBottom();
      },
    });
  }
}
