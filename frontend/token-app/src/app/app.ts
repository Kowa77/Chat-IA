import { Component, ElementRef, ViewChild, signal, effect, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MarkdownModule } from 'ngx-markdown';
import { ChatService, ChatMessage } from './chat.service';
import { ChatHistoryService } from './chat-history.service';
import { Sidebar } from './sidebar/sidebar';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule, MarkdownModule, Sidebar],
  templateUrl: './app.html',
  styleUrls: ['./app.css'],
})
export class AppComponent {
  @ViewChild('chatContainer') private chatContainer!: ElementRef;

  chatService = inject(ChatService);
  historyService = inject(ChatHistoryService);

  promptText = signal<string>('');
  responseText = signal<string>('');
  isLoading = signal<boolean>(false);
  copiedIndex = signal<number | null>(null);

  inputTokens = signal<number>(0);
  outputTokens = signal<number>(0);

  selectedFileName = signal<string | null>(null);
  selectedFileBase64 = signal<string | null>(null);
  selectedMimeType = signal<string | null>(null);
  previewUrl = signal<string | null>(null);

  constructor() {
    effect(() => {
      // Obtener tokens guardados desde Firestore para la conversación activa
      const tokens = this.historyService.activeChatTokens();

      if (!this.isLoading()) {
        this.inputTokens.set(tokens.input);
        this.outputTokens.set(tokens.output);
        this.promptText.set('');
        this.responseText.set('');
        this.clearFile();
        this.scrollToBottom();
      }
    });
  }

  onPaste(event: ClipboardEvent) {
    const items = event.clipboardData?.items;
    if (!items) return;

    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf('image') !== -1) {
        const file = items[i].getAsFile();
        if (file) {
          this.handleFile(file, `captura_${Date.now()}.png`);
          break;
        }
      }
    }
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      const file = input.files[0];
      this.handleFile(file, file.name);
    }
  }

  private handleFile(file: File, fileName: string) {
    this.selectedFileName.set(fileName);
    this.selectedMimeType.set(file.type);

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      this.previewUrl.set(result);
      const base64Data = result.split(',')[1];
      this.selectedFileBase64.set(base64Data);
    };
    reader.readAsDataURL(file);
  }

  clearFile() {
    this.selectedFileName.set(null);
    this.selectedFileBase64.set(null);
    this.selectedMimeType.set(null);
    this.previewUrl.set(null);
  }

  async processPrompt() {
    const prompt = this.promptText().trim();
    const fileBase64 = this.selectedFileBase64() || undefined;
    const mimeType = this.selectedMimeType() || undefined;
    const currentPreview = this.previewUrl() || undefined;

    if ((!prompt && !fileBase64) || this.isLoading()) return;

    if (!this.historyService.activeChatId()) {
      const title = prompt
        ? prompt.slice(0, 25) + (prompt.length > 25 ? '...' : '')
        : 'Consulta con archivo';
      await this.historyService.createNewChat(title);
    }

    const userQuery = prompt;
    this.promptText.set('');
    this.isLoading.set(true);
    this.responseText.set('');

    let currentInputTokens = 0;
    let currentOutputTokens = 0;

    // Guardar el mensaje del usuario evitando enviar imageUrl si es undefined
    await this.historyService.addMessageToActiveChat({
      role: 'user',
      text: userQuery,
      ...(currentPreview ? { imageUrl: currentPreview } : {})
    });

    this.scrollToBottom();

    const activeChat = this.historyService.activeChat();
    const messagesHistory: ChatMessage[] = activeChat
      ? activeChat.messages.map((m) => ({ role: m.role, text: m.text }))
      : [{ role: 'user', text: userQuery }];

    this.chatService.streamChat(messagesHistory, fileBase64, mimeType).subscribe({
      next: (event) => {
        if (event.type === 'text' && event.text) {
          this.responseText.update((prev) => prev + event.text);
          this.scrollToBottom();
        } else if (event.type === 'input_tokens' && event.count !== undefined) {
          currentInputTokens = event.count;
          const baseInput = this.historyService.activeChatTokens().input;
          this.inputTokens.set(baseInput + currentInputTokens);
        } else if (event.type === 'usage_metadata' && event.outputTokens !== undefined) {
          currentOutputTokens = event.outputTokens;
          const baseOutput = this.historyService.activeChatTokens().output;
          this.outputTokens.set(baseOutput + currentOutputTokens);
        }
      },
      error: (err) => {
        console.error('Error procesando respuesta:', err);
        this.isLoading.set(false);
        this.responseText.set('');
        this.clearFile();
      },
      complete: async () => {
        if (this.responseText()) {
          // Guardar mensaje del modelo adjuntando tokens consumidos
          await this.historyService.addMessageToActiveChat({
            role: 'model',
            text: this.responseText(),
            tokens: {
              input: currentInputTokens,
              output: currentOutputTokens,
            },
          });
        }

        this.responseText.set('');
        this.clearFile();
        this.isLoading.set(false);
        this.scrollToBottom();
      },
    });
  }

  copyMessage(text: string, index: number) {
    navigator.clipboard.writeText(text).then(() => {
      this.copiedIndex.set(index);
      setTimeout(() => this.copiedIndex.set(null), 2000);
    });
  }

  private scrollToBottom(): void {
    setTimeout(() => {
      if (this.chatContainer) {
        this.chatContainer.nativeElement.scrollTop =
          this.chatContainer.nativeElement.scrollHeight;
      }
    }, 100);
  }
}
