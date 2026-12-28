"""Run three isolated browser sessions with a synthetic, already departed trip."""

import os
import socket
import subprocess
import sys
import tempfile
import threading
import time
from contextlib import closing
from datetime import timedelta
from pathlib import Path

# Run at the repository root after building Next.js standalone.
sys.path.insert(0, str(Path("backend").resolve()))
import dev
from app.market import recovery
from app.market.accounts import digest, uid

for port in (3001, 8002):
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", port))
with tempfile.TemporaryDirectory() as folder:
    dev.DATABASE = Path(folder) / "test.sqlite3"
    dev.setup(True)
    now = dev.now()
    web_origin = "http://127.0.0.1:3001"
    settings = dev.Settings(
        _env_file=None,
        app_environment="test",
        allowed_origins=[web_origin],
        database_url=dev.SecretStr("sqlite:///" + dev.DATABASE.as_posix()),
    )
    env = dict(os.environ)
    with closing(dev.connect()) as db, db:
        db.execute("INSERT INTO city_cache VALUES('in-123456','Chennai','Tamil Nadu','Chennai',13.08,80.27)")
        legacy = uid()
        db.execute("INSERT INTO accounts(id,email,display_name,password_hash) VALUES(?,?,?,?)",
                   (legacy, "legacy@example.test", "Returning Rider", "!"))
        env["HS_RECOVERY"] = recovery.issue(dev.adapter(db), legacy)
        for name in ["driver", "passenger", "moderator", "reviewer"]:
            key = uid()
            env[name] = key
            if name == "driver":
                owner = "demo"
            else:
                owner = uid()
                db.execute(
                    "insert into accounts(id,email,display_name,password_hash) "
                    "values(?,?,?,?)",
                    (owner, name + "@example.test", name, uid() * 3),
                )
            if name in ("moderator", "reviewer"):
                db.execute("insert into moderators values(?)", (owner,))
            if name == "passenger":
                rider = owner
            db.execute(
                "insert into sessions values(?,?,?)",
                (digest(key), owner, (now + timedelta(days=1)).isoformat()),
            )
        ride = db.execute("select id from rides where origin='pune'").fetchone()[0]
        db.execute(
            "update rides set departure=?,arrival=?,commission_bps=500 where id=?",
            (
                (now - timedelta(hours=4)).isoformat(),
                (now - timedelta(minutes=8)).isoformat(),
                ride,
            ),
        )
        booking = uid()
        db.execute(
            "insert into bookings(id,rider,ride_id,seats,amount,currency,state,"
            "expires,request_key,order_id,check_code,seat_numbers,last_leg) values"
            "(?,?,?,1,39900,'INR','confirmed',?,?,?,?,?,1)",
            (
                booking,
                rider,
                ride,
                now.isoformat(),
                uid(),
                "local_" + uid(),
                "012345",
                "1",
            ),
        )
        db.execute(
            "insert into captures values(?,?,false)", ("sandbox_" + uid(), booking)
        )
    server = dev.uvicorn.Server(
        dev.uvicorn.Config(
            dev.create_app(settings),
            host="127.0.0.1",
            port=8002,
            access_log=False,
            timeout_graceful_shutdown=1,
        )
    )
    th = threading.Thread(target=server.run, daemon=True)
    th.start()
    web = subprocess.Popen(
        ["node", "server.js"],
        cwd="frontend/.next/standalone",
        env={
            **os.environ,
            "HOSTNAME": "127.0.0.1",
            "PORT": "3001",
            "API_ORIGIN": "http://127.0.0.1:8002",
            "APP_ENVIRONMENT": "development",
        },
    )
    try:
        for _ in range(120):
            if web.poll() is not None:
                raise RuntimeError("Next.js standalone failed to start.")
            with socket.socket() as probe:
                probe.settimeout(0.2)
                if server.started and not probe.connect_ex(("127.0.0.1", 3001)):
                    break
            time.sleep(0.2)
        else:
            raise TimeoutError("Isolated services did not become ready.")
        if "--approval" in sys.argv:
            subprocess.run(
                ["node", "infrastructure/browser-check.cjs", "--approval"],
                env={**env,"HUMSAFAR_TEST_ORIGIN":web_origin},
                check=True,timeout=170,
            )
        subprocess.run(
            ["node", "infrastructure/journey-check.cjs"],
            env=env,
            check=True,
            timeout=130,
        )
        with closing(dev.connect()) as db:
            assert db.execute("SELECT count(*) FROM settlements").fetchone()[0] == 1
            assert (
                db.execute(
                    "SELECT count(*) FROM reviews WHERE comment='Trip review'"
                ).fetchone()[0]
                == 1
            )
            print("Recorded settlement and written review in isolated SQLite")
    finally:
        web.terminate()
        web.wait()
        server.should_exit = True
        th.join(8)
