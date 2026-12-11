from __future__ import annotations

from typing import Any

import httpx


class DijitalIkizError(Exception):
    """Typed error matching the official `{"hata": {"kod", "mesaj", "istek_id", "ayrinti"}}` envelope."""

    def __init__(
        self,
        *,
        status: int,
        kod: str,
        mesaj: str,
        istek_id: str | None = None,
        ayrinti: Any = None,
        retry_after_sec: int | None = None,
    ) -> None:
        super().__init__(f"[{status} {kod}] {mesaj}")
        self.status = status
        self.kod = kod
        self.mesaj = mesaj
        self.istek_id = istek_id
        self.ayrinti = ayrinti
        self.retry_after_sec = retry_after_sec

    def is_retryable(self) -> bool:
        return (
            self.status in (429, 503, 504)
            or self.kod in ("canli_mesgul", "ses_mesgul", "oturum_hazir_degil")
        )

    def is_session_closed(self) -> bool:
        return self.status == 410 or self.kod in ("oturum_kapandi", "oturum_yok")

    def is_auth_error(self) -> bool:
        return self.status == 401 or self.kod == "kapsam_yok"

    @classmethod
    def from_response(cls, response: httpx.Response) -> "DijitalIkizError":
        retry_header = response.headers.get("retry-after")
        retry_after: int | None = None
        if retry_header and retry_header.isdigit():
            retry_after = int(retry_header)

        header_req_id = response.headers.get("x-request-id")
        try:
            payload = response.json()
        except Exception:
            payload = None

        if isinstance(payload, dict) and isinstance(payload.get("hata"), dict):
            hata = payload["hata"]
            return cls(
                status=response.status_code,
                kod=str(hata.get("kod") or f"http_{response.status_code}"),
                mesaj=str(hata.get("mesaj") or response.reason_phrase or "Request failed"),
                istek_id=hata.get("istek_id") or header_req_id,
                ayrinti=hata.get("ayrinti"),
                retry_after_sec=retry_after,
            )

        return cls(
            status=response.status_code,
            kod=f"http_{response.status_code}",
            mesaj=(response.text[:300] or response.reason_phrase or "Request failed"),
            istek_id=header_req_id,
            retry_after_sec=retry_after,
        )
