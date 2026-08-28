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

  copiedIndex = signal<number | null>(null);

  async copyMessage(text: string, index: number) {
    try {
      await navigator.clipboard.writeText(text);
      this.copiedIndex.set(index);
      setTimeout(() => this.copiedIndex.set(null), 2000);
    } catch (err) {
      console.error('Error al copiar:', err);
    }
  }

  private userIsScrollingUp = false;

  @ViewChild('chatContainer') chatContainer!: ElementRef;

  promptText = signal('');
  responseText = signal('');
  inputTokens = signal(0);
  outputTokens = signal(0);
  isLoading = signal(false);

  // Signals para gestionar el archivo, imagen o captura pegada
  selectedFileBase64 = signal<string | null>(null);
  selectedMimeType = signal<string | null>(null);
  selectedFileName = signal<string | null>(null);
  previewUrl = signal<string | null>(null); // Permite ver la vista previa en la interfaz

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
    if (this.userIsScrollingUp) return;
    setTimeout(() => {
      if (this.chatContainer?.nativeElement) {
        this.chatContainer.nativeElement.scrollTop = this.chatContainer.nativeElement.scrollHeight;
      }
    }, 50);
  }

  onScroll(event: Event) {
    const element = event.target as HTMLElement;
    const atBottom = element.scrollHeight - element.scrollTop <= element.clientHeight + 100;
    this.userIsScrollingUp = !atBottom;
  }

  // Intercepta la acción de pegar (Ctrl+V / Cmd+V) desde el portapapeles
  onPaste(event: ClipboardEvent) {
    const items = event.clipboardData?.items;
    if (!items) return;

    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf('image') !== -1) {
        const file = items[i].getAsFile();
        if (file) {
          this.handleFile(file, 'captura-pantalla.png');
        }
        break;
      }
    }
  }

  // Captura de archivo seleccionado con el botón tradicional
  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (!input.files?.length) return;

    const file = input.files[0];
    this.handleFile(file, file.name);
  }

  // Procesa el archivo File tanto para la vista previa local como para el Base64 que va a Gemini
  private handleFile(file: File, fileName: string) {
    this.selectedMimeType.set(file.type);
    this.selectedFileName.set(fileName);

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      this.previewUrl.set(dataUrl); // URL de la imagen para la etiqueta <img>

      const base64String = dataUrl.split(',')[1];
      this.selectedFileBase64.set(base64String); // Base64 puro para Gemini
    };
    reader.readAsDataURL(file);
  }

  clearFile() {
    this.selectedFileBase64.set(null);
    this.selectedMimeType.set(null);
    this.selectedFileName.set(null);
    this.previewUrl.set(null);
  }

  async processPrompt() {
    const prompt = this.promptText().trim();
    const fileBase64 = this.selectedFileBase64() || undefined;
    const mimeType = this.selectedMimeType() || undefined;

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

    await this.historyService.addMessageToActiveChat({
      role: 'user',
      text: userQuery || '📄 [Archivo/Imagen adjunta]',
    });

    this.scrollToBottom();

    const activeChat = this.historyService.activeChat();
    const messagesHistory: ChatMessage[] = activeChat
      ? activeChat.messages.map((m) => ({ role: m.role, text: m.text }))
      : [{ role: 'user', text: userQuery || '📄 [Archivo/Imagen adjunta]' }];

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
      complete: async () => {
        if (this.responseText()) {
          await this.historyService.addMessageToActiveChat({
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
