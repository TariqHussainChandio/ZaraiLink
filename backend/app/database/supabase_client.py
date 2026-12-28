"""Builds the Supabase clients: service role, public, per-user (RLS) and re-auth."""

from functools import lru_cache

import httpx
import httpx._transports.default as _httpx_transport
from postgrest import AsyncPostgrestClient
from supabase import AsyncClient, AsyncClientOptions, create_async_client

from app.config.settings import settings

# Found by profiling the k6 benchmark (docs/architecture/adr/0001-...): every `httpx.AsyncClient`
# construction builds a fresh SSL context, and loading the CA bundle costs ~0.28s of *synchronous*
# CPU that blocks the event loop. One Supabase client builds several httpx clients, and the
# per-request user-scoped client is built on every repository call — ~2s of blocked loop per
# checkout, which is what serialized concurrent requests even after the calls became `await`ed.
# An SSLContext is safe to share across clients, so build it once. Patches the name httpx's
# transport module imports (private API, pinned httpx==0.28.1 — revisit on upgrade).
_httpx_transport.create_ssl_context = lru_cache(maxsize=None)(_httpx_transport.create_ssl_context)

_service_role_client: AsyncClient | None = None
_public_client: AsyncClient | None = None
_database_pool: httpx.AsyncClient | None = None

# How long an idle database connection is kept. httpx drops it after 5 s by default, so almost every screen paid for a
# new TCP and TLS handshake (several round trips to Supabase) before its first query.
_KEEPALIVE_SECONDS = 60.0


def _pooled_database(client: AsyncClient) -> AsyncClient:
    """Sends this client's PostgREST calls (tables and RPCs) over the one shared connection pool.

    Safe across users because postgrest passes `apikey` and `Authorization` with each request from the client's own
    header set and never writes them onto the session. Only PostgREST is shared: storage3 reads headers off its HTTP
    client, so storage and auth keep their own. `_postgrest` is private in supabase-py (pinned; revisit on upgrade):
    the public `httpx_client` option would share the pool with storage and auth too."""
    client._postgrest = AsyncPostgrestClient(
        str(client.rest_url), headers=client.options.headers, schema=client.options.schema, http_client=_database_pool
    )
    return client


async def init_shared_clients() -> None:
    """P5 (item 2): called once from main.py's lifespan startup. Building both singletons here —
    rather than lazily on first use — means a bad SUPABASE_URL/key fails at boot, not on whichever
    request happens to need it first. Cheap: constructing an `AsyncClient` with no persisted
    session does no network I/O (confirmed against the installed `supabase`/`gotrue` source —
    `get_session()` on an empty in-memory store returns `None` synchronously)."""
    global _service_role_client, _public_client, _database_pool
    _database_pool = httpx.AsyncClient(
        http2=True,
        follow_redirects=True,
        timeout=120.0,  # postgrest's own default; the database's statement timeouts end a slow query long before this.
        limits=httpx.Limits(max_keepalive_connections=20, max_connections=100, keepalive_expiry=_KEEPALIVE_SECONDS),
    )
    _service_role_client = _pooled_database(
        await create_async_client(settings.supabase_url, settings.supabase_service_role_key)
    )
    _public_client = _pooled_database(await create_async_client(settings.supabase_url, settings.supabase_anon_key))


async def close_shared_clients() -> None:
    """Called once from main.py's lifespan shutdown. `AsyncClient` has no single composite close —
    each of `.postgrest`/`.storage`/`.auth` owns its own internal `httpx.AsyncClient` and must be
    closed individually (confirmed against the installed library's `_async` client sources)."""
    for client in (_service_role_client, _public_client):
        if client is None:
            continue
        await client.storage.session.aclose()
        await client.auth.close()
    if _database_pool is not None:
        await _database_pool.aclose()


def get_service_role_client() -> AsyncClient:
    """Bypasses RLS entirely. Reserved for the narrow, explicitly documented cases where that's
    actually required (see docs/architecture/backend-architecture.md) — never the default
    DB-access path. Every call site using this MUST derive any user/owner-identifying filter from
    a verified `AuthenticatedUser` (auth/dependencies.py), never from an untrusted request value."""
    if _service_role_client is None:
        raise RuntimeError("Supabase clients not initialized — the FastAPI lifespan did not run")
    return _service_role_client


def get_public_client() -> AsyncClient:
    """Unauthenticated PostgREST calls (the anon key, no user token attached) — only for reads
    the database itself already grants to `anon` (e.g. reference-data tables' `select: all`
    policy + `grant select ... to anon, authenticated`). Never use this for anything requiring
    a caller identity — use get_user_scoped_client for that, even for a public-role user."""
    if _public_client is None:
        raise RuntimeError("Supabase clients not initialized — the FastAPI lifespan did not run")
    return _public_client


async def get_user_scoped_client(access_token: str) -> AsyncClient:
    """The default repository-access path: a fresh client per request, authenticated as the
    calling user's own JWT via PostgREST's Authorization header — so RLS applies exactly as it
    does for the mobile app calling Supabase directly today. Not cached/reused across requests
    (each caller has a different token, and `postgrest.auth(token)` mutates shared state, which
    would be unsafe to share across concurrent requests from different users).

    The token goes in as the client's own Authorization header, not only through `postgrest.auth()`: Storage reads
    the same header, and without it a storage call (a signed link to an application document, A3b) ran as `anon`,
    which the private buckets' policies refuse."""
    options = AsyncClientOptions(headers={"Authorization": f"Bearer {access_token}"})
    client = _pooled_database(await create_async_client(settings.supabase_url, settings.supabase_anon_key, options))
    client.postgrest.auth(access_token)
    return client


async def get_reauth_client() -> AsyncClient:
    """A fresh, throwaway client for re-authentication checks (P4, account deletion) —
    `sign_in_with_password` mutates a client's internal auth state, so this must never be the
    shared `get_public_client()` singleton (that would leak one request's session into another
    concurrent request using the same cached client). A new client per call, discarded after."""
    return await create_async_client(settings.supabase_url, settings.supabase_anon_key)
