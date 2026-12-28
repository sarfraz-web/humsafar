import asyncio
import logging
from datetime import timedelta

from sqlalchemy import text

from app.market.accounts import now


def purge(engine, at):
    with engine.begin() as conn:
        conn.execute(
            text("""DELETE FROM challenges WHERE purpose='mobile-recovery'
            AND expires<=:ts"""),
            {"ts": at},
        )
        conn.execute(text("DELETE FROM mobile_codes WHERE expires<=:ts"), {"ts": at})
        conn.execute(
            text("""DELETE FROM account_reviews WHERE decision<>'escalate'
            AND created<:cutoff"""),
            {"cutoff": at - timedelta(days=90)},
        )
        conn.execute(
            text("""DELETE FROM activity WHERE action IN
            ('pair_dismiss','pair_escalate','pair_clear') AND created<:cutoff
            AND NOT EXISTS (SELECT 1 FROM account_reviews
            WHERE first_id||'-'||second_id=activity.subject)"""),
            {"cutoff": at - timedelta(days=90)},
        )
        conn.execute(
            text("DELETE FROM trusted_links WHERE recipient IS NULL AND expires<=:ts"), {"ts": at}
        )
        conn.execute(
            text("""DELETE FROM member_photos WHERE state IN ('pending','rejected')
            AND created<:cutoff"""),
            {"cutoff": at - timedelta(days=30)},
        )
        conn.execute(
            text("""DELETE FROM shared_trips WHERE booking_id IN
            (SELECT b.id FROM bookings b JOIN rides r ON r.id=b.ride_id
            WHERE b.state<>'confirmed' OR r.cancelled OR r.arrival<=:ts)"""),
            {"ts": at},
        )
        conn.execute(
            text("""DELETE FROM push_devices WHERE session_id IN
            (SELECT digest FROM sessions WHERE expires<=:ts)"""),
            {"ts": at},
        )


async def worker(engine):
    while True:
        try:
            await asyncio.to_thread(purge, engine, now())
        except Exception:
            logging.getLogger(__name__).warning("Safety cleanup failed. Will retry in an hour.")
        await asyncio.sleep(3600)
