import asyncio
from app.db.postgres_client import connect_db, check_db_connection, disconnect_db

async def main():
    await connect_db()
    ok = await check_db_connection()
    print("CHECK DB RESULT:", ok)
    await disconnect_db()

if __name__ == "__main__":
    asyncio.run(main())
