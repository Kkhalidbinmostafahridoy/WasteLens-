"""Async-friendly PostgreSQL access through pg8000's pure-Python driver.

This avoids Prisma's separately launched Windows query-engine executable,
which can be blocked by local Windows Code Integrity policies.
"""

import asyncio
import logging
import re
import ssl
from typing import Any, Iterable, Optional
from urllib.parse import parse_qs, unquote, urlparse

import pg8000.dbapi

from app.core.config import settings

logger = logging.getLogger("backend")
_is_connected = False


def _connect_sync():
    parsed = urlparse(settings.DATABASE_URL)
    if parsed.scheme not in {"postgres", "postgresql"}:
        raise ValueError("DATABASE_URL must use postgres:// or postgresql://")

    database = unquote(parsed.path.lstrip("/"))
    if not database:
        raise ValueError("DATABASE_URL must include a database name")

    query = parse_qs(parsed.query)
    sslmode = query.get("sslmode", ["prefer"])[0].lower()
    ssl_context = None
    if sslmode in {"require", "verify-ca", "verify-full"}:
        ssl_context = ssl.create_default_context()
        if sslmode == "require":
            ssl_context.check_hostname = False
            ssl_context.verify_mode = ssl.CERT_NONE
        elif sslmode == "verify-ca":
            ssl_context.check_hostname = False
    elif sslmode in {"disable", "allow", "prefer"}:
        ssl_context = None
    else:
        raise ValueError(f"Unsupported DATABASE_URL sslmode: {sslmode}")

    connection = pg8000.dbapi.connect(
        user=unquote(parsed.username or ""),
        password=unquote(parsed.password or ""),
        host=parsed.hostname or "localhost",
        port=parsed.port or 5432,
        database=database,
        timeout=10,
        ssl_context=ssl_context,
    )

    schema = query.get("schema", ["public"])[0]
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", schema):
        connection.close()
        raise ValueError("DATABASE_URL schema contains unsupported characters")
    cursor = connection.cursor()
    try:
        cursor.execute(f'SET search_path TO "{schema}"')
        connection.commit()
    finally:
        cursor.close()
    return connection


def _run_query_sync(sql: str, params: Iterable[Any], fetch: bool):
    global _is_connected
    connection = None
    try:
        connection = _connect_sync()
        cursor = connection.cursor()
        try:
            cursor.execute(sql, tuple(params))
            rows = []
            if fetch and cursor.description:
                columns = [column[0] for column in cursor.description]
                rows = [dict(zip(columns, row)) for row in cursor.fetchall()]
        finally:
            cursor.close()
        connection.commit()
        _is_connected = True
        return rows
    except Exception:
        _is_connected = False
        if connection is not None:
            try:
                connection.rollback()
            except Exception:
                pass
        raise
    finally:
        if connection is not None:
            connection.close()


async def execute_query(sql: str, params: Iterable[Any] = ()) -> list[dict[str, Any]]:
    """Execute SQL in a worker thread and return rows as dictionaries."""
    return await asyncio.to_thread(_run_query_sync, sql, params, True)


async def execute_statement(sql: str, params: Iterable[Any] = ()) -> None:
    """Execute a write statement in a worker thread."""
    await asyncio.to_thread(_run_query_sync, sql, params, False)


def is_connected() -> bool:
    return _is_connected


async def connect_db() -> None:
    global _is_connected
    try:
        await execute_query("SELECT 1 AS ok")
        _is_connected = True
        logger.info("Successfully connected to PostgreSQL (wastelens) via pg8000.")
    except Exception as exc:
        _is_connected = False
        logger.warning(
            "Could not connect to PostgreSQL database (wastelens): %s. "
            "Database persistence will fall back gracefully.",
            exc,
        )


async def disconnect_db() -> None:
    # Connections are opened per operation and closed immediately.
    global _is_connected
    _is_connected = False
    logger.info("PostgreSQL operation connections closed (pg8000).")


async def check_db_connection() -> bool:
    global _is_connected
    try:
        rows = await execute_query("SELECT 1 AS ok")
        _is_connected = bool(rows and rows[0].get("ok") == 1)
        return _is_connected
    except Exception as exc:
        _is_connected = False
        logger.warning("Database health ping failed: %s", exc)
        return False
