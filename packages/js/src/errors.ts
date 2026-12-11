export class DijitalIkizError extends Error {
  public readonly status: number;
  public readonly kod: string;
  public readonly mesaj: string;
  public readonly istekId: string | null;
  public readonly ayrinti?: unknown;
  public readonly retryAfterSec: number | null;

  constructor(params: {
    status: number;
    kod: string;
    mesaj: string;
    istekId?: string | null;
    ayrinti?: unknown;
    retryAfterSec?: number | null;
  }) {
    super(`[${params.status} ${params.kod}] ${params.mesaj}`);
    this.name = "DijitalIkizError";
    this.status = params.status;
    this.kod = params.kod;
    this.mesaj = params.mesaj;
    this.istekId = params.istekId ?? null;
    this.ayrinti = params.ayrinti;
    this.retryAfterSec = params.retryAfterSec ?? null;
  }

  /** True when the caller should wait (respecting retryAfterSec) and retry. */
  isRetryable(): boolean {
    return (
      this.status === 429 ||
      this.status === 503 ||
      this.status === 504 ||
      this.kod === "canli_mesgul" ||
      this.kod === "ses_mesgul" ||
      this.kod === "oturum_hazir_degil"
    );
  }

  /** True when the session no longer exists or has already closed. */
  isSessionClosed(): boolean {
    return (
      this.status === 410 ||
      this.kod === "oturum_kapandi" ||
      this.kod === "oturum_yok"
    );
  }

  /** True when the API key is missing, invalid, revoked, or lacks scope. */
  isAuthError(): boolean {
    return this.status === 401 || this.kod === "kapsam_yok";
  }

  static async fromResponse(res: Response): Promise<DijitalIkizError> {
    const retryHeader = res.headers.get("retry-after");
    const parsedRetry = retryHeader ? Number(retryHeader) : NaN;
    const retryAfterSec = Number.isFinite(parsedRetry) ? parsedRetry : null;
    const headerRequestId = res.headers.get("x-request-id");

    const text = await res.text().catch(() => "");
    try {
      const json = JSON.parse(text) as {
        hata?: {
          kod?: string;
          mesaj?: string;
          istek_id?: string | null;
          ayrinti?: unknown;
        };
      };
      if (json && json.hata) {
        return new DijitalIkizError({
          status: res.status,
          kod: json.hata.kod || `http_${res.status}`,
          mesaj: json.hata.mesaj || res.statusText || "Request failed",
          istekId: json.hata.istek_id ?? headerRequestId,
          ayrinti: json.hata.ayrinti,
          retryAfterSec,
        });
      }
    } catch {
      // Non-JSON error body (e.g. proxy 413/502)
    }

    return new DijitalIkizError({
      status: res.status,
      kod: `http_${res.status}`,
      mesaj: text.slice(0, 300) || res.statusText || "Request failed",
      istekId: headerRequestId,
      retryAfterSec,
    });
  }
}
