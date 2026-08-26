import { Injectable, NgZone } from '@angular/core';
import { Observable } from 'rxjs';

export interface TokenEvent {
  type: 'input_tokens' | 'text' | 'usage_metadata';
  count?: number;
  text?: string;
  outputTokens?: number;
  totalTokens?: number;
}

@Injectable({
  providedIn: 'root',
})
export class ChatService {
  private readonly apiUrl = 'http://localhost:3005/api/chat-stream';

  constructor(private ngZone: NgZone) {}

  streamChat(prompt: string, fileBase64?: string, mimeType?: string): Observable<TokenEvent> {
    return new Observable((observer) => {
      const controller = new AbortController();

      fetch(this.apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, fileBase64, mimeType }),
        signal: controller.signal,
      })
        .then((response) => {
          if (!response.body) {
            throw new Error('No se recibió flujo de respuesta');
          }

          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = ''; // Acumula fragmentos incompletos entre lecturas

          const read = () => {
            reader
              .read()
              .then(({ done, value }) => {
                if (done) {
                  this.ngZone.run(() => observer.complete());
                  return;
                }

                // Concatenamos el nuevo chunk al buffer persistente
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n\n');

                // Mantenemos el último fragmento incompleto en el buffer
                buffer = lines.pop() || '';

                lines.forEach((line) => {
                  const trimmedLine = line.trim();
                  if (trimmedLine.startsWith('data: ')) {
                    const dataStr = trimmedLine.replace('data: ', '').trim();

                    if (dataStr === '[DONE]') {
                      this.ngZone.run(() => observer.complete());
                      return;
                    }

                    try {
                      const data: TokenEvent = JSON.parse(dataStr);
                      this.ngZone.run(() => observer.next(data));
                    } catch (e) {
                      console.warn('Error al parsear fragmento JSON SSE:', e);
                    }
                  }
                });

                read();
              })
              .catch((err) => {
                if (err.name !== 'AbortError') {
                  this.ngZone.run(() => observer.error(err));
                }
              });
          };

          read();
        })
        .catch((err) => {
          if (err.name !== 'AbortError') {
            this.ngZone.run(() => observer.error(err));
          }
        });

      return () => controller.abort();
    });
  }
}
