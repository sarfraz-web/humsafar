"""Run the FastAPI marketplace with a persistent loopback-only SQLite database."""

import argparse
import asyncio
import sqlite3
import tempfile
from contextlib import closing
from datetime import datetime, timedelta
from pathlib import Path

import uvicorn
from pydantic import SecretStr

from app.core.settings import Settings
from app.main import create_app
from app.market import accounts, driver_checks, rides
from app.market.contracts import IST, Offer, now

ROOT = Path(__file__).resolve().parent
DATABASE = ROOT / ".dev" / "market.sqlite3"
SCHEMA = ROOT / "migrations/versions/20261228_0002_market.sql"
sqlite3.register_converter("TIMESTAMPTZ", lambda b: datetime.fromisoformat(b.decode()))


def connect():
    connection = sqlite3.connect(DATABASE, detect_types=sqlite3.PARSE_DECLTYPES, timeout=8)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys=ON")
    return connection


def adapter(connection):
    def query(statement, **params):
        return connection.execute(
            statement,
            {k: v.isoformat() if isinstance(v, datetime) else v for k, v in params.items()},
        )

    return query


def setup(seed):
    DATABASE.parent.mkdir(exist_ok=True)
    with closing(connect()) as conn, conn:
        conn.execute("PRAGMA journal_mode=WAL")
        if not conn.execute("PRAGMA user_version").fetchone()[0]:
            conn.executescript("BEGIN;\n" + SCHEMA.read_text() + "\nPRAGMA user_version=2; COMMIT;")
        if conn.execute("PRAGMA user_version").fetchone()[0] == 2:
            schema = SCHEMA.with_name("20261228_0003_community.sql").read_text()
            conn.executescript("BEGIN;\n" + schema + "\nPRAGMA user_version=3; COMMIT;")
        if conn.execute("PRAGMA user_version").fetchone()[0] == 3:
            schema = SCHEMA.with_name("20261228_0004_driver_checks.sql").read_text()
            conn.executescript("BEGIN;\n" + schema + "\nPRAGMA user_version=4; COMMIT;")
        if conn.execute("PRAGMA user_version").fetchone()[0] == 4:
            schema = SCHEMA.with_name("20261228_0005_operations.sql").read_text()
            conn.executescript("BEGIN;\n" + schema + "\nPRAGMA user_version=5; COMMIT;")
        if conn.execute("PRAGMA user_version").fetchone()[0] == 5:
            schema = SCHEMA.with_name("20261228_0006_appeals.sql").read_text()
            conn.executescript("BEGIN;\n" + schema + "\nPRAGMA user_version=6; COMMIT;")
        if conn.execute("PRAGMA user_version").fetchone()[0] == 6:
            schema = SCHEMA.with_name("20261228_0007_safety.sql").read_text()
            conn.executescript("BEGIN;\n" + schema + "\nPRAGMA user_version=7; COMMIT;")
        if conn.execute("PRAGMA user_version").fetchone()[0] == 7:
            schema = SCHEMA.with_name("20261228_0008_places.sql").read_text()
            conn.executescript("BEGIN;\n" + schema + "\nPRAGMA user_version=8; COMMIT;")
        if conn.execute("PRAGMA user_version").fetchone()[0] == 8:
            schema = SCHEMA.with_name("20261228_0009_mobile.sql").read_text()
            conn.executescript("BEGIN;\n" + schema + "\nPRAGMA user_version=9; COMMIT;")
        if seed:
            db = adapter(conn)
            db(
                "INSERT OR IGNORE INTO accounts(id,email,display_name,password_hash,verified) "
                "VALUES('demo','seed@localhost','Aarav K.',:password,true)",
                password=accounts.uid() * 3,
            )
            for i, (src, dst, price, pickup, drop) in enumerate(
                [
                    ("pune", "mumbai", 39900, "Swargate", "Dadar TT Circle"),
                    ("bengaluru", "mysuru", 29900, "Silk Board", "Suburban bus stand"),
                    ("delhi", "jaipur", 54900, "Dhaula Kuan", "Sindhi Camp"),
                ]
            ):
                start = (now().astimezone(IST) + timedelta(days=1)).replace(
                    hour=8 + i, minute=30, second=0, microsecond=0
                )
                offer = Offer(
                    origin=dict(city_id=src, meeting_point=pickup, timestamp=start.isoformat()),
                    destination=dict(
                        city_id=dst,
                        meeting_point=drop,
                        timestamp=(start + timedelta(hours=3 + i)).isoformat(),
                    ),
                    model="Brezza",
                    color="Silver",
                    luggage="One small bag",
                    total_seats=3,
                    price_minor=price,
                    note="Synthetic journey for local testing.",
                )
                try:
                    rides.publish(db, {"id": "demo", "verified": True}, offer)
                except sqlite3.IntegrityError:
                    continue


async def serve():
    settings = Settings(
        _env_file=(ROOT.parent / ".env", ROOT / ".env"),
        app_environment="development",
        database_url=SecretStr("sqlite:///" + DATABASE.as_posix()),
        allowed_origins=[
            f"http://{host}:{port}" for host in ("localhost", "127.0.0.1") for port in (3000, 3001)
        ],
        redis_url=None,
        database_password=None,
    )
    app = create_app(settings)
    config = uvicorn.Config(app, host="127.0.0.1", port=8000, access_log=False)
    await uvicorn.Server(config).serve()


def backup():
    if not DATABASE.exists():
        raise RuntimeError("No existing development database to back up.")
    location = DATABASE.parent / "backups"
    location.mkdir(exist_ok=True)
    target = location / (now().strftime("%Y%m%dT%H%M%S%fZ") + ".sqlite3")
    with closing(connect()) as source, closing(sqlite3.connect(target)) as snapshot:
        source.backup(snapshot)
        if snapshot.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
            raise RuntimeError("Snapshot integrity check failed.")
    return target


def checkpoint():
    if not DATABASE.is_file():
        return None
    today = now().strftime("%Y%m%d")
    with closing(connect()) as existing:
        version = existing.execute("PRAGMA user_version").fetchone()[0]
    if version < 9 or not any((DATABASE.parent / "backups").glob(today + "T*.sqlite3")):
        return backup()
    return None


def check_restore(path):
    if not path.is_file():
        raise ValueError("Choose an existing SQLite snapshot.")
    with tempfile.TemporaryDirectory(prefix="humsafar-restore-") as folder:
        isolated = Path(folder) / "restore.sqlite3"
        with (
            closing(sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)) as source,
            closing(sqlite3.connect(isolated)) as restored,
        ):
            source.backup(restored)
            if restored.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
                raise RuntimeError("Restore integrity check failed.")
            if restored.execute("PRAGMA foreign_key_check").fetchone():
                raise RuntimeError("Restore contains invalid references.")
            version = restored.execute("PRAGMA user_version").fetchone()[0]
            if version not in (2, 3, 4, 5, 6, 7, 8, 9):
                raise RuntimeError("Unrecognized marketplace database version.")
            for table in ("accounts", "rides", "bookings"):
                restored.execute(f"SELECT id FROM {table} LIMIT 1").fetchone()
            return version


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--seed", action="store_true")
    parser.add_argument("--backup", action="store_true")
    parser.add_argument("--check-restore", type=Path, metavar="SNAPSHOT")
    parser.add_argument("--grant-moderator", metavar="ACCOUNT_ID")
    parser.add_argument("--identity-decision", nargs=2, metavar=("REFERENCE", "STATE"))
    args = parser.parse_args()
    if args.backup:
        print(backup())
        raise SystemExit(0)
    if args.check_restore:
        print("Restore checks passed for schema", check_restore(args.check_restore))
        raise SystemExit(0)
    checkpoint()
    setup(args.seed)
    if args.identity_decision:
        reference, state = args.identity_decision
        event = driver_checks.Decision(reference=reference, state=state)
        settings = Settings(
            _env_file=(ROOT.parent / ".env", ROOT / ".env"), app_environment="development"
        )
        with closing(connect()) as conn, conn:
            if not driver_checks.decide(adapter(conn), settings, event):
                parser.error("No eligible test check for that decision.")
    elif args.grant_moderator:
        with closing(connect()) as conn, conn:
            conn.execute("INSERT OR IGNORE INTO moderators VALUES(?)", (args.grant_moderator,))
    else:
        asyncio.run(serve())
