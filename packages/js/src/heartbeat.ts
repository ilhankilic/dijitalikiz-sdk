import { DijitalIkizError } from "./errors.js";
import type { NabizV1 } from "./types.js";

export interface HeartbeatOptions {
  intervalSec?: number;
  sendBeat: (konusuyor: boolean) => Promise<NabizV1>;
  onBeat?: (beat: NabizV1) => void;
  onWarning?: (beat: NabizV1) => void;
  onClosed?: (err: DijitalIkizError) => void;
  onError?: (err: unknown) => void;
}

/**
 * Automatic heartbeat loop for `/v1/oturumlar/{oturum_id}/nabiz`.
 * Defaults to 15 seconds (server closes the session after 45s without a beat).
 */
export class SessionHeartbeat {
  private readonly intervalMs: number;
  private readonly sendBeat: (konusuyor: boolean) => Promise<NabizV1>;
  private readonly onBeat?: (beat: NabizV1) => void;
  private readonly onWarning?: (beat: NabizV1) => void;
  private readonly onClosed?: (err: DijitalIkizError) => void;
  private readonly onError?: (err: unknown) => void;

  private timer: ReturnType<typeof setInterval> | null = null;
  private speaking = false;
  private running = false;

  constructor(options: HeartbeatOptions) {
    this.intervalMs = Math.max(1000, (options.intervalSec ?? 15) * 1000);
    this.sendBeat = options.sendBeat;
    this.onBeat = options.onBeat;
    this.onWarning = options.onWarning;
    this.onClosed = options.onClosed;
    this.onError = options.onError;
  }

  setSpeaking(speaking: boolean): void {
    this.speaking = Boolean(speaking);
  }

  isRunning(): boolean {
    return this.running;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.timer = setInterval(() => {
      void this.tick();
    }, this.intervalMs);
  }

  async tick(): Promise<NabizV1 | null> {
    if (!this.running) return null;
    try {
      const res = await this.sendBeat(this.speaking);
      this.onBeat?.(res);
      if (res.uyari || res.kredi_uyari) {
        this.onWarning?.(res);
      }
      return res;
    } catch (err) {
      if (err instanceof DijitalIkizError && err.isSessionClosed()) {
        this.stop();
        this.onClosed?.(err);
        return null;
      }
      this.onError?.(err);
      return null;
    }
  }

  stop(): void {
    this.running = false;
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
