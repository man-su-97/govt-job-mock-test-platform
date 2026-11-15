"""
Database Seeding Script Wrapper
Allows execution via:
    python -m app.db.seed
    python seed.py
    python scripts/seed.py
"""
import asyncio
import os
import sys

# Ensure backend root is in sys.path
backend_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from seed import seed

def main():
    asyncio.run(seed())

if __name__ == "__main__":
    main()
