import { Injectable, signal } from '@angular/core';

/** A room key (ticket:KEY, screen:id, part:..., stream:id, general), its title, and the lines Loom attaches. */
export interface ChatContext {
  key: string; title: string; context: string;
  /** Sent as the first message right away. */ send?: string;
  /** What the designer pointed at (Point), shown above the input. */ pointed?: string;
  /** Put in the message box for the designer to finish (paste feedback, a screenshot) and send. */ draft?: string;
  /** Loom's instructions for the job, sent in front of the next message (send, or what the designer sends next); never shown in the room. */ task?: string;
}

/** App-wide state that is not data: the Claude panel and what it is about. */
@Injectable({ providedIn: 'root' })
export class LoomStore {
  readonly chatOpen = signal(false);
  /** What Claude is asked about, set by the screen that opened it: picks (or makes) the room. */
  readonly chatContext = signal<ChatContext | null>(null);

  /** The last thing pointed at and the room it went to; any other ask clears it (the context changed). */
  readonly pointed = signal<{ key: string; label: string } | null>(null);
  constructor() {
    // A room asked for just before the window reloaded for a new project (new-figma.ts PENDING).
    const raw = localStorage.getItem('loom:pending-ask');
    if (raw) {
      localStorage.removeItem('loom:pending-ask');
      try { const ctx = JSON.parse(raw) as ChatContext; setTimeout(() => this.ask(ctx), 1500); } catch { /* not a room */ }
    }
  }
  ask(ctx: ChatContext): void {
    this.pointed.set(ctx.pointed ? { key: ctx.key, label: ctx.pointed } : null);
    this.chatContext.set(ctx);
    this.chatOpen.set(true);
  }
  /** Open a room by its id (the Cost page's "Open the room"). */
  readonly openRoom = signal<string | null>(null);
  showRoom(id: string): void { this.openRoom.set(id); this.chatOpen.set(true); }
  /** Full screen: the prototype takes the whole window, Loom shows only a small floating bar. */
  readonly focus = signal(false);
}
