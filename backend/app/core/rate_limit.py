from starlette.requests import Request
from slowapi import Limiter
from slowapi.util import get_remote_address
from app.core.settings import settings


def get_client_ip(request: Request) -> str:
    if settings.TRUST_PROXY_HEADERS:
        forwarded_for = request.headers.get("X-Forwarded-For")
        if forwarded_for:
            first_ip = forwarded_for.split(",")[0].strip()
            if first_ip:
                return first_ip
    return get_remote_address(request)


# Global rate limiter using client IP
limiter = Limiter(
    key_func=get_client_ip,
    default_limits=["120/minute"],
    storage_uri=settings.RATE_LIMIT_STORAGE_URI,
)
