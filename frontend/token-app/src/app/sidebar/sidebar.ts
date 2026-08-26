import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ChatHistoryService } from '../chat-history.service';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.css',
})
export class Sidebar {
  // Inyección de dependencias pública para usarla directamente en el template
  public historyService = inject(ChatHistoryService);
}
