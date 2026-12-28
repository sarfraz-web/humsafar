"""Restricted operator commands. Only --dev recovery uses the local SQLite database."""

import argparse
import secrets
from datetime import timedelta

from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from app.core.settings import Settings
from app.market import recovery
from app.market.accounts import Problem, digest
from app.market.contracts import now


def main():
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="action", required=True)
    commands.add_parser("invite")
    recover = commands.add_parser("recover-mobile")
    recover.add_argument("account_id")
    recover.add_argument("--dev", action="store_true")
    verify = commands.add_parser("verify-driver")
    verify.add_argument("account_id")
    verify.add_argument("provider_reference")
    commands.add_parser("refund-queue")
    args = parser.parse_args()
    if args.action == "recover-mobile" and args.dev:
        from contextlib import closing

        import dev

        with closing(dev.connect()) as conn, conn:
            try:
                token = recovery.issue(dev.adapter(conn), args.account_id)
            except Problem as exc:
                parser.error(exc.detail)
        print(token)
        return
    settings = Settings()
    url = settings.database_dsn()
    if settings.app_environment != "production" or url is None:
        parser.error("Requires a dedicated production database.")
    engine = create_engine(url, hide_parameters=True)
    with Session(engine) as session, session.begin():
        if args.action == "invite":
            token = secrets.token_urlsafe(32)
            session.execute(
                text("INSERT INTO invitations VALUES (:digest,:expires)"),
                {"digest": digest(token), "expires": now() + timedelta(days=2)},
            )
        elif args.action == "recover-mobile":

            def db(sql, **params):
                result = session.execute(text(sql), params)
                return result.mappings() if result.returns_rows else None

            try:
                token = recovery.issue(db, args.account_id)
            except Problem as exc:
                parser.error(exc.detail)
        elif args.action == "verify-driver":
            result = session.execute(
                text("""UPDATE accounts SET verified=true,verification_ref=:ref
                    WHERE id=:id AND NOT verified RETURNING id"""),
                {"id": args.account_id, "ref": args.provider_reference},
            )
            if not result.fetchone():
                parser.error("Account is absent or already verified.")
        else:
            for row in session.execute(
                text("""
                SELECT payment_id, booking_id, review, amount AS expected_paise
                FROM captures JOIN bookings ON bookings.id=booking_id
                WHERE review OR state='refund_pending'
            """)
            ):
                print(*row)
    if args.action in ("invite", "recover-mobile"):
        print(token)


if __name__ == "__main__":
    main()
