import { Component, signal, inject, effect } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ChatService } from './chat.service';
import { Sidebar } from './sidebar/sidebar';
import { ChatHistoryService } from './chat-history.service';

@Component({
  selector: 'app-root',
  imports: [FormsModule, Sidebar],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private chatService = inject(ChatService);
  public historyService = inject(ChatHistoryService);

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
      }
    });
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
    const currentPrompt = this.promptText().trim();
    const fileBase64 = this.selectedFileBase64();
    const mimeType = this.selectedMimeType();

    // Permitir enviar si hay al menos texto o archivo
    if ((!currentPrompt && !fileBase64) || this.isLoading()) return;

    this.isLoading.set(true);
    this.responseText.set('');
    this.inputTokens.set(0);
    this.outputTokens.set(0);

    // Formatear texto a mostrar en el historial si lleva adjunto
    const userMessageText = fileBase64
      ? `📎 [Archivo: ${this.selectedFileName()}] ${currentPrompt}`
      : currentPrompt;

    this.historyService.addMessageToActiveChat({
      role: 'user',
      text: userMessageText,
    });

    this.promptText.set('');

    // Enviar a ChatService pasando el archivo
    this.chatService
      .streamChat(currentPrompt, fileBase64 || undefined, mimeType || undefined)
      .subscribe({
        next: (event) => {
          if (event.type === 'input_tokens') {
            this.inputTokens.set(event.count || 0);
          } else if (event.type === 'text') {
            this.responseText.update((prev) => prev + event.text);
          } else if (event.type === 'usage_metadata') {
            this.outputTokens.set(event.outputTokens || 0);
          }
        },
        error: (err) => {
          console.error('Error en transmisión:', err);
          this.isLoading.set(false);
          this.clearFile();
        },
        complete: () => {
          this.historyService.addMessageToActiveChat({
            role: 'model',
            text: this.responseText(),
            tokens: {
              input: this.inputTokens(),
              output: this.outputTokens(),
            },
          });
          this.isLoading.set(false);
          this.clearFile(); // Limpiar adjunto al finalizar
        },
      });
  }
}
