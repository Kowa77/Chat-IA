import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ChatHistoryService } from '../chat-history.service';
import { ChatSession } from '../chat.model';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.css',
})
export class Sidebar {
  // Inyección del servicio de historial
  historyService = inject(ChatHistoryService);

  // Estado local para la edición de nombres de chat
  editingChatId = signal<string | null>(null);
  editingTitle = signal<string>('');

  // Estado local para la creación de carpetas
  newFolderName = signal<string>('');
  selectedFolderColor = signal<string>('#1a73e8');

  // Paleta de colores para las carpetas
  colors: string[] = [
    '#1a73e8', // Azul Gemini
    '#ea4335', // Rojo
    '#fbbc04', // Amarillo / Naranja
    '#34a853', // Verde
    '#a142f4', // Púrpura
    '#ff6d01', // Naranja oscuro
  ];

  draggedChatId: string | null = null;

  onDragStart(event: DragEvent, chatId: string) {
    this.draggedChatId = chatId;
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', chatId);
    }
  }

  onDragOver(event: DragEvent) {
    // Necesario para permitir la acción de soltar (drop)
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move';
    }
  }

  onDrop(event: DragEvent, folderId: string | null) {
    event.preventDefault();
    if (this.draggedChatId) {
      this.historyService.moveChatToFolder(this.draggedChatId, folderId);
      this.draggedChatId = null;
    }
  }

  // --- Métodos para la edición del nombre del chat ---

  startEditing(chatId: string, currentTitle: string, event?: Event): void {
    if (event) {
      event.stopPropagation(); // Evita la propagación del clic si se pasa el evento
    }
    this.editingChatId.set(chatId);
    this.editingTitle.set(currentTitle);
  }

  saveTitle(chatId: string): void {
    const title = this.editingTitle().trim();
    if (title) {
      this.historyService.renameChat(chatId, title);
    }
    this.editingChatId.set(null);
  }

  cancelEditing(): void {
    this.editingChatId.set(null);
  }

  // --- Métodos para la gestión de carpetas ---

  addFolder(): void {
    const name = this.newFolderName().trim();
    if (name) {
      this.historyService.createFolder(name, this.selectedFolderColor());
      this.newFolderName.set(''); // Limpiar el input
    }
  }

  onMoveChat(event: Event, chatId: string): void {
    event.stopPropagation();
    const selectElement = event.target as HTMLSelectElement;
    const folderId = selectElement.value === 'null' ? null : selectElement.value;
    this.historyService.moveChatToFolder(chatId, folderId);
  }

  // --- Métodos de filtrado ---

  getChatsByFolder(folderId: string | null): ChatSession[] {
    return this.historyService.chats().filter((c) => c.folderId === folderId);
  }
}
