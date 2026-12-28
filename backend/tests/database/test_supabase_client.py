"""The shared database connection pool: one connection set for every caller, each caller's own token on their calls.

Building a client does no network I/O, so these use the real library objects."""

import pytest

from app.database import supabase_client


@pytest.mark.asyncio
async def test_user_clients_share_the_pool_and_keep_their_own_token():
    await supabase_client.init_shared_clients()
    try:
        first = await supabase_client.get_user_scoped_client("first.user.token")
        second = await supabase_client.get_user_scoped_client("second.user.token")
        public = supabase_client.get_public_client()

        assert first.postgrest.session is second.postgrest.session is public.postgrest.session
        assert first.postgrest.headers["Authorization"] == "Bearer first.user.token"
        assert second.postgrest.headers["Authorization"] == "Bearer second.user.token"
        # Nothing user-specific may sit on the shared connection, or one caller would inherit another's identity.
        assert "Authorization" not in first.postgrest.session.headers
        assert "apikey" not in first.postgrest.session.headers
        # Storage reads headers off its HTTP client, so it must not be on the shared one.
        assert first.storage.session is not first.postgrest.session
    finally:
        await supabase_client.close_shared_clients()
